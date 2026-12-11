/** Partir una lista en páginas. */

export const TAMANO_PAGINA_DE_ENTREGA = 15

export interface PaginaDeEntrega<T> {
  filas: T[]
  total: number
  pagina: number
  totalPaginas: number
}

export function paginarEntrega<T>(items: readonly T[], pagina: number, tamano = TAMANO_PAGINA_DE_ENTREGA): PaginaDeEntrega<T> {
  const totalPaginas = Math.max(1, Math.ceil(items.length / tamano))
  const actual = Math.min(Math.max(1, pagina), totalPaginas)
  return { filas: items.slice((actual - 1) * tamano, actual * tamano), total: items.length, pagina: actual, totalPaginas }
}
