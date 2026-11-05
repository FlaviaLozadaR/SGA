import type { FechaISO, Id, ProcesoArchivo } from './comunes'

export const ESTADOS_PRESTAMO = ['por_enviar', 'en_proceso', 'en_mi_poder', 'devuelto', 'cancelado'] as const
export type EstadoPrestamo = (typeof ESTADOS_PRESTAMO)[number]

export interface Prestamo {
  id: Id
  documentoId: Id
  solicitanteId: Id
  estado: EstadoPrestamo
  fechaEnvio: FechaISO | null
  fechaDevolucion: FechaISO | null
  /** Proceso de archivo desde donde se atiende; filtra las solicitudes canceladas. */
  proceso: ProcesoArchivo
}

/** Carpeta virtual. */
export interface Vinculo {
  id: Id
  nombre: string
  descripcion: string
  propietarioId: Id
  documentoIds: Id[]
  fechaActualizacion: FechaISO
}

export interface OrdenRecogida {
  id: Id
  numero: string
  gestorId: Id
  fecha: FechaISO
  documentoIds: Id[]
  /** Quién firmó la entrega; `null` si aún no se firmó. */
  firmaEntrega: string | null
}

export const ESTADOS_ORDEN_TRANSPORTE = ['pendiente', 'transferida', 'anulada', 'verificada'] as const
export type EstadoOrdenTransporte = (typeof ESTADOS_ORDEN_TRANSPORTE)[number]

export interface OrdenTransporte {
  id: Id
  numero: string
  fecha: FechaISO
  origen: ProcesoArchivo
  destino: ProcesoArchivo
  cajaIds: Id[]
  estado: EstadoOrdenTransporte
}
