import { puede } from './permisos'
import type { Caja, Documento, EstadoCaja, EstadoDocumento, Lote, Observacion, Pagina } from './flujo'
import { ESTADOS_DE_CAJA_APROBABLES } from './caja'
import { compararConteo, paginasActivas, resumirPaginas, type ConteoDePaginas } from './limpieza'
import type { Actor, EstadoSolicitud, Solicitud } from './solicitud'

/**
 * Calidad (parte 7): una sola decisión por documento.
 *
 * - **Aprobar:** `en_calidad → publicado`. El documento queda visible para la búsqueda.
 * - **Devolver a Digitalización:** `en_calidad → observado_imagen`, con un motivo obligatorio. Digitalización lo
 *   corrige o lo vuelve a escanear y, al terminar, vuelve a Calidad.
 *
 * No hay segunda aprobación. Las transiciones del documento ya están en `flujo.ts`; aquí solo están las reglas de
 * quién decide, qué se pide, cómo se marcan los que traen avisos y qué pasa con la caja y la solicitud.
 */

// ---------- Quién decide ----------

export const puedeDecidirCalidad = (actor: Actor) => puede('decidir_calidad', actor.rol)

const SOLO_CALIDAD = 'Solo un Colaborador aprueba o devuelve documentos. Tu rol puede ver el estado.'

/** Por qué no se puede decidir sobre este documento, o `null` si se puede. */
export function motivoNoPuedeDecidir(documento: Pick<Documento, 'estado'>, actor: Actor): string | null {
  if (!puedeDecidirCalidad(actor)) return SOLO_CALIDAD
  switch (documento.estado) {
    case 'en_calidad':
      return null
    case 'publicado':
      return 'Este documento ya está publicado: la decisión ya se tomó.'
    case 'observado_imagen':
      return 'Este documento ya se devolvió a Digitalización y espera su corrección.'
    case 'observado_datos':
      return 'Este documento está devuelto por un error de datos y espera su corrección en el registro.'
    default:
      return 'Este documento todavía no llegó a Calidad.'
  }
}

// ---------- Devolver: el motivo es obligatorio ----------

export const MOTIVO_DEVOLUCION_MINIMO = 10
export const MOTIVO_DEVOLUCION_MAXIMO = 300

/** Qué le falta al motivo de una devolución, o `null` si está bien. */
export function problemaDelMotivo(motivo: string): string | null {
  const texto = motivo.trim()
  if (texto === '') return 'Escribe el motivo: Digitalización necesita saber qué corregir.'
  if (texto.length < MOTIVO_DEVOLUCION_MINIMO) {
    return `Explica un poco más el motivo (al menos ${MOTIVO_DEVOLUCION_MINIMO} letras).`
  }
  if (texto.length > MOTIVO_DEVOLUCION_MAXIMO) return `El motivo admite hasta ${MOTIVO_DEVOLUCION_MAXIMO} letras.`
  return null
}

// ---------- Lo que Calidad escribió al devolver ----------

export interface DevolucionDeCalidad {
  motivo: string
  /** La página que Calidad señaló, si señaló una. */
  paginaNumero: number | null
  fecha: string
}

/** La devolución por imagen más reciente que sigue abierta en un documento, o `null` si no tiene. */
export function devolucionDeCalidad(observaciones: readonly Observacion[], documentoId: string): DevolucionDeCalidad | null {
  const abiertas = observaciones
    .filter((o) => o.documentoId === documentoId && o.tipoError === 'imagen' && o.estado === 'abierta')
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
  const ultima = abiertas[0]
  return ultima ? { motivo: ultima.descripcion, paginaNumero: ultima.paginaNumero, fecha: ultima.fecha } : null
}

// ---------- Páginas con imagen ----------

/** Una página escaneada y limpiada guarda la huella de su imagen; las de los datos de ejemplo no tienen ninguna. */
export const paginaTieneImagen = (pagina: Pick<Pagina, 'hashOriginal' | 'hashLimpia' | 'hashCorregida'>) =>
  Boolean(pagina.hashOriginal || pagina.hashLimpia || pagina.hashCorregida)

export const AVISO_SIN_IMAGENES =
  'Sin imágenes: en un documento real no se podría aprobar sin escaneo. En el prototipo se permite para poder probar el flujo.'

// ---------- Qué trae cada documento: marcas de revisión ----------

export interface MarcasDeRevision {
  /** Números de las páginas que el sistema marcó como dudosas. */
  dudosas: number[]
  /** Números de las páginas que Digitalización corrigió a mano. */
  corregidas: number[]
  /** Trae páginas dudosas o corregidas a mano: Calidad debe mirarlo con más atención. */
  conAvisos: boolean
  /** Páginas escaneadas contra páginas registradas; `null` si el documento no tiene escaneo en el sistema. */
  conteo: ConteoDePaginas | null
}

type DocumentoMarcable = Pick<Documento, 'limpieza' | 'cantidadPaginas'>

export function marcasDeRevision(documento: DocumentoMarcable, paginas: readonly Pagina[]): MarcasDeRevision {
  const activas = paginasActivas(paginas)
  const resumen = resumirPaginas(paginas)
  const dudosas = resumen.dudosas.map((p) => p.numero)
  const corregidas = activas.filter((p) => p.estadoLimpieza === 'corregida').map((p) => p.numero)
  return {
    dudosas,
    corregidas,
    conAvisos: dudosas.length > 0 || corregidas.length > 0 || documento.limpieza === 'limpio_con_avisos' || documento.limpieza === 'corregido_a_mano',
    conteo: activas.length > 0 ? compararConteo(documento.cantidadPaginas, activas.length) : null,
  }
}

