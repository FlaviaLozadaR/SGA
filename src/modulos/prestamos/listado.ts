import type { EstadoPrestamo, Id, Prestamo } from '@/modelo'

/**
 * «Mis solicitudes de préstamos»: los documentos que una persona pidió, repartidos en tres pestañas según en qué punto están.
 * Un préstamo ya devuelto o cancelado no sale en ninguna: la persona ya no tiene nada pendiente con él.
 */
export const PESTANAS_DE_PRESTAMO = ['por_enviar', 'en_proceso', 'en_mi_poder'] as const satisfies readonly EstadoPrestamo[]
export type PestanaDePrestamo = (typeof PESTANAS_DE_PRESTAMO)[number]

export const TITULOS_DE_PESTANA: Record<PestanaDePrestamo, string> = {
  por_enviar: 'Por Enviar',
  en_proceso: 'En Proceso',
  en_mi_poder: 'En mi Poder',
}

export const TEXTO_DE_PESTANA: Record<PestanaDePrestamo, string> = {
  por_enviar: 'Grupo de documentos listos para solicitar su préstamo o solicitud:',
  en_proceso: 'Documentos que solicitó y que Archivo está preparando:',
  en_mi_poder: 'Documentos que tiene en su poder:',
}

export const MENSAJE_SIN_DOCUMENTOS = 'No existen documentos en el listado'

/** Los préstamos de esa persona en esa pestaña, en el orden en que se pidieron. */
export function prestamosDeLaPestana(prestamos: readonly Prestamo[], usuarioId: Id, pestana: PestanaDePrestamo): Prestamo[] {
  return prestamos.filter((p) => p.solicitanteId === usuarioId && p.estado === pestana).sort((a, b) => a.id.localeCompare(b.id, 'es', { numeric: true }))
}

export function contarPorPestana(prestamos: readonly Prestamo[], usuarioId: Id): Record<PestanaDePrestamo, number> {
  return Object.fromEntries(PESTANAS_DE_PRESTAMO.map((p) => [p, prestamosDeLaPestana(prestamos, usuarioId, p).length])) as Record<PestanaDePrestamo, number>
}
