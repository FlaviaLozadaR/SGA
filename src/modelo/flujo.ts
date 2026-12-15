import type { FechaHoraISO, FechaISO, Id, NivelSeguridad } from './comunes'
import type { EstadoLimpiezaDocumento } from './limpieza'

// La solicitud (paso 1) y sus reglas están en `solicitud.ts`.

// ---------- Documento (pasos 2 a 5) ----------

export const ESTADOS_DOCUMENTO = [
  'borrador',
  'por_digitalizar',
  'en_digitalizacion',
  'en_calidad',
  'observado_datos',
  'observado_imagen',
  'publicado',
  'anulado',
] as const
export type EstadoDocumento = (typeof ESTADOS_DOCUMENTO)[number]

/**
 * Cambios de estado permitidos. Con observaciones, el documento vuelve al paso 2
 * (error de datos) o al paso 3 (error de imagen). No hay borrado: solo anulación.
 */
export const TRANSICIONES_DOCUMENTO: Record<EstadoDocumento, readonly EstadoDocumento[]> = {
  // De Producción se pasa a Control de Calidad; el camino de antes (borrador → por digitalizar) sigue valiendo para los datos anteriores.
  borrador: ['en_calidad', 'por_digitalizar', 'anulado'],
  por_digitalizar: ['en_digitalizacion', 'publicado', 'anulado'],
  en_digitalizacion: ['en_calidad', 'por_digitalizar', 'publicado', 'anulado'],
  en_calidad: ['observado_datos', 'observado_imagen', 'publicado', 'por_digitalizar'],
  observado_datos: ['en_calidad', 'anulado'],
  observado_imagen: ['en_digitalizacion', 'anulado'],
  publicado: [],
  anulado: [],
}

export function puedeCambiarEstado(desde: EstadoDocumento, hacia: EstadoDocumento): boolean {
  return TRANSICIONES_DOCUMENTO[desde].includes(hacia)
}

/** A dónde va un documento al llegar a Archivo: Archivo Intermedio o Custodia Externa. */
export const DESTINOS_DE_ARCHIVO = ['AI', 'CE'] as const
export type DestinoDeArchivo = (typeof DESTINOS_DE_ARCHIVO)[number]
export const ETIQUETAS_DESTINO_DE_ARCHIVO: Record<DestinoDeArchivo, string> = { AI: 'Archivo Intermedio (AI)', CE: 'Custodia Externa (CE)' }

/** Cuando documentos de Archivo Intermedio se empacan en una Caja de Archivo Final y se despachan al almacén de custodia: ya son Archivo Final. */
export interface DespachoExterno {
  /** La caja del almacén de custodia donde se empacaron. */
  cajaExterna: string
  /** El contenedor (número de cosido) dentro de esa caja. */
  contenedor: string
  /** El número de remesa del despacho, igual para todos los documentos que salieron juntos: REM-2026-0038. */
  remesa: string
  fecha: FechaHoraISO
  porId: Id
  /** Quien hace el traslado; en los despachos anteriores no está y vale quien lo registró. */
  responsableId?: Id
}

export interface TranscripcionDelPdf {
  /** Un texto por página, en orden. */
  paginas: string[]
  /** `pdf`: el archivo ya traía su texto. `ocr`: se leyó de la imagen y puede tener errores. */
  origen: 'pdf' | 'ocr'
}

/** La acción del historial; no cuenta como un cambio del documento para los tiempos. */
export const ACCION_TRANSCRIBIR = 'Transcribió el PDF'

/** El PDF que se carga en Digitalización: solo PDF. */
export interface PdfDelDocumento {
  nombre: string
  /** En bytes. */
  tamano: number
  /** Páginas que se pudieron contar; `null` si no se pudo. */
  paginas: number | null
  subidoPorId: Id
  fecha: FechaHoraISO
  /** El texto que se leyó del PDF, para buscarlo. Al reemplazar o quitar el PDF se va con él. */
  transcripcion?: TranscripcionDelPdf
}

