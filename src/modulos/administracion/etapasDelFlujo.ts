import type { EtapaDeCaja, Solicitud } from '@/modelo'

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
      return 'ingreso'
    case 'asignada':
    case 'en_proceso':
      return 'produccion'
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

/** ¿Esta etapa pide la caja? Solo en documentos físicos, y no en Recolección (el papel todavía no llegó a una caja). */
export const pideCaja = (fisico: boolean, etapa: EtapaDelPanel): etapa is EtapaDeCaja => fisico && etapa !== 'recoleccion'

/** La caja de la etapa en la que está la solicitud es obligatoria: ahí está el papel hoy. */
export const cajaEsObligatoria = (fisico: boolean, actual: EtapaDelPanel | null, etapa: EtapaDelPanel): boolean => pideCaja(fisico, etapa) && actual === etapa

/** Lo que se guarda: solo las etapas con una caja escrita, sin espacios sobrantes. */
export function cajasParaGuardar(cajas: Partial<Record<EtapaDeCaja, string>>): Partial<Record<EtapaDeCaja, string>> {
  const resultado: Partial<Record<EtapaDeCaja, string>> = {}
  for (const [etapa, texto] of Object.entries(cajas) as [EtapaDeCaja, string][]) {
    const limpio = texto.trim()
    if (limpio !== '') resultado[etapa] = limpio
  }
  return resultado
}
