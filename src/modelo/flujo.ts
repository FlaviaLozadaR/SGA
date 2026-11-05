import type { FechaHoraISO, FechaISO, Id, NivelSeguridad, ProcesoArchivo } from './comunes'

// ---------- Solicitud (paso 1) ----------

export const ESTADOS_SOLICITUD = ['recibida', 'asignada', 'en_proceso', 'completada', 'anulada'] as const
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number]

/** Agrupa los documentos que llegan juntos, con un código genérico. */
export interface Solicitud {
  id: Id
  codigoGenerico: string
  fechaRecepcion: FechaISO
  gerenciaId: Id
  solicitante: string
  /** Usuario del sistema que la pidió; `null` si quien la pidió no tiene usuario. */
  solicitanteId: Id | null
  responsableId: Id | null
  estado: EstadoSolicitud
  /** Vagón donde esperan los documentos. */
  ubicacionTemporal: string | null
  /** Documentos que llegaron; pueden ser más que los ya registrados. */
  cantidadDocumentos: number
}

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
  borrador: ['por_digitalizar', 'anulado'],
  por_digitalizar: ['en_digitalizacion', 'anulado'],
  en_digitalizacion: ['en_calidad', 'anulado'],
  en_calidad: ['observado_datos', 'observado_imagen', 'publicado'],
  observado_datos: ['en_calidad', 'anulado'],
  observado_imagen: ['en_digitalizacion', 'anulado'],
  publicado: [],
  anulado: [],
}

export function puedeCambiarEstado(desde: EstadoDocumento, hacia: EstadoDocumento): boolean {
  return TRANSICIONES_DOCUMENTO[desde].includes(hacia)
}

export const CLASES_DOCUMENTO = ['fiscalizacion', 'contrato'] as const
export type ClaseDocumento = (typeof CLASES_DOCUMENTO)[number]

export interface Documento {
  id: Id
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
  /** Referencia dentro de la caja, de formato libre: su definición está por confirmar. */
  contenedor: string | null
  loteId: Id | null
  gestorId: Id
  fechaRegistro: FechaISO
  /** Documento padre, si este es un adjunto. */
  documentoPadreId: Id | null
  /** Valores de los campos propios del tipo documental, por id de campo. */
  valoresCampos: Record<Id, string>
}

// ---------- Caja ----------

export const ESTADOS_CAJA = ['abierta', 'en_digitalizacion', 'en_calidad', 'aprobada', 'cerrada'] as const
export type EstadoCaja = (typeof ESTADOS_CAJA)[number]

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
  proceso: ProcesoArchivo
  precinto1: string | null
  precinto2: string | null
  descripcion: string
  fechaRecepcion: FechaISO
}

// ---------- Digitalización (paso 3) ----------

export const ESTADOS_LIMPIEZA = ['pendiente', 'limpia', 'dudosa', 'corregida'] as const
export type EstadoLimpieza = (typeof ESTADOS_LIMPIEZA)[number]

export interface Pagina {
  id: Id
  documentoId: Id
  numero: number
  archivo: string
  estadoLimpieza: EstadoLimpieza
  /** Por qué el sistema la marcó como dudosa. */
  motivoDuda: string | null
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