/**
 * Orden de la cola: primero los que traen avisos de limpieza (más páginas dudosas, antes), luego los que tienen un
 * conteo de páginas distinto del registro, y al final los demás.
 */
export function prioridadDeRevision(marcas: MarcasDeRevision): number {
  if (marcas.conAvisos) return 0 - Math.min(marcas.dudosas.length + marcas.corregidas.length, 99) / 100
  if (marcas.conteo && !marcas.conteo.coincide) return 1
  return 2
}

// ---------- Qué pasa con la caja y la solicitud ----------

/** Un documento anulado no cuenta; uno en borrador sí: todavía falta. */
const cuentan = (documentos: readonly Pick<Documento, 'estado'>[]) => documentos.filter((d) => d.estado !== 'anulado')
const todosPublicados = (documentos: readonly Pick<Documento, 'estado'>[]) => {
  const lista = cuentan(documentos)
  return lista.length > 0 && lista.every((d) => d.estado === 'publicado')
}

const CAJAS_QUE_PUEDEN_APROBARSE: readonly EstadoCaja[] = ESTADOS_DE_CAJA_APROBABLES

/**
 * Tras publicar un documento, su caja pasa a «aprobada» si todos los documentos que están en ella ya están
 * publicados. Si falta alguno (de esta u otra solicitud), sigue como estaba. `null`: no cambia.
 */
export function estadoCajaTrasPublicar(caja: Pick<Caja, 'estado'>, documentosDeLaCaja: readonly Pick<Documento, 'estado'>[]): EstadoCaja | null {
  return CAJAS_QUE_PUEDEN_APROBARSE.includes(caja.estado) && todosPublicados(documentosDeLaCaja) ? 'aprobada' : null
}

/** Si un documento vuelve a Digitalización, su caja ya no está «en calidad»: vuelve a «en digitalización». */
export function estadoCajaTrasDevolver(caja: Pick<Caja, 'estado'>): EstadoCaja | null {
  return caja.estado === 'en_calidad' ? 'en_digitalizacion' : null
}

/**
 * Tras publicar un documento, la solicitud se completa cuando todos sus documentos están publicados. Nadie la completa
 * a mano: la cierra el sistema. `null`: no cambia.
 */
export function estadoSolicitudTrasPublicar(
  solicitud: Pick<Solicitud, 'estado'>,
  documentosDeLaSolicitud: readonly Pick<Documento, 'estado'>[],
): EstadoSolicitud | null {
  return solicitud.estado === 'en_digitalizacion' && todosPublicados(documentosDeLaSolicitud) ? 'completada' : null
}

// ---------- Lotes: una sola aprobación del lote completo ----------

/**
 * Un documento devuelto sale del lote y queda observado hasta que Digitalización lo corrija y lo reenvíe; uno anulado
 * no cuenta. El resto del lote se puede aprobar sin esperarlo.
 */
const FUERA_DEL_LOTE: readonly EstadoDocumento[] = ['observado_datos', 'observado_imagen', 'anulado']

export const estaFueraDelLote = (documento: Pick<Documento, 'estado'>) => FUERA_DEL_LOTE.includes(documento.estado)

/** Los documentos que de verdad forman el lote (sin los devueltos ni los anulados). */
export const documentosVigentesDelLote = <T extends Pick<Documento, 'estado'>>(documentos: readonly T[]): T[] =>
  documentos.filter((d) => !estaFueraDelLote(d))

/** Un lote queda «Aprobado» cuando todos sus documentos vigentes están publicados. */
export function loteQuedaAprobado(documentosDelLote: readonly Pick<Documento, 'estado'>[]): boolean {
  const vigentes = documentosVigentesDelLote(documentosDelLote)
  return vigentes.length > 0 && vigentes.every((d) => d.estado === 'publicado')
}

/** Cantidad de documentos y de páginas que le quedan al lote. */
export const cifrasDelLote = (documentosDelLote: readonly Pick<Documento, 'cantidadPaginas'>[]) => ({
  cantidadDocumentos: documentosDelLote.length,
  paginas: documentosDelLote.reduce((total, d) => total + d.cantidadPaginas, 0),
})

/** Por qué no se puede aprobar este lote, o `null` si se puede. */
export function motivoNoPuedeAprobarLote(lote: Pick<Lote, 'estado'>, documentosDelLote: readonly Pick<Documento, 'estado'>[], actor: Actor): string | null {
  if (!puedeDecidirCalidad(actor)) return SOLO_CALIDAD
  if (lote.estado === 'aprobado') return 'Este lote ya está aprobado: la decisión ya se tomó.'
  if (lote.estado === 'en_digitalizacion') return 'Este lote todavía está en Digitalización.'
  if (!documentosDelLote.some((d) => d.estado === 'en_calidad')) return 'Este lote no tiene documentos en calidad por aprobar.'
  return null
}

/** Los estados del documento que cuentan como «ya decidido por Calidad». */
export const ESTADOS_DECIDIDOS_POR_CALIDAD: readonly EstadoDocumento[] = ['publicado', 'observado_imagen']

