import type { FechaISO, Id, ProcesoArchivo } from './comunes'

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
