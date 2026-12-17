import { ETIQUETAS_ESTADO_CAJA, ETIQUETAS_ESTADO_LOTE } from '@/lib/etiquetas'
import {
  cifrasDelLote,
  documentosVigentesDelLote,
  estadoCajaTrasDevolver,
  estadoCajaTrasPublicar,
  estadoSolicitudTrasPublicar,
  loteQuedaAprobado,
  marcasDeRevision,
  motivoNoPuedeAprobarLote,
  motivoNoPuedeDecidir,
  problemaDelMotivo,
  puedeCambiarEstado,
  puedeGestionarOperaciones,
  type Actor,
  type Caja,
  type Documento,
  type Id,
  type Lote,
  type Observacion,
  type Solicitud,
} from '@/modelo'
import type { DatosDevolucion, RepositorioCalidad, ResultadoAprobacion, ResultadoAprobacionLote } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { demora } from './repositorio'

const siguienteIdObservacion = (observaciones: readonly Observacion[]) =>
  `o-${observaciones.reduce((maximo, o) => Math.max(maximo, Number(o.id.slice(2)) || 0), 0) + 1}`

/** «páginas 2 y 3», para el historial. */
const listaDePaginas = (numeros: readonly number[]) =>
  numeros.length === 1 ? `la página ${numeros[0]}` : `las páginas ${numeros.slice(0, -1).join(', ')} y ${numeros.at(-1)}`

