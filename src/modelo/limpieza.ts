import { puede } from './permisos'
import type { FechaHoraISO, Id } from './comunes'
import { puedeCambiarEstado, type Documento, type EstadoDocumento, type Pagina } from './flujo'
import type { Actor } from './solicitud'

/**
 * Digitalización y limpieza automática (parte 6).
 *
 * El flujo del documento no cambia: `por_digitalizar → en_digitalizacion → en_calidad`. La limpieza lo hace el
 * sistema solo; mientras corre, el documento está «en digitalización» y su estado de limpieza es `limpiando`. Al
 * terminar pasa solo a Calidad, sin aprobación manual. El estado de limpieza es aparte del estado del flujo
 * para no tocar el resto de las pantallas y contadores.
 */

export const ESTADOS_LIMPIEZA_DOCUMENTO = ['limpiando', 'limpio', 'limpio_con_avisos', 'corregido_a_mano', 'con_error'] as const
export type EstadoLimpiezaDocumento = (typeof ESTADOS_LIMPIEZA_DOCUMENTO)[number]

/** Lo que se ve en la cola: «por digitalizar» (aún sin escaneo) más los estados de limpieza. */
export const ESTADOS_COLA = ['por_digitalizar', ...ESTADOS_LIMPIEZA_DOCUMENTO] as const
export type EstadoCola = (typeof ESTADOS_COLA)[number]

/** El escaneo que se subió para un documento. Los originales no salen del servicio de limpieza local. */
export interface Escaneo {
  id: Id
  documentoId: Id
  /** Número de escaneo del documento en el servicio: un documento que vuelve de Calidad se escanea otra vez. */
  numero: number
  nombreArchivo: string
  tipo: 'pdf' | 'imagenes'
  totalPaginas: number
  hashArchivo: string
  subidoPorId: Id
  fecha: FechaHoraISO
}

// ---------- Qué documentos están en la cola y en qué estado ----------

/**
 * El estado del documento en la cola, o `null` si no corresponde a Digitalización. Entran los que esperan escaneo
 * y los que ya se procesaron aquí (para ver cómo quedaron); los que Calidad devolvió por la imagen vuelven como
 * «por digitalizar».
 */
export function estadoDeCola(documento: Pick<Documento, 'estado' | 'limpieza'>): EstadoCola | null {
  switch (documento.estado) {
    case 'por_digitalizar':
    case 'en_digitalizacion':
      return documento.limpieza ?? 'por_digitalizar'
    case 'observado_imagen':
      return 'por_digitalizar'
    case 'en_calidad':
    case 'observado_datos':
      return documento.limpieza ?? null
    default:
      return null
  }
}

// ---------- Permisos ----------

const ESTADOS_QUE_ADMITEN_ESCANEO: readonly EstadoDocumento[] = ['por_digitalizar', 'en_digitalizacion', 'observado_imagen']
const ESTADOS_QUE_ADMITEN_CORRECCION: readonly EstadoDocumento[] = ['en_digitalizacion', 'en_calidad', 'observado_imagen']

export const puedeOperarDigitalizacion = (actor: Actor) => puede('digitalizar', actor.rol)

const SOLO_DIGITALIZACION = 'Solo un Colaborador sube escaneos y corrige páginas. Tu rol puede ver el estado.'

export function motivoNoPuedeSubirEscaneo(documento: Pick<Documento, 'estado' | 'limpieza'>, actor: Actor): string | null {
  if (!puedeOperarDigitalizacion(actor)) return SOLO_DIGITALIZACION
  if (documento.limpieza === 'limpiando') return 'Este documento ya se está limpiando.'
  if (!ESTADOS_QUE_ADMITEN_ESCANEO.includes(documento.estado)) {
    return 'Este documento ya pasó a Calidad: si hay que escanearlo otra vez, Calidad lo devuelve con una observación.'
  }
  if (documento.limpieza && documento.limpieza !== 'con_error' && documento.estado !== 'observado_imagen') {
    return 'Este documento ya tiene su escaneo limpio. Si algo quedó mal, ábrelo y corrígelo a mano.'
  }
  return null
}

export function motivoNoPuedeCorregir(documento: Pick<Documento, 'estado' | 'limpieza'>, actor: Actor): string | null {
  if (!puedeOperarDigitalizacion(actor)) return SOLO_DIGITALIZACION
  if (documento.limpieza === 'limpiando') return 'Espera a que termine la limpieza, o cancélala, para corregir páginas.'
  if (!documento.limpieza) return 'Este documento todavía no tiene un escaneo limpio que corregir.'
  if (!ESTADOS_QUE_ADMITEN_CORRECCION.includes(documento.estado)) {
    return 'Este documento ya no está en Digitalización ni en Calidad: no se puede corregir.'
  }
  return null
}

export function motivoNoPuedeCancelarLimpieza(documento: Pick<Documento, 'limpieza'>, actor: Actor): string | null {
  if (!puedeOperarDigitalizacion(actor)) return SOLO_DIGITALIZACION
  return documento.limpieza === 'limpiando' ? null : 'Solo se cancela una limpieza que está en marcha.'
}

