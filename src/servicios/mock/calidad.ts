import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import {
  estadoCajaTrasDevolver,
  estadoCajaTrasPublicar,
  estadoSolicitudTrasPublicar,
  marcasDeRevision,
  motivoNoPuedeDecidir,
  problemaDelMotivo,
  puedeCambiarEstado,
  type Actor,
  type Caja,
  type Documento,
  type Id,
  type Observacion,
  type Solicitud,
} from '@/modelo'
import type { DatosDevolucion, RepositorioCalidad, ResultadoAprobacion } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { demora } from './repositorio'

const siguienteIdObservacion = (observaciones: readonly Observacion[]) =>
  `o-${observaciones.reduce((maximo, o) => Math.max(maximo, Number(o.id.slice(2)) || 0), 0) + 1}`

/** «páginas 2 y 3», para el historial. */
const listaDePaginas = (numeros: readonly number[]) =>
  numeros.length === 1 ? `la página ${numeros[0]}` : `las páginas ${numeros.slice(0, -1).join(', ')} y ${numeros.at(-1)}`

export function crearRepositorioCalidad(almacen: Almacen, ahora: () => string): RepositorioCalidad {
  const auditor = crearAuditor(almacen, ahora)

  const documentoDe = (id: Id): Documento => {
    const documento = almacen.datos.documentos.find((d) => d.id === id)
    if (!documento) throw noEncontrado('El documento no existe.')
    return documento
  }

  /** Comprueba permiso y estado, y que la máquina de estados permita el paso. */
  function exigirDecision(documento: Documento, actor: Actor, destino: Documento['estado']) {
    const motivo = motivoNoPuedeDecidir(documento, actor)
    if (motivo) throw accionNoPermitida(motivo)
    if (!puedeCambiarEstado(documento.estado, destino)) throw accionNoPermitida('Este documento no puede cambiar a ese estado.')
  }

  return {
    aprobar(documentoId, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'cajas', 'solicitudes', 'observaciones', 'historial'], (): ResultadoAprobacion => {
          const documento = documentoDe(documentoId)
          exigirDecision(documento, actor, 'publicado')

          const publicado: Documento = { ...documento, estado: 'publicado' }
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === documentoId ? publicado : d))

          // Lo que Calidad había observado antes ya no está pendiente: el documento se aprobó.
          const abiertas = almacen.datos.observaciones.filter((o) => o.documentoId === documentoId && o.estado === 'abierta')
          if (abiertas.length > 0) {
            almacen.datos.observaciones = almacen.datos.observaciones.map((o) =>
              o.documentoId === documentoId && o.estado === 'abierta' ? { ...o, estado: 'resuelta' as const } : o,
            )
          }

          const paginas = almacen.datos.paginas.filter((p) => p.documentoId === documentoId)
          const marcas = marcasDeRevision(documento, paginas)
          const detalles = [
            marcas.dudosas.length > 0 ? `Revisó ${listaDePaginas(marcas.dudosas)}, dudosas en la limpieza.` : null,
            marcas.corregidas.length > 0 ? `Trae ${listaDePaginas(marcas.corregidas)} corregidas a mano.` : null,
            abiertas.length > 0 ? `Resolvió ${abiertas.length === 1 ? 'la observación' : 'las observaciones'} anterior${abiertas.length === 1 ? '' : 'es'}.` : null,
          ].filter(Boolean)
          auditor('documento', documentoId, actor, {
            accion: 'Aprobó y publicó el documento',
            valorAnterior: 'en_calidad',
            valorNuevo: 'publicado',
            detalle: detalles.length > 0 ? detalles.join(' ') : 'Una sola aprobación: ya es visible para la búsqueda.',
          })

          // La caja avanza si ya no queda ningún documento sin publicar en ella.
          let caja: Caja | null = null
          const cajaActual = documento.cajaId ? almacen.datos.cajas.find((c) => c.id === documento.cajaId) : undefined
          if (cajaActual) {
            const nuevoEstado = estadoCajaTrasPublicar(
              cajaActual,
              almacen.datos.documentos.filter((d) => d.cajaId === cajaActual.id),
            )
            if (nuevoEstado) {
              caja = { ...cajaActual, estado: nuevoEstado }
              almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === caja?.id ? (caja as Caja) : c))
              auditor('caja', cajaActual.id, actor, {
                accion: 'La caja quedó aprobada',
                valorAnterior: ETIQUETAS_ESTADO_CAJA[cajaActual.estado],
                valorNuevo: ETIQUETAS_ESTADO_CAJA[nuevoEstado],
                detalle: `Todos sus documentos están publicados. Último en aprobarse: ${documento.codigoBarras}.`,
              })
            }
          }

          // La solicitud se completa sola cuando se publica su último documento.
          let solicitud: Solicitud | null = null
          const solicitudActual = almacen.datos.solicitudes.find((s) => s.id === documento.solicitudId)
          if (solicitudActual) {
            const nuevoEstado = estadoSolicitudTrasPublicar(
              solicitudActual,
              almacen.datos.documentos.filter((d) => d.solicitudId === solicitudActual.id),
            )
            if (nuevoEstado) {
              solicitud = { ...solicitudActual, estado: nuevoEstado }
              almacen.datos.solicitudes = almacen.datos.solicitudes.map((s) => (s.id === solicitud?.id ? (solicitud as Solicitud) : s))
              auditor('solicitud', solicitudActual.id, actor, {
                accion: 'La solicitud quedó completada',
                valorAnterior: solicitudActual.estado,
                valorNuevo: nuevoEstado,
                detalle: `Se publicó su último documento (${documento.codigoBarras}).`,
              })
            }
          }
          return structuredClone({ documento: publicado, caja, solicitud })
        }),
      )
    },

    devolver(documentoId, datos: DatosDevolucion, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'cajas', 'observaciones', 'historial'], () => {
          const documento = documentoDe(documentoId)
          exigirDecision(documento, actor, 'observado_imagen')
          const problema = problemaDelMotivo(datos.motivo)
          if (problema) throw datosInvalidos(problema)
          const total = almacen.datos.paginas.filter((p) => p.documentoId === documentoId && !p.eliminada).length
          if (datos.paginaNumero !== null && (!Number.isInteger(datos.paginaNumero) || datos.paginaNumero < 1 || (total > 0 && datos.paginaNumero > total))) {
            throw datosInvalidos(total > 0 ? `La página debe estar entre 1 y ${total}.` : 'La página indicada no es válida.')
          }

          const motivo = datos.motivo.trim()
          const devuelto: Documento = { ...documento, estado: 'observado_imagen' }
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === documentoId ? devuelto : d))
          const observacion: Observacion = {
            id: siguienteIdObservacion(almacen.datos.observaciones),
            documentoId,
            tipoError: 'imagen',
            descripcion: motivo,
            estado: 'abierta',
            marcadaPorId: actor.usuarioId,
            fecha: ahora(),
            paginaNumero: datos.paginaNumero,
          }
          almacen.datos.observaciones = [...almacen.datos.observaciones, observacion]
          auditor('documento', documentoId, actor, {
            accion: 'Devolvió a Digitalización',
            valorAnterior: 'en_calidad',
            valorNuevo: 'observado_imagen',
            detalle: datos.paginaNumero ? `Página ${datos.paginaNumero}: ${motivo}` : motivo,
          })

          const cajaActual = documento.cajaId ? almacen.datos.cajas.find((c) => c.id === documento.cajaId) : undefined
          const nuevoEstado = cajaActual ? estadoCajaTrasDevolver(cajaActual) : null
          if (cajaActual && nuevoEstado) {
            almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === cajaActual.id ? { ...c, estado: nuevoEstado } : c))
            auditor('caja', cajaActual.id, actor, {
              accion: 'Un documento volvió a Digitalización',
              valorAnterior: ETIQUETAS_ESTADO_CAJA[cajaActual.estado],
              valorNuevo: ETIQUETAS_ESTADO_CAJA[nuevoEstado],
              detalle: `${documento.codigoBarras}: ${motivo}`,
            })
          }
          return structuredClone({ documento: devuelto, observacion })
        }),
      )
    },
  }
}
