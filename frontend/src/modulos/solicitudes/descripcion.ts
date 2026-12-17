import type { Solicitud, TipoDocumental } from '@/modelo'

/**
 * El nombre con el que se reconoce una solicitud junto a su código. Es la «Descripción breve» que escribió quien creó la entrega;
 * si no escribió nada, el sistema la nombra por su tipo documental (el primero, y cuántos más trae).
 */
export function descripcionDeLaSolicitud(solicitud: Pick<Solicitud, 'observaciones' | 'tipoDocumentalIds'>, tipos: readonly Pick<TipoDocumental, 'id' | 'nombre'>[]): string {
  const escrita = solicitud.observaciones?.trim()
  if (escrita) return escrita
  const nombres = solicitud.tipoDocumentalIds.map((id) => tipos.find((t) => t.id === id)?.nombre).filter((n): n is string => Boolean(n))
  if (nombres.length === 0) return 'Sin descripción'
  return nombres.length === 1 ? nombres[0]! : `${nombres[0]} y ${nombres.length - 1} más`
}
