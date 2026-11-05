import type { Gerencia, Id } from '@/modelo'

/** Ruta legible de una gerencia en el árbol, por ejemplo `PEB / CORP / CAS`. */
export function rutaGerencia(id: Id, gerencias: readonly Gerencia[]): string {
  const partes: string[] = []
  let actual = gerencias.find((gerencia) => gerencia.id === id)
  while (actual) {
    partes.unshift(actual.codigo)
    const padreId = actual.padreId
    actual = padreId ? gerencias.find((gerencia) => gerencia.id === padreId) : undefined
  }
  return partes.join(' / ')
}
