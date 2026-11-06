import type { Tono } from '@/components/comunes/EstadoBadge'
import type { EstadoCaja, EstadoDocumento, EstadoSolicitud } from '@/modelo'

export const TONO_SOLICITUD: Record<EstadoSolicitud, Tono> = {
  enviada: 'atencion',
  recibida: 'atencion',
  asignada: 'info',
  en_proceso: 'info',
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
