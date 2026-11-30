import type { Id } from './comunes'

/** Las actividades que se miden: las etapas de la solicitud hasta que se cierra en Digitalización. */
export const ACTIVIDADES_MEDIDAS = ['ingreso', 'produccion', 'calidad', 'digitalizacion'] as const
export type ActividadMedida = (typeof ACTIVIDADES_MEDIDAS)[number]

export const TITULOS_DE_ACTIVIDAD: Record<ActividadMedida, string> = {
  ingreso: 'Ingreso',
  produccion: 'Producción',
  calidad: 'Control de Calidad',
  digitalizacion: 'Digitalización',
}

/** Cuántos minutos se espera que tome una actividad por cada documento de un tipo. `tipoDocumentalId` vacío: todos los tipos. */
export interface TiempoEstandar {
  actividad: ActividadMedida
  tipoDocumentalId: Id | ''
  minutos: number
}

/** Valores de ejemplo, editables en Configuración: quien administra pone los reales. */
export const TIEMPOS_ESTANDAR_DE_EJEMPLO: readonly TiempoEstandar[] = [
  { actividad: 'ingreso', tipoDocumentalId: '', minutos: 5 },
  { actividad: 'produccion', tipoDocumentalId: '', minutos: 15 },
  { actividad: 'calidad', tipoDocumentalId: '', minutos: 8 },
  { actividad: 'digitalizacion', tipoDocumentalId: '', minutos: 10 },
]

/** Los minutos por documento de una actividad: los de su tipo o, si no tiene, los generales. */
export function minutosPorDocumento(estandares: readonly TiempoEstandar[], actividad: ActividadMedida, tipoDocumentalId: Id): number {
  const de = (tipo: string) => estandares.find((e) => e.actividad === actividad && e.tipoDocumentalId === tipo)
  return (de(tipoDocumentalId) ?? de(''))?.minutos ?? 0
}

/** «12 min», «1 h 40 min», «2 d 18 h». */
export function formatearDuracionDeMinutos(minutos: number): string {
  const total = Math.round(minutos)
  if (total < 60) return `${total} min`
  if (total < 24 * 60) return total % 60 === 0 ? `${total / 60} h` : `${Math.floor(total / 60)} h ${total % 60} min`
  const dias = Math.floor(total / (24 * 60))
  const horas = Math.round((total - dias * 24 * 60) / 60)
  return horas === 0 ? `${dias} d` : `${dias} d ${horas} h`
}
