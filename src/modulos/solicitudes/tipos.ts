import type { AccionSolicitud, Solicitud } from '@/modelo'

export type AccionConDialogo = Extract<AccionSolicitud, 'recibir' | 'asignar' | 'cambiar_ubicacion' | 'cancelar'>

export interface PeticionAccion {
  accion: AccionConDialogo
  solicitudes: Solicitud[]
  /** El control desde el que se abrió: recibe el foco si se vuelve sin cambiar nada. */
  origen?: HTMLElement | null
}
