import type { EntradaTimeline } from '@/components/comunes/Timeline'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import type { EstadoDocumento, EventoHistorial, Id } from '@/modelo'

export const ACCION_MOVIDO_DE_CAJA = 'Movido de caja'

const esEstado = (valor: string): valor is EstadoDocumento => valor in ETIQUETAS_ESTADO_DOCUMENTO

/** Un estado se muestra con su nombre en español; lo demás (caja y contenedor, resúmenes de campos) ya viene legible. */
const legible = (valor: string) => (esEstado(valor) ? ETIQUETAS_ESTADO_DOCUMENTO[valor] : valor)

/** El cambio de valor de un evento, en lenguaje claro; `null` si el evento no trae valores. */
export function describirCambioDeDocumento(evento: Pick<EventoHistorial, 'accion' | 'valorAnterior' | 'valorNuevo'>): string | null {
  const { accion, valorAnterior, valorNuevo } = evento
  if (accion === ACCION_MOVIDO_DE_CAJA) {
    // Caja y contenedor de dónde sale y a dónde va.
    return `De ${valorAnterior ?? 'sin dato'} → a ${valorNuevo ?? 'sin dato'}`
  }
  if (valorAnterior === null && valorNuevo === null) return null
  if (valorAnterior === null) return legible(valorNuevo as string)
  if (valorNuevo === null) return legible(valorAnterior)
  return `${legible(valorAnterior)} → ${legible(valorNuevo)}`
}

/**
 * Las entradas del historial de un documento para la línea de tiempo: solo sus eventos, de lo más reciente
 * a lo más antiguo (por fecha y, si coinciden, por orden de registro).
 */
export function entradasDeHistorialDeDocumento(
  eventos: readonly EventoHistorial[],
  documentoId: Id,
  nombreUsuario: (usuarioId: Id) => string,
): EntradaTimeline[] {
  return eventos
    .filter((e) => e.entidad === 'documento' && e.entidadId === documentoId)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
    .map((e) => ({
      id: e.id,
      titulo: e.accion,
      autor: nombreUsuario(e.usuarioId),
      fecha: e.fecha,
      cambio: describirCambioDeDocumento(e),
      detalle: e.detalle ?? null,
    }))
}
