import type { CajaYContenedor, EtapaDeCaja, Solicitud } from '@/modelo'

/**
 * «Estado en el flujo» de un documento nuevo: hereda la etapa de su solicitud (los cambios de etapa se hacen a nivel de la solicitud).
 * Si el documento es físico, además se anota la caja donde está en cada etapa; si es digital, solo se ve en cuál va.
 */
export type EtapaDelPanel = 'recoleccion' | EtapaDeCaja

export const TITULOS_DE_ETAPA: Record<EtapaDelPanel, string> = {
  recoleccion: 'Recolección',
  ingreso: 'Ingreso',
  produccion: 'Producción',
  calidad: 'Control de Calidad',
  digitalizacion: 'Digitalización',
  archivo: 'Archivo',
}

/** Un documento es físico cuando su solicitud no es digital. */
export const esFisica = (solicitud: Pick<Solicitud, 'formato'>): boolean => solicitud.formato !== 'digital'

/**
 * En qué etapa está la solicitud. Una física que todavía no se recibió sigue en Recolección; la de calidad sale de los documentos
 * (Calidad no es un estado de la solicitud). Una cancelada no está en ninguna.
 */
export function etapaDeLaSolicitud(solicitud: Pick<Solicitud, 'id' | 'estado' | 'formato'>, enCalidad: ReadonlySet<string>): EtapaDelPanel | null {
  switch (solicitud.estado) {
    case 'enviada':
      return esFisica(solicitud) ? 'recoleccion' : 'ingreso'
    case 'recibida':
    case 'asignada':
      return 'ingreso'
    case 'en_proceso':
      return 'produccion'
    case 'en_calidad':
      return 'calidad'
    case 'en_digitalizacion':
      return enCalidad.has(solicitud.id) ? 'calidad' : 'digitalizacion'
    case 'completada':
      return 'archivo'
    default:
      return null
  }
}

/** Las etapas que se muestran: Recolección solo existe para lo físico. */
export function etapasDelPanel(fisico: boolean): EtapaDelPanel[] {
  const comunes: EtapaDelPanel[] = ['ingreso', 'produccion', 'calidad', 'digitalizacion', 'archivo']
  return fisico ? ['recoleccion', ...comunes] : comunes
}

/** Las etapas por las que ya pasó la solicitud, hasta la actual: en cualquiera puede haber habido algo que la demorara. */
export function etapasRecorridas(fisico: boolean, actual: EtapaDelPanel): EtapaDelPanel[] {
  const todas = etapasDelPanel(fisico)
  return todas.slice(0, todas.indexOf(actual) + 1)
}

/** Las etapas que comparten una misma caja y contenedor: Producción, Control de Calidad y Digitalización. */
export const ETAPAS_CON_CAJA_DE_TRABAJO: readonly EtapaDelPanel[] = ['produccion', 'calidad', 'digitalizacion']

/** ¿La caja de trabajo es obligatoria ahora? Solo en documentos físicos, mientras la solicitud está en una de esas tres etapas. */
export const exigeCajaDeTrabajo = (fisico: boolean, etapaActual: EtapaDelPanel | null): boolean => fisico && etapaActual !== null && ETAPAS_CON_CAJA_DE_TRABAJO.includes(etapaActual)

/** ¿La caja y el contenedor están completos? */
export const cajaCompleta = (valor: CajaYContenedor | undefined): boolean => (valor?.caja ?? '').trim() !== '' && (valor?.contenedor ?? '').trim() !== ''