export function motivoNoPuedeReintentar(documento: Pick<Documento, 'estado' | 'limpieza'>, actor: Actor): string | null {
  if (!puedeOperarDigitalizacion(actor)) return SOLO_DIGITALIZACION
  if (documento.limpieza !== 'con_error') return 'Solo se reintenta una limpieza que terminó con error.'
  return documento.estado === 'en_digitalizacion' ? null : 'Este documento ya no está en digitalización.'
}

/** El documento que se corrigió a mano mientras Calidad lo había devuelto: no avanza solo, lo envía la persona. */
export function puedeEnviarseACalidad(documento: Pick<Documento, 'estado' | 'limpieza'>): boolean {
  return documento.estado === 'en_digitalizacion' && documento.limpieza === 'corregido_a_mano'
}

// ---------- Páginas ----------

export interface ResumenPaginas {
  /** Páginas del documento, sin contar las eliminadas. */
  total: number
  limpias: number
  dudosas: Pagina[]
  conError: Pagina[]
  pendientes: number
  corregidas: number
}

/** Las páginas que cuentan: las eliminadas siguen guardadas, pero no son parte del documento. */
export const paginasActivas = (paginas: readonly Pagina[]): Pagina[] =>
  paginas.filter((p) => !p.eliminada).sort((a, b) => a.numero - b.numero)

export function resumirPaginas(paginas: readonly Pagina[]): ResumenPaginas {
  const activas = paginasActivas(paginas)
  return {
    total: activas.length,
    limpias: activas.filter((p) => p.estadoLimpieza === 'limpia').length,
    dudosas: activas.filter((p) => p.estadoLimpieza === 'dudosa'),
    conError: activas.filter((p) => p.estadoLimpieza === 'error'),
    pendientes: activas.filter((p) => p.estadoLimpieza === 'pendiente').length,
    corregidas: activas.filter((p) => p.estadoLimpieza === 'corregida').length,
  }
}

/** Cómo termina una limpieza según sus páginas: con error si alguna falló, con avisos si alguna quedó dudosa. */
export function estadoTrasLimpiar(paginas: readonly Pagina[]): Extract<EstadoLimpiezaDocumento, 'limpio' | 'limpio_con_avisos' | 'con_error'> {
  const resumen = resumirPaginas(paginas)
  if (resumen.conError.length > 0 || resumen.pendientes > 0) return 'con_error'
  return resumen.dudosas.length > 0 ? 'limpio_con_avisos' : 'limpio'
}

/** A dónde pasa solo un documento al terminar la limpieza: a Calidad, si la máquina de estados lo permite. */
export function estadoTrasTerminarLimpieza(estado: EstadoDocumento): EstadoDocumento | null {
  return puedeCambiarEstado(estado, 'en_calidad') ? 'en_calidad' : null
}

/** Los números de página deben ser 1, 2, 3… sin huecos: las eliminadas van al final. */
export function renumerar(paginas: readonly Pagina[]): Pagina[] {
  const activas = paginasActivas(paginas)
  const eliminadas = paginas.filter((p) => p.eliminada).sort((a, b) => a.numero - b.numero)
  return [...activas, ...eliminadas].map((p, i) => ({ ...p, numero: i + 1 }))
}

/** Mueve una página a otra posición (1 a N entre las activas) y renumera. */
export function moverPagina(paginas: readonly Pagina[], paginaId: Id, posicion: number): Pagina[] {
  const activas = paginasActivas(paginas)
  const desde = activas.findIndex((p) => p.id === paginaId)
  if (desde === -1) return renumerar(paginas)
  const [movida] = activas.splice(desde, 1)
  activas.splice(Math.min(Math.max(posicion, 1), activas.length + 1) - 1, 0, movida as Pagina)
  const eliminadas = paginas.filter((p) => p.eliminada).sort((x, y) => x.numero - y.numero)
  // Se numera en el orden nuevo, sin volver a ordenar por el número viejo.
  return [...activas, ...eliminadas].map((p, i) => ({ ...p, numero: i + 1 }))
}

export interface ConteoDePaginas {
  registradas: number
  escaneadas: number
  coincide: boolean
  /** Qué decirle a la persona; `null` si coincide. */
  aviso: string | null
}

/** El registro dice cuántas páginas tiene el documento: el escaneo debe tener las mismas. */
export function compararConteo(registradas: number, escaneadas: number): ConteoDePaginas {
  if (registradas === escaneadas) return { registradas, escaneadas, coincide: true, aviso: null }
  const falta = escaneadas < registradas
  const diferencia = Math.abs(registradas - escaneadas)
  return {
    registradas,
    escaneadas,
    coincide: false,
    aviso: `El registro dice ${registradas} ${registradas === 1 ? 'página' : 'páginas'} y el escaneo tiene ${escaneadas}. ${
      falta ? `Faltan ${diferencia}` : `Sobran ${diferencia}`
    }: revisa que no falte ni sobre ninguna hoja.`,
  }
}