export const CLASES_DOCUMENTO = ['fiscalizacion', 'contrato'] as const
export type ClaseDocumento = (typeof CLASES_DOCUMENTO)[number]

export interface Documento {
  id: Id
  /** Solo en solicitudes repartidas: quién quedó a cargo del envío en el que va este documento (`null`: Control de Calidad). */
  responsableDeEtapaId?: Id | null
  /** 9 dígitos, lo asigna el sistema al registrar y nunca se escribe a mano. Clave del documento. */
  codigoBarras: string
  solicitudId: Id
  titulo: string
  /** `null` en tipos que no son fiscalización ni contrato, como "Libro contable". */
  clase: ClaseDocumento | null
  tipoDocumentalId: Id
  gerenciaId: Id
  /** Se repite entre documentos del mismo contrato: no es clave. */
  numeroPedido: string | null
  numeroBoletin: string | null
  detalleBoletin: string | null
  ges: string | null
  contratoMarco: string | null
  proveedorId: Id | null
  fechaInicio: FechaISO | null
  fechaFinal: FechaISO | null
  formato: 'fisico' | 'digital'
  version: 'original' | 'copia'
  /** Preguntas distintas en el SGA; su significado exacto está por confirmar. */
  seDigitaliza: boolean
  seEscanea: boolean
  cantidadPaginas: number
  estado: EstadoDocumento
  nivelSeguridad: NivelSeguridad
  cajaId: Id | null
  /** La carpeta de proceso a la que se agregó; solo agrupa, no cambia nada más. */
  carpetaId?: Id | null
  /** Referencia dentro de la caja, de formato libre: su definición está por confirmar. */
  contenedor: string | null
  loteId: Id | null
  gestorId: Id
  fechaRegistro: FechaISO
  /** Documento padre, si este es un adjunto. */
  documentoPadreId: Id | null
  /** Valores de los campos propios del tipo documental, por id de campo. */
  valoresCampos: Record<Id, string>
  /** Código propio del documento (por ejemplo, un número de oficio). No es el código de barras. */
  codigoDocumento: string | null
  fechaDocumento: FechaISO | null
  folio: string | null
  observaciones: string | null
  /** Sirve para las búsquedas. */
  tema: string | null
  /** Por qué se registró aunque ya existía otro igual (una copia, una versión…). */
  motivoDuplicado: string | null
  /** El PDF cargado en Digitalización; `null` o ausente si todavía no se cargó. */
  pdf?: PdfDelDocumento | null
  /** Dónde queda al llegar a Archivo. */
  destinoDeArchivo?: DestinoDeArchivo | null
  /** Su despacho a Archivo Final; con él, el documento ya es Archivo Final. */
  despachoExterno?: DespachoExterno | null
  /** Documento físico: la caja donde está. `trabajo` sirve a Producción, Control de Calidad y Digitalización; después, `archivo_intermedio` o `custodia_externa`. Es una anotación. */
  cajasPorEtapa?: Partial<Record<string, string>>
  /** El contenedor (número de cosido) dentro de cada una de esas cajas, con las mismas claves. */
  contenedoresPorEtapa?: Partial<Record<string, string>>
  /** Se sacó de su caja en Archivo Intermedio y todavía no se puso en otra. */
  sinCaja?: boolean
  /** Cómo va la limpieza automática de su escaneo; `null` o ausente si todavía no se escaneó. */
  limpieza?: EstadoLimpiezaDocumento | null
  /** Por qué terminó con error, o quién la canceló. */
  motivoLimpieza?: string | null
  /** Nota visible en la cola cuando el documento volvió a «Por digitalizar» para ser reescaneado. */
  notaReescaneo?: string | null
}

// ---------- Caja ----------

export const ESTADOS_CAJA = ['abierta', 'en_digitalizacion', 'en_calidad', 'aprobada', 'cerrada'] as const
export type EstadoCaja = (typeof ESTADOS_CAJA)[number]

