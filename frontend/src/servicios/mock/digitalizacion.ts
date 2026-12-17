import { ETIQUETAS_ESTADO_COLA } from '@/lib/etiquetas'
import {
  estadoDeCola,
  estadoTrasLimpiar,
  estadoTrasTerminarLimpieza,
  moverPagina,
  motivoNoPuedeCancelarLimpieza,
  motivoNoPuedeCorregir,
  motivoNoPuedeReintentar,
  motivoNoPuedeSubirEscaneo,
  paginasActivas,
  puedeCambiarEstado,
  puedeEnviarseACalidad,
  puedeGestionarOperaciones,
  puedeOperarDigitalizacion,
  renumerar,
  resumirPaginas,
  type Actor,
  type Documento,
  type EstadoCola,
  type Id,
  type Pagina,
} from '@/modelo'
import type { CorreccionPagina, DatosEscaneo, RepositorioDigitalizacion, ResultadoPagina } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { demora } from './repositorio'

const NOMBRE_DE_PAGINA_A_LIMPIAR = (codigoBarras: string, indice: number) => `${codigoBarras}_${String(indice).padStart(4, '0')}.png`
const idDePagina = (documentoId: Id, indice: number) => `${documentoId}-p${String(indice).padStart(3, '0')}`

const etiquetaDeLimpieza = (estado: EstadoCola | null | undefined) => ETIQUETAS_ESTADO_COLA[estado ?? 'por_digitalizar']