const TABLAS_DE_APROBACION = ['documentos', 'cajas', 'solicitudes', 'observaciones', 'historial', 'lotes'] as const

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

  /** Publica un documento, resuelve sus observaciones abiertas y deja su evento. Dentro de una transacción. */
  function publicar(documento: Documento, actor: Actor, contexto?: string): Documento {
    const publicado: Documento = { ...documento, estado: 'publicado' }
    almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === documento.id ? publicado : d))

    // Lo que Calidad había observado antes ya no está pendiente: el documento se aprobó.
    const abiertas = almacen.datos.observaciones.filter((o) => o.documentoId === documento.id && o.estado === 'abierta')
    if (abiertas.length > 0) {
      almacen.datos.observaciones = almacen.datos.observaciones.map((o) =>
        o.documentoId === documento.id && o.estado === 'abierta' ? { ...o, estado: 'resuelta' as const } : o,
      )
    }

    const marcas = marcasDeRevision(
      documento,
      almacen.datos.paginas.filter((p) => p.documentoId === documento.id),
    )
    const detalles = [
      contexto ?? null,
      marcas.dudosas.length > 0 ? `Revisó ${listaDePaginas(marcas.dudosas)}, dudosas en la limpieza.` : null,
      marcas.corregidas.length > 0 ? `Trae ${listaDePaginas(marcas.corregidas)} corregidas a mano.` : null,
      abiertas.length > 0 ? `Resolvió ${abiertas.length === 1 ? 'la observación' : 'las observaciones'} anterior${abiertas.length === 1 ? '' : 'es'}.` : null,
    ].filter(Boolean)
    auditor('documento', documento.id, actor, {
      accion: 'Aprobó y publicó el documento',
      valorAnterior: 'en_calidad',
      valorNuevo: 'publicado',
      detalle: detalles.length > 0 ? detalles.join(' ') : 'Una sola aprobación: ya es visible para la búsqueda.',
    })
    return publicado
  }

  /** Las cajas y solicitudes de los documentos publicados avanzan si ya no queda nada sin publicar en ellas. */
  function avanzarCajasYSolicitudes(publicados: readonly Documento[], actor: Actor, causa: string) {
    const cajas: Caja[] = []
    const solicitudes: Solicitud[] = []

    for (const cajaId of new Set(publicados.map((d) => d.cajaId).filter((id): id is Id => Boolean(id)))) {
      const cajaActual = almacen.datos.cajas.find((c) => c.id === cajaId)
      if (!cajaActual) continue
      const nuevoEstado = estadoCajaTrasPublicar(
        cajaActual,
        almacen.datos.documentos.filter((d) => d.cajaId === cajaId),
      )
      if (!nuevoEstado) continue
      const caja: Caja = { ...cajaActual, estado: nuevoEstado }
      almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === caja.id ? caja : c))
      auditor('caja', cajaId, actor, {
        accion: 'La caja quedó aprobada',
        valorAnterior: ETIQUETAS_ESTADO_CAJA[cajaActual.estado],
        valorNuevo: ETIQUETAS_ESTADO_CAJA[nuevoEstado],
        detalle: `Todos sus documentos están publicados. ${causa}`,
      })
      cajas.push(caja)
    }

    for (const solicitudId of new Set(publicados.map((d) => d.solicitudId))) {
      const solicitudActual = almacen.datos.solicitudes.find((s) => s.id === solicitudId)
      if (!solicitudActual) continue
      const nuevoEstado = estadoSolicitudTrasPublicar(
        solicitudActual,
        almacen.datos.documentos.filter((d) => d.solicitudId === solicitudId),
      )
      if (!nuevoEstado) continue
      const solicitud: Solicitud = { ...solicitudActual, estado: nuevoEstado }
      almacen.datos.solicitudes = almacen.datos.solicitudes.map((s) => (s.id === solicitud.id ? solicitud : s))
      auditor('solicitud', solicitudId, actor, {
        accion: 'La solicitud quedó completada',
        valorAnterior: solicitudActual.estado,
        valorNuevo: nuevoEstado,
        detalle: `Se publicó su último documento. ${causa}`,
      })
      solicitudes.push(solicitud)
    }
    return { cajas, solicitudes }
  }

  /**
   * Pone al día el lote tras una decisión sobre uno de sus documentos. Si ya todos los documentos vigentes están
   * publicados, el lote queda «Aprobado» (y los devueltos que seguían ligados a él salen del lote). Si no, solo se
   * actualizan sus cifras. Devuelve el lote si quedó aprobado.
   */
  function sincronizarLote(loteId: Id | null, actor: Actor, causa: string): Lote | null {
    if (!loteId) return null
    const lote = almacen.datos.lotes.find((l) => l.id === loteId)
    if (!lote || lote.estado !== 'en_calidad') return null

    let documentos = almacen.datos.documentos.filter((d) => d.loteId === loteId)
    if (!loteQuedaAprobado(documentos)) {
      const cifras = cifrasDelLote(documentos)
      if (cifras.cantidadDocumentos !== lote.cantidadDocumentos || cifras.paginas !== lote.paginas) {
        almacen.datos.lotes = almacen.datos.lotes.map((l) => (l.id === loteId ? { ...l, ...cifras } : l))
      }
      return null
    }

    // Los devueltos que seguían ligados al lote salen de él: ya no cuentan en sus cifras.
    const salen = documentos.filter((d) => d.estado === 'observado_datos' || d.estado === 'observado_imagen')
    for (const documento of salen) {
      almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === documento.id ? { ...d, loteId: null } : d))
      auditor('documento', documento.id, actor, {
        accion: 'Salió del lote',
        valorAnterior: lote.codigo,
        valorNuevo: null,
        detalle: 'Está devuelto: queda observado hasta que se corrija y se reenvíe.',
      })
    }
    documentos = almacen.datos.documentos.filter((d) => d.loteId === loteId)
    const vigentes = documentosVigentesDelLote(documentos)
    const aprobado: Lote = {
      ...lote,
      ...cifrasDelLote(documentos),
      estado: 'aprobado',
      fechaAprobado: ahora().slice(0, 10),
      aprobados: vigentes.length,
      aceptados: vigentes.length,
    }
    almacen.datos.lotes = almacen.datos.lotes.map((l) => (l.id === loteId ? aprobado : l))
    auditor('lote', loteId, actor, {
      accion: 'Aprobó el lote',
      valorAnterior: ETIQUETAS_ESTADO_LOTE[lote.estado],
      valorNuevo: ETIQUETAS_ESTADO_LOTE.aprobado,
      detalle: salen.length > 0 ? `${causa} Quedaron fuera del lote ${salen.length === 1 ? 'un documento devuelto' : `${salen.length} documentos devueltos`}.` : causa,
    })
    return aprobado
  }

  function aprobarLote(loteId: Id, actor: Actor, desdeOperaciones = false): Promise<ResultadoAprobacionLote> {
    return demora(() =>
      almacen.transaccion(TABLAS_DE_APROBACION, (): ResultadoAprobacionLote => {
        const lote = almacen.datos.lotes.find((l) => l.id === loteId)
        if (!lote) throw noEncontrado('El lote no existe.')
        const delLote = almacen.datos.documentos.filter((d) => d.loteId === loteId)
        let motivo: string | null
        if (desdeOperaciones) {
          if (!puedeGestionarOperaciones(actor.rol)) {
            throw accionNoPermitida('Solo el Supervisor, el Auxiliar o el Administrador puede cambiar etapas en Operaciones.')
          }
          if (lote.estado === 'aprobado') motivo = 'Este lote ya está aprobado: la decisión ya se tomó.'
          else if (lote.estado !== 'en_calidad') motivo = 'Este lote no está en Control de calidad.'
          else if (!delLote.some((documento) => documento.estado === 'en_calidad')) motivo = 'Este lote no tiene documentos en calidad por aprobar.'
          else motivo = null
        } else {
          motivo = motivoNoPuedeAprobarLote(lote, delLote, actor)
        }
        if (motivo) throw accionNoPermitida(motivo)

        const publicados = delLote
          .filter((d) => d.estado === 'en_calidad')
          .map((documento) => {
            if (!puedeCambiarEstado(documento.estado, 'publicado')) throw accionNoPermitida('Este documento no puede cambiar a ese estado.')
            return publicar(documento, actor, `Aprobado con el lote ${lote.codigo}.`)
          })
        const { cajas, solicitudes } = avanzarCajasYSolicitudes(publicados, actor, `Se aprobó el lote ${lote.codigo}.`)
        const aprobado = sincronizarLote(
          loteId,
          actor,
          `Una sola aprobación: se publicaron ${publicados.length === 1 ? 'un documento' : `${publicados.length} documentos`}.`,
        )
        return structuredClone({ lote: aprobado ?? lote, documentos: publicados, cajas, solicitudes })
      }),
    )
  }

  return {
    aprobar(documentoId, actor) {
      return demora(() =>
        almacen.transaccion(TABLAS_DE_APROBACION, (): ResultadoAprobacion => {
          const documento = documentoDe(documentoId)
          exigirDecision(documento, actor, 'publicado')

          const lote = documento.loteId ? almacen.datos.lotes.find((l) => l.id === documento.loteId) : undefined
          const publicado = publicar(documento, actor, lote ? `Del lote ${lote.codigo}.` : undefined)
          const { cajas, solicitudes } = avanzarCajasYSolicitudes([publicado], actor, `Último en aprobarse: ${documento.codigoBarras}.`)
          sincronizarLote(documento.loteId, actor, `Se publicó su último documento (${documento.codigoBarras}).`)
          return structuredClone({ documento: publicado, caja: cajas[0] ?? null, solicitud: solicitudes[0] ?? null })
        }),
      )
    },

    aprobarLote(loteId, actor) {
      return aprobarLote(loteId, actor)
    },

    aprobarLoteDesdeOperaciones(loteId, actor) {
      return aprobarLote(loteId, actor, true)
    },

    devolver(documentoId, datos: DatosDevolucion, actor) {
      return demora(() =>
        almacen.transaccion(TABLAS_DE_APROBACION, () => {
          const documento = documentoDe(documentoId)
          exigirDecision(documento, actor, 'observado_imagen')
          const problema = problemaDelMotivo(datos.motivo)
          if (problema) throw datosInvalidos(problema)
          const total = almacen.datos.paginas.filter((p) => p.documentoId === documentoId && !p.eliminada).length
          if (datos.paginaNumero !== null && (!Number.isInteger(datos.paginaNumero) || datos.paginaNumero < 1 || (total > 0 && datos.paginaNumero > total))) {
            throw datosInvalidos(total > 0 ? `La página debe estar entre 1 y ${total}.` : 'La página indicada no es válida.')
          }

          const motivo = datos.motivo.trim()
          // Un documento devuelto sale de su lote: el resto del lote puede aprobarse sin esperarlo.
          const devuelto: Documento = { ...documento, estado: 'observado_imagen', loteId: null }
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
          const lote = documento.loteId ? almacen.datos.lotes.find((l) => l.id === documento.loteId) : undefined
          auditor('documento', documentoId, actor, {
            accion: 'Devolvió a Digitalización',
            valorAnterior: 'en_calidad',
            valorNuevo: 'observado_imagen',
            detalle: (datos.paginaNumero ? `Página ${datos.paginaNumero}: ${motivo}` : motivo) + (lote ? ` Salió del lote ${lote.codigo}.` : ''),
          })
          if (lote) {
            auditor('lote', lote.id, actor, {
              accion: 'Un documento salió del lote',
              valorAnterior: documento.codigoBarras,
              valorNuevo: null,
              detalle: `Devuelto a Digitalización: ${motivo}`,
            })
          }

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
          // Si el resto del lote ya estaba publicado, el lote queda aprobado ahora.
          sincronizarLote(documento.loteId, actor, 'Todos sus documentos vigentes están publicados.')
          return structuredClone({ documento: devuelto, observacion })
        }),
      )
    },
  }
}