/** A qué archivo pertenece una caja: se queda en oficinas o va a custodia externa. */
export const PROCESOS_DE_CAJA = ['AI', 'CE'] as const
export type ProcesoDeCaja = (typeof PROCESOS_DE_CAJA)[number]
export const ETIQUETAS_PROCESO_DE_CAJA: Record<ProcesoDeCaja, string> = {
  AI: 'Archivo Intermedio',
  CE: 'Archivo Final',
}

export interface Caja {
  /** Identificador interno: los números de caja se reciclan y no deben mezclar historiales. */
  id: Id
  /** Número visible de 9 dígitos, por ejemplo 013000515. */
  numero: string
  codigoAnterior: string | null
  tipo: 'temporal' | 'definitiva'
  ubicacion: string
  gerenciaId: Id
  estado: EstadoCaja
  responsableId: Id | null
  proceso: ProcesoDeCaja
  /** Se anota solo al cambiar el proceso. */
  procesoAnterior?: ProcesoDeCaja | null
  precinto1: string | null
  precinto2: string | null
  descripcion: string
  fechaRecepcion: FechaISO
  /**
   * Marcada como cerrada (llena) por quien la armó. Es aparte del estado «cerrada» de las cajas históricas: conserva su
   * contenido y se puede reabrir; también se reabre sola cuando le sacan documentos.
   */
  cierre?: { porId: Id; fecha: FechaHoraISO } | null
}

// ---------- Digitalización (paso 3) ----------

export const ESTADOS_LIMPIEZA = ['pendiente', 'limpia', 'dudosa', 'corregida', 'error'] as const
export type EstadoLimpieza = (typeof ESTADOS_LIMPIEZA)[number]

export interface Pagina {
  id: Id
  documentoId: Id
  numero: number
  archivo: string
  estadoLimpieza: EstadoLimpieza
  /** Por qué el sistema la marcó como dudosa. */
  motivoDuda: string | null
  /** Número de página en el escaneo del servicio de limpieza. No cambia al reordenar. Sin él, es `numero`. */
  indice?: number
  /** Puntaje de confianza de la limpieza (0 a 1). */
  confianza?: number | null
  razones?: string[]
  /** Hashes SHA-256 del original, de la limpia y, si se corrigió a mano, de la corregida. */
  hashOriginal?: string | null
  hashLimpia?: string | null
  hashCorregida?: string | null
  /** Hashes del original y la limpia anteriores al último reemplazo (disponible para deshacer). */
  hashOriginalAnterior?: string | null
  hashLimpiaAnterior?: string | null
  /** Se saca del documento, pero el original sigue guardado y se puede restaurar. */
  eliminada?: boolean
}

// ---------- Lote y observaciones (paso 4) ----------

export const ESTADOS_LOTE = ['en_digitalizacion', 'en_calidad', 'aprobado'] as const
export type EstadoLote = (typeof ESTADOS_LOTE)[number]

/** Las columnas numéricas siguen el reporte "Lotes aprobados por mes" del SGA actual. */
export interface Lote {
  id: Id
  codigo: string
  cajaId: Id
  usuarioId: Id
  fechaRecibido: FechaISO
  /** Cuándo se envió a calidad; `null` mientras siga en digitalización. */
  fechaEnviado: FechaISO | null
  fechaAprobado: FechaISO | null
  /** Verde si la subida salió bien, rojo si tiene errores. */
  resultado: 'verde' | 'rojo'
  estado: EstadoLote
  cantidadDocumentos: number
  aprobados: number
  aceptados: number
  paginas: number
}

export const TIPOS_ERROR = ['datos', 'imagen'] as const
export type TipoError = (typeof TIPOS_ERROR)[number]

export interface Observacion {
  id: Id
  documentoId: Id
  tipoError: TipoError
  descripcion: string
  estado: 'abierta' | 'resuelta'
  marcadaPorId: Id
  fecha: FechaHoraISO
  paginaNumero: number | null
}
