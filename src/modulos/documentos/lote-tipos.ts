import type { ResultadoOcr } from '@/servicios'

export const VERSION_LOTE = 1
export const CLAVE_LOTE = (solicitudId: string) => `archivo-digital.lote.${solicitudId}`

// ---------- Estados y fases ----------

export const ESTADOS_ITEM_LOTE = ['en_cola', 'leyendo', 'listo', 'con_dudas', 'registrado', 'error'] as const
export type EstadoItemLote = (typeof ESTADOS_ITEM_LOTE)[number]

export const FASES_LOTE = ['carga', 'cola', 'resumen'] as const
export type FaseLote = (typeof FASES_LOTE)[number]

// ---------- Elemento del lote ----------

export interface ItemLote {
  /** Identificador único dentro del lote (no es el id del documento). */
  id: string
  archivoNombre: string
  archivoTamano: number
  /** SHA-256 del contenido; `null` mientras no se calcula. */
  archivoHash: string | null
  estado: EstadoItemLote
  /** Resultado del OCR; `null` hasta que termina. */
  resultadoOcr: ResultadoOcr | null
  /** Id del documento registrado; `null` si aún no se registra. */
  documentoId: string | null
  /** Código de barras del sistema asignado al registrar. */
  codigoBarras: string | null
  /** Mensaje de error si estado === 'error'. */
  errorMensaje: string | null
  /** Otro tipo que el OCR cree que es el archivo. No se aplica: se avisa en la revisión del documento. */
  tipoSugerido?: string | null
}

// ---------- Ajustes comunes para todos los documentos ----------

export interface AjustesCompartidosLote {
  gerenciaId: string
  tipoDocumentalId: string
  cajaId: string | null
  contenedor: string | null
}

// ---------- Estado completo del lote (persistido) ----------

export interface EstadoLotePersistido {
  version: typeof VERSION_LOTE
  solicitudId: string
  items: ItemLote[]
  fase: FaseLote
  ajustes: AjustesCompartidosLote
}

// ---------- Aviso de duplicado dentro del lote ----------

export type TipoDuplicadoLote = 'hash' | 'codigoBarras'

export interface AvisoDuplicadoLote {
  id: string
  tipo: TipoDuplicadoLote
  itemIds: [string, string]
  /** El usuario lo vio y decidió continuar. */
  descartado: boolean
}

// ---------- Etiquetas y tonos para las pantallas ----------

export const ETIQUETAS_ESTADO_ITEM: Record<EstadoItemLote, string> = {
  en_cola: 'En cola',
  leyendo: 'Leyendo…',
  listo: 'Listo para revisar',
  con_dudas: 'Con dudas',
  registrado: 'Registrado',
  error: 'Error',
}

export type TonoItem = 'neutro' | 'info' | 'atencion' | 'exito' | 'error'

export const TONO_ESTADO_ITEM: Record<EstadoItemLote, TonoItem> = {
  en_cola: 'neutro',
  leyendo: 'info',
  listo: 'info',
  con_dudas: 'atencion',
  registrado: 'exito',
  error: 'error',
}

/** ¿El estado es terminal? Los terminales no vuelven a la cola. */
export const esTerminal = (estado: EstadoItemLote) => estado === 'registrado' || estado === 'error'

/** ¿El elemento está listo para que la persona lo revise? */
export const esperaRevision = (estado: EstadoItemLote) => estado === 'listo' || estado === 'con_dudas'

/** Criterio para ordenar la revisión: primero los con dudas, luego los listos. */
export function ordenRevision(a: ItemLote, b: ItemLote): number {
  const prioridad = (item: ItemLote) => (item.estado === 'con_dudas' ? 0 : 1)
  return prioridad(a) - prioridad(b)
}

// ---------- Datos que PantallaLote pasa a /registro al abrir la revisión guiada ----------

export interface EstadoLoteNavegacion {
  solicitudId: string
  itemId: string
  /** Posición 1-based dentro de la cola de revisión. */
  posicion: number
  /** Total de items en la cola de revisión en ese momento. */
  total: number
  anteriorId: string | null
  siguienteId: string | null
}
