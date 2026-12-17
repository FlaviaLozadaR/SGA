import type {
  EstadoCaja,
  EstadoCola,
  EstadoDocumento,
  EstadoLimpieza,
  EstadoLote,
  EstadoOrdenTransporte,
  EstadoSolicitud,
  PrioridadSolicitud,
  FormatoSolicitud,
  NivelSeguridad,
} from '@/modelo'

export const ETIQUETAS_ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = {
  enviada: 'Enviada',
  recibida: 'Recibida',
  asignada: 'Asignada',
  en_proceso: 'En proceso',
  en_calidad: 'En control de calidad',
  en_digitalizacion: 'En digitalización',
  completada: 'Completada',
  cancelada: 'Cancelada',
}

export const ETIQUETAS_FORMATO_SOLICITUD: Record<FormatoSolicitud, string> = {
  fisico: 'Físico',
  digital: 'Digital',
}

export const ETIQUETAS_ESTADO_DOCUMENTO: Record<EstadoDocumento, string> = {
  borrador: 'Borrador',
  por_digitalizar: 'Por digitalizar',
  en_digitalizacion: 'En digitalización',
  en_calidad: 'En calidad',
  observado_datos: 'Observado: datos',
  observado_imagen: 'Observado: imagen',
  publicado: 'Publicado',
  anulado: 'Anulado',
}

export const ETIQUETAS_ESTADO_CAJA: Record<EstadoCaja, string> = {
  abierta: 'Abierta',
  en_digitalizacion: 'En digitalización',
  en_calidad: 'En calidad',
  aprobada: 'Aprobada',
  cerrada: 'Cerrada',
}

export const ETIQUETAS_ESTADO_LOTE: Record<EstadoLote, string> = {
  en_digitalizacion: 'En digitalización',
  en_calidad: 'En calidad',
  aprobado: 'Aprobado',
}

export const ETIQUETAS_ESTADO_LIMPIEZA: Record<EstadoLimpieza, string> = {
  pendiente: 'Pendiente',
  limpia: 'Limpia',
  dudosa: 'Dudosa',
  corregida: 'Corregida a mano',
  error: 'Con error',
}

/** Cómo va el escaneo de un documento: lo que dice la cola de digitalización. */
export const ETIQUETAS_ESTADO_COLA: Record<EstadoCola, string> = {
  por_digitalizar: 'Por digitalizar',
  limpiando: 'Limpiando',
  limpio: 'Limpio',
  limpio_con_avisos: 'Limpio con avisos',
  corregido_a_mano: 'Corregido a mano',
  con_error: 'Con error',
}

export const ETIQUETAS_ESTADO_ORDEN: Record<EstadoOrdenTransporte, string> = {
  pendiente: 'Pendiente',
  transferida: 'Transferida',
  anulada: 'Anulada',
  verificada: 'Verificada',
}

export const ETIQUETAS_PRIORIDAD: Record<PrioridadSolicitud, string> = {
  estandar: 'Estándar (24h)',
  prioritaria: 'Prioritaria (Mismo día)',
}

export const ETIQUETAS_SEGURIDAD: Record<NivelSeguridad, string> = {
  publica: 'Pública',
  corporativa: 'Corporativa',
  reservada: 'Reservada',
  confidencial: 'Confidencial',
  secreta: 'Secreta',
}

/** El color del origen en todas las pantallas: digital en azul, físico en plomo. */
export const COLOR_ORIGEN: Record<'fisico' | 'digital', string> = { digital: 'text-sky-700', fisico: 'text-muted-foreground' }
