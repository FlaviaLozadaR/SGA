import type { Tono } from '@/components/comunes/EstadoBadge'
import type { EstadoCaja, EstadoCola, EstadoDocumento, EstadoLimpieza, EstadoSolicitud } from '@/modelo'

export const TONO_SOLICITUD: Record<EstadoSolicitud, Tono> = {
  enviada: 'atencion',
  recibida: 'atencion',
  asignada: 'info',
  en_proceso: 'info',
  en_calidad: 'atencion',
  en_digitalizacion: 'info',
  completada: 'exito',
  cancelada: 'neutro',
}

export const TONO_CAJA: Record<EstadoCaja, Tono> = {
  abierta: 'info',
  en_digitalizacion: 'info',
  en_calidad: 'atencion',
  aprobada: 'exito',
  cerrada: 'neutro',
}

export const TONO_DOCUMENTO: Record<EstadoDocumento, Tono> = {
  borrador: 'neutro',
  por_digitalizar: 'info',
  en_digitalizacion: 'info',
  en_calidad: 'info',
  observado_datos: 'error',
  observado_imagen: 'error',
  publicado: 'exito',
  anulado: 'neutro',
}

export const TONO_COLA: Record<EstadoCola, Tono> = {
  por_digitalizar: 'info',
  limpiando: 'info',
  limpio: 'exito',
  limpio_con_avisos: 'atencion',
  corregido_a_mano: 'neutro',
  con_error: 'error',
}

export const TONO_LIMPIEZA_PAGINA: Record<EstadoLimpieza, Tono> = {
  pendiente: 'neutro',
  limpia: 'exito',
  dudosa: 'atencion',
  corregida: 'neutro',
  error: 'error',
}
