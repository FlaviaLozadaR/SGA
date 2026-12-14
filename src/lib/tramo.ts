/** Del elemento número `desde` al número `hasta`, contando desde 1 y con los dos incluidos. `null` si el rango no existe. */
export function tramo<T>(lista: readonly T[], desde: number, hasta: number): T[] | null {
  if (!Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 1 || hasta > lista.length || desde > hasta) return null
  return lista.slice(desde - 1, hasta)
}