export function crearRepositorioDigitalizacion(almacen: Almacen, ahora: () => string): RepositorioDigitalizacion {
  const auditor = crearAuditor(almacen, ahora)

  const documentoDe = (id: Id): Documento => {
    const documento = almacen.datos.documentos.find((d) => d.id === id)
    if (!documento) throw noEncontrado('El documento no existe.')
    return documento
  }
  const paginasDe = (documentoId: Id): Pagina[] => almacen.datos.paginas.filter((p) => p.documentoId === documentoId)
  const nombreDe = (actor: Actor) => almacen.datos.usuarios.find((u) => u.id === actor.usuarioId)?.nombre ?? 'Digitalización'

  function guardarDocumento(nuevo: Documento) {
    almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === nuevo.id ? nuevo : d))
  }
  function guardarPaginas(documentoId: Id, paginas: readonly Pagina[]) {
    almacen.datos.paginas = [...almacen.datos.paginas.filter((p) => p.documentoId !== documentoId), ...paginas]
  }
  function exigirDigitalizacion(actor: Actor) {
    if (!puedeOperarDigitalizacion(actor)) throw accionNoPermitida('Solo un Supervisor puede hacer esto.')
  }

  function enviarACalidad(documentoId: Id, actor: Actor, desdeOperaciones = false) {
    return demora(() =>
      almacen.transaccion(['documentos', 'historial'], () => {
        if (desdeOperaciones) {
          if (!puedeGestionarOperaciones(actor.rol)) {
            throw accionNoPermitida('Solo el Supervisor, el Auxiliar o el Administrador puede cambiar etapas en Operaciones.')
          }
        } else {
          exigirDigitalizacion(actor)
        }
        const documento = documentoDe(documentoId)
        if (!puedeEnviarseACalidad(documento)) throw accionNoPermitida('Este documento no está esperando que lo envíen a Calidad.')
        const nuevo: Documento = { ...documento, estado: 'en_calidad' }
        guardarDocumento(nuevo)
        auditor('documento', documentoId, actor, {
          accion: 'Envió a Calidad',
          valorAnterior: documento.estado,
          valorNuevo: 'en_calidad',
          detalle: 'Corregido a mano tras la observación de imagen.',
        })
        return structuredClone(nuevo)
      }),
    )
  }

  /** Corregir un documento que Calidad había devuelto por la imagen lo vuelve a poner en digitalización. */
  function aDigitalizacion(documento: Documento): Documento['estado'] {
    return documento.estado === 'observado_imagen' ? 'en_digitalizacion' : documento.estado
  }

  /** Una corrección a mano: marca el documento, deja constancia y, si volvía de Calidad, lo regresa a digitalización. */
  function marcarCorregido(documento: Documento, actor: Actor, accion: string, detalle: string): Documento {
    const estado = aDigitalizacion(documento)
    const antes = estadoDeCola(documento)
    const nuevo: Documento = { ...documento, estado, limpieza: 'corregido_a_mano', motivoLimpieza: null }
    guardarDocumento(nuevo)
    auditor('documento', documento.id, actor, {
      accion,
      valorAnterior: etiquetaDeLimpieza(antes),
      valorNuevo: ETIQUETAS_ESTADO_COLA.corregido_a_mano,
      detalle,
    })
    if (estado !== documento.estado) {
      auditor('documento', documento.id, actor, {
        accion: 'Volvió a digitalización',
        valorAnterior: documento.estado,
        valorNuevo: estado,
        detalle: 'Se corrigió a mano una página de un documento que Calidad devolvió por la imagen.',
      })
    }
    return nuevo
  }

  return {
    iniciarLimpieza(documentoId, escaneo: DatosEscaneo, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'escaneos', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const motivo = motivoNoPuedeSubirEscaneo(documento, actor)
          if (motivo) throw accionNoPermitida(motivo)
          if (!Number.isInteger(escaneo.totalPaginas) || escaneo.totalPaginas < 1) {
            throw datosInvalidos('El escaneo no tiene páginas.')
          }
          if (documento.estado !== 'en_digitalizacion' && !puedeCambiarEstado(documento.estado, 'en_digitalizacion')) {
            throw accionNoPermitida('Este documento no puede pasar a digitalización desde su estado actual.')
          }

          // Un escaneo nuevo reemplaza las páginas anteriores del documento (los originales viejos quedan guardados).
          const paginas: Pagina[] = Array.from({ length: escaneo.totalPaginas }, (_, i) => ({
            id: idDePagina(documentoId, i + 1),
            documentoId,
            numero: i + 1,
            archivo: NOMBRE_DE_PAGINA_A_LIMPIAR(documento.codigoBarras, i + 1),
            estadoLimpieza: 'pendiente' as const,
            motivoDuda: null,
            indice: i + 1,
            confianza: null,
            razones: [],
            hashOriginal: null,
            hashLimpia: null,
            hashCorregida: null,
            eliminada: false,
          }))
          guardarPaginas(documentoId, paginas)
          almacen.datos.escaneos = [
            ...almacen.datos.escaneos.filter((e) => e.documentoId !== documentoId),
            {
              id: `e-${documentoId}`,
              documentoId,
              numero: escaneo.numero,
              nombreArchivo: escaneo.nombreArchivo,
              tipo: escaneo.tipo,
              totalPaginas: escaneo.totalPaginas,
              hashArchivo: escaneo.hashArchivo,
              subidoPorId: actor.usuarioId,
              fecha: ahora(),
            },
          ]
          const nuevo: Documento = { ...documento, estado: 'en_digitalizacion', limpieza: 'limpiando', motivoLimpieza: null }
          guardarDocumento(nuevo)
          auditor('documento', documentoId, actor, {
            accion: 'Subió el escaneo y empezó la limpieza automática',
            valorAnterior: documento.estado,
            valorNuevo: 'en_digitalizacion',
            detalle: `${escaneo.nombreArchivo} · ${escaneo.totalPaginas} ${escaneo.totalPaginas === 1 ? 'página' : 'páginas'}`,
          })
          return structuredClone(nuevo)
        }),
      )
    },

    registrarPagina(documentoId, resultado: ResultadoPagina, actor) {
      return demora(() =>
        almacen.transaccion(['paginas'], () => {
          exigirDigitalizacion(actor)
          const documento = documentoDe(documentoId)
          if (documento.limpieza !== 'limpiando') throw accionNoPermitida('Este documento no está en limpieza.')
          const pagina = paginasDe(documentoId).find((p) => (p.indice ?? p.numero) === resultado.indice)
          if (!pagina) throw noEncontrado(`El documento no tiene la página ${resultado.indice} del escaneo.`)
          const razones = resultado.razones ?? []
          const nueva: Pagina = {
            ...pagina,
            estadoLimpieza: resultado.estado,
            // Las reglas de los datos: solo una página «dudosa» lleva motivo de duda.
            motivoDuda: resultado.estado === 'dudosa' ? razones.join(' ') || 'Confianza baja.' : null,
            confianza: resultado.confianza ?? null,
            razones: resultado.estado === 'error' && resultado.motivoError ? [resultado.motivoError] : razones,
            hashOriginal: resultado.hashOriginal ?? pagina.hashOriginal ?? null,
            hashLimpia: resultado.hashLimpia ?? null,
            hashCorregida: null,
          }
          guardarPaginas(documentoId, paginasDe(documentoId).map((p) => (p.id === nueva.id ? nueva : p)))
          return structuredClone(nueva)
        }),
      )
    },

    terminarLimpieza(documentoId, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          exigirDigitalizacion(actor)
          const documento = documentoDe(documentoId)
          if (documento.limpieza !== 'limpiando') throw accionNoPermitida('Este documento no está en limpieza.')
          const paginas = paginasDe(documentoId)
          const final = estadoTrasLimpiar(paginas)
          const resumen = resumirPaginas(paginas)
          const motivo =
            final === 'con_error'
              ? (resumen.conError[0]?.razones?.[0] ?? `Faltaron ${resumen.pendientes} ${resumen.pendientes === 1 ? 'página' : 'páginas'} por limpiar.`)
              : null
          const siguiente = final === 'con_error' ? null : estadoTrasTerminarLimpieza(documento.estado)
          const nuevo: Documento = { ...documento, limpieza: final, motivoLimpieza: motivo, estado: siguiente ?? documento.estado }
          guardarDocumento(nuevo)

          const dudosas = resumen.dudosas.map((p) => p.numero).join(', ')
          auditor('documento', documentoId, actor, {
            accion: final === 'con_error' ? 'La limpieza terminó con error' : 'Terminó la limpieza automática',
            valorAnterior: ETIQUETAS_ESTADO_COLA.limpiando,
            valorNuevo: ETIQUETAS_ESTADO_COLA[final],
            detalle:
              final === 'con_error'
                ? (motivo ?? undefined)
                : resumen.dudosas.length > 0
                  ? `Páginas dudosas: ${dudosas}. Sigue a Calidad marcado con avisos.`
                  : `${resumen.total} ${resumen.total === 1 ? 'página limpia' : 'páginas limpias'}.`,
          })
          if (siguiente && siguiente !== documento.estado) {
            auditor('documento', documentoId, actor, {
              accion: 'Pasó a Calidad automáticamente',
              valorAnterior: documento.estado,
              valorNuevo: siguiente,
              detalle: 'Sin aprobación manual: la limpieza terminó sin errores.',
            })
          }
          return structuredClone(nuevo)
        }),
      )
    },

    cancelarLimpieza(documentoId, actor, motivo) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCancelarLimpieza(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const razon = motivo ?? `Cancelada por ${nombreDe(actor)}.`
          const nuevo: Documento = { ...documento, limpieza: 'con_error', motivoLimpieza: razon }
          guardarDocumento(nuevo)
          auditor('documento', documentoId, actor, {
            accion: 'Canceló la limpieza',
            valorAnterior: ETIQUETAS_ESTADO_COLA.limpiando,
            valorNuevo: ETIQUETAS_ESTADO_COLA.con_error,
            detalle: razon,
          })
          return structuredClone(nuevo)
        }),
      )
    },

    reintentarLimpieza(documentoId, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeReintentar(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          // Se vuelven a intentar las páginas que fallaron o quedaron sin limpiar; las demás se conservan.
          guardarPaginas(
            documentoId,
            paginasDe(documentoId).map((p) => (p.estadoLimpieza === 'error' ? { ...p, estadoLimpieza: 'pendiente' as const, razones: [] } : p)),
          )
          const nuevo: Documento = { ...documento, limpieza: 'limpiando', motivoLimpieza: null }
          guardarDocumento(nuevo)
          auditor('documento', documentoId, actor, {
            accion: 'Reintentó la limpieza',
            valorAnterior: ETIQUETAS_ESTADO_COLA.con_error,
            valorNuevo: ETIQUETAS_ESTADO_COLA.limpiando,
          })
          return structuredClone(nuevo)
        }),
      )
    },

    registrarCorreccion(documentoId, correccion: CorreccionPagina, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const pagina = paginasDe(documentoId).find((p) => (p.indice ?? p.numero) === correccion.indice)
          if (!pagina) throw noEncontrado(`El documento no tiene la página ${correccion.indice} del escaneo.`)
          if (pagina.eliminada) throw accionNoPermitida('Esa página está eliminada: restáurala para corregirla.')
          guardarPaginas(
            documentoId,
            paginasDe(documentoId).map((p) =>
              p.id === pagina.id ? { ...p, estadoLimpieza: 'corregida' as const, motivoDuda: null, hashCorregida: correccion.hashCorregida } : p,
            ),
          )
          return structuredClone(marcarCorregido(documento, actor, `Corrigió a mano la página ${pagina.numero}`, correccion.descripcion))
        }),
      )
    },

    eliminarPagina(documentoId, paginaId, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const paginas = paginasDe(documentoId)
          const pagina = paginas.find((p) => p.id === paginaId)
          if (!pagina || pagina.eliminada) throw noEncontrado('Esa página no existe o ya está eliminada.')
          if (paginasActivas(paginas).length <= 1) throw accionNoPermitida('Un documento no puede quedarse sin páginas. Si el escaneo está mal, usa «Reemplazar con nuevo escaneo».')
          guardarPaginas(documentoId, renumerar(paginas.map((p) => (p.id === paginaId ? { ...p, eliminada: true } : p))))
          return structuredClone(
            marcarCorregido(
              documento,
              actor,
              `Eliminó la página ${pagina.numero}`,
              'Se sacó del documento; el original sigue guardado y se puede restaurar.',
            ),
          )
        }),
      )
    },

    restaurarPagina(documentoId, paginaId, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const paginas = paginasDe(documentoId)
          const pagina = paginas.find((p) => p.id === paginaId)
          if (!pagina?.eliminada) throw noEncontrado('Esa página no está eliminada.')
          const restauradas = renumerar(paginas.map((p) => (p.id === paginaId ? { ...p, eliminada: false, numero: 9999 } : p)))
          guardarPaginas(documentoId, restauradas)
          const nueva = restauradas.find((p) => p.id === paginaId)
          return structuredClone(
            marcarCorregido(documento, actor, 'Restauró una página eliminada', `Volvió al final del documento, como página ${nueva?.numero}.`),
          )
        }),
      )
    },

    moverPagina(documentoId, paginaId, posicion, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const paginas = paginasDe(documentoId)
          const pagina = paginas.find((p) => p.id === paginaId)
          if (!pagina || pagina.eliminada) throw noEncontrado('Esa página no existe o está eliminada.')
          const total = paginasActivas(paginas).length
          if (!Number.isInteger(posicion) || posicion < 1 || posicion > total) {
            throw datosInvalidos(`La posición debe estar entre 1 y ${total}.`)
          }
          if (posicion === pagina.numero) throw datosInvalidos('La página ya está en esa posición.')
          guardarPaginas(documentoId, moverPagina(paginas, paginaId, posicion))
          return structuredClone(
            marcarCorregido(documento, actor, 'Reordenó las páginas', `Movió la página ${pagina.numero} a la posición ${posicion}.`),
          )
        }),
      )
    },

    enviarACalidad(documentoId, actor) {
      return enviarACalidad(documentoId, actor)
    },

    enviarACalidadDesdeOperaciones(documentoId, actor) {
      return enviarACalidad(documentoId, actor, true)
    },

    marcarReescanear(documentoId, actor, motivo) {
      return demora(() =>
        almacen.transaccion(['documentos', 'historial'], () => {
          exigirDigitalizacion(actor)
          const documento = documentoDe(documentoId)
          if (!puedeCambiarEstado(documento.estado, 'por_digitalizar')) {
            throw accionNoPermitida('Este documento no puede volver a «Por digitalizar» desde su estado actual.')
          }
          const nota = motivo?.trim() || null
          const nuevo: Documento = {
            ...documento,
            estado: 'por_digitalizar',
            limpieza: null,
            motivoLimpieza: null,
            notaReescaneo: nota ? `Reescanear: ${nota}` : 'Marcado para reescanear.',
          }
          guardarDocumento(nuevo)
          auditor('documento', documentoId, actor, {
            accion: 'Marcó para reescanear',
            valorAnterior: documento.estado,
            valorNuevo: 'por_digitalizar',
            detalle: nota ?? 'Sin motivo indicado.',
          })
          return structuredClone(nuevo)
        }),
      )
    },

    reemplazarPagina(documentoId, paginaId, resultado, actor, motivo) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const pagina = paginasDe(documentoId).find((p) => p.id === paginaId)
          if (!pagina || pagina.eliminada) throw noEncontrado(`La página no existe o está eliminada.`)
          const nueva: Pagina = {
            ...pagina,
            estadoLimpieza: resultado.estado,
            motivoDuda: resultado.estado === 'dudosa' ? (resultado.razones?.join(' ') || 'Confianza baja.') : null,
            confianza: resultado.confianza ?? null,
            razones: resultado.estado === 'error' && resultado.motivoError ? [resultado.motivoError] : (resultado.razones ?? []),
            hashOriginalAnterior: pagina.hashOriginal ?? null,
            hashLimpiaAnterior: pagina.hashLimpia ?? null,
            hashOriginal: resultado.hashOriginal ?? null,
            hashLimpia: resultado.hashLimpia ?? null,
            hashCorregida: null,
          }
          guardarPaginas(documentoId, paginasDe(documentoId).map((p) => (p.id === paginaId ? nueva : p)))
          const nota = motivo?.trim() || null
          marcarCorregido(documento, actor, `Reemplazó la página ${pagina.numero}`, nota ?? 'Se subió un nuevo escaneo para esta página.')
          return structuredClone(nueva)
        }),
      )
    },

    restaurarPaginaAnterior(documentoId, paginaId, resultado, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const pagina = paginasDe(documentoId).find((p) => p.id === paginaId)
          if (!pagina || pagina.eliminada) throw noEncontrado(`La página no existe o está eliminada.`)
          if (!pagina.hashOriginalAnterior) throw accionNoPermitida('Esta página no tiene versión anterior para restaurar.')
          const restaurada: Pagina = {
            ...pagina,
            estadoLimpieza: resultado.estado,
            motivoDuda: resultado.estado === 'dudosa' ? (resultado.razones?.join(' ') || 'Confianza baja.') : null,
            confianza: resultado.confianza ?? null,
            razones: resultado.razones ?? [],
            hashOriginal: resultado.hashOriginal ?? pagina.hashOriginalAnterior,
            hashLimpia: resultado.hashLimpia ?? pagina.hashLimpiaAnterior ?? null,
            hashCorregida: null,
            hashOriginalAnterior: null,
            hashLimpiaAnterior: null,
          }
          guardarPaginas(documentoId, paginasDe(documentoId).map((p) => (p.id === paginaId ? restaurada : p)))
          marcarCorregido(documento, actor, `Restauró la página ${pagina.numero} al escaneo anterior`, 'Se deshizo el reemplazo.')
          return structuredClone(restaurada)
        }),
      )
    },

    insertarPagina(documentoId, posicion, resultado, actor) {
      return demora(() =>
        almacen.transaccion(['documentos', 'paginas', 'historial'], () => {
          const documento = documentoDe(documentoId)
          const impedimento = motivoNoPuedeCorregir(documento, actor)
          if (impedimento) throw accionNoPermitida(impedimento)
          const paginas = paginasDe(documentoId)
          const activas = paginasActivas(paginas)
          const totalActivo = activas.length
          if (!Number.isInteger(posicion) || posicion < 1 || posicion > totalActivo + 1) {
            throw datosInvalidos(`La posición debe estar entre 1 y ${totalActivo + 1}.`)
          }
          const idNueva = idDePagina(documentoId, resultado.indice)
          const nueva: Pagina = {
            id: idNueva,
            documentoId,
            numero: posicion,
            archivo: `insercion_p${resultado.indice}.png`,
            estadoLimpieza: resultado.estado,
            motivoDuda: resultado.estado === 'dudosa' ? (resultado.razones?.join(' ') || 'Confianza baja.') : null,
            confianza: resultado.confianza ?? null,
            razones: resultado.razones ?? [],
            indice: resultado.indice,
            hashOriginal: resultado.hashOriginal ?? null,
            hashLimpia: resultado.hashLimpia ?? null,
            hashCorregida: null,
            eliminada: false,
          }
          // Desplaza las páginas en la posición y siguientes
          const actualizadas = paginas.map((p) => {
            if (!p.eliminada && p.numero >= posicion) return { ...p, numero: p.numero + 1 }
            return p
          })
          guardarPaginas(documentoId, [...actualizadas, nueva])
          return structuredClone(marcarCorregido(documento, actor, `Insertó una página en la posición ${posicion}`, `Nueva página limpiada automáticamente.`))
        }),
      )
    },
  }
}
