import type { Gerencia, Id } from '@/modelo'

/** Ruta legible de una gerencia en el árbol, por ejemplo `PEB/CORP/CAS`. Las siglas van siempre juntas, sin espacios. */
export function rutaGerencia(id: Id, gerencias: readonly Gerencia[]): string {
  const partes: string[] = []
  let actual = gerencias.find((gerencia) => gerencia.id === id)
  while (actual) {
    partes.unshift(actual.codigo)
    const padreId = actual.padreId
    actual = padreId ? gerencias.find((gerencia) => gerencia.id === padreId) : undefined
  }
  return partes.join('/')
}

/** La gerencia más todas sus subáreas, en cualquier nivel. */
export function idsConSubareas(id: Id, gerencias: readonly Gerencia[]): Set<Id> {
  const ids = new Set<Id>([id])
  let creció = true
  while (creció) {
    creció = false
    for (const gerencia of gerencias) {
      if (gerencia.padreId && ids.has(gerencia.padreId) && !ids.has(gerencia.id)) {
        ids.add(gerencia.id)
        creció = true
      }
    }
  }
  return ids
}

/** La gerencia más las que están por encima de ella. */
export function idsConAncestros(id: Id, gerencias: readonly Gerencia[]): Set<Id> {
  const ids = new Set<Id>()
  let actual = gerencias.find((gerencia) => gerencia.id === id)
  while (actual) {
    ids.add(actual.id)
    const padreId = actual.padreId
    actual = padreId ? gerencias.find((gerencia) => gerencia.id === padreId) : undefined
  }
  return ids
}

/** Las gerencias en el orden del árbol: cada una seguida de sus subáreas. */
export function ordenarComoArbol(gerencias: readonly Gerencia[]): Gerencia[] {
  const resultado: Gerencia[] = []
  const agregarHijas = (padreId: Id | null) => {
    for (const gerencia of gerencias.filter((g) => g.padreId === padreId)) {
      resultado.push(gerencia)
      agregarHijas(gerencia.id)
    }
  }
  agregarHijas(null)
  return resultado
}

/** ¿El tipo documental sirve para la gerencia? Vale si lo usa ella, una subárea o un área superior. */
export function tipoAplicaAGerencia(tipoGerenciaIds: readonly Id[], gerenciaId: Id, gerencias: readonly Gerencia[]): boolean {
  const relacionadas = new Set([...idsConSubareas(gerenciaId, gerencias), ...idsConAncestros(gerenciaId, gerencias)])
  return tipoGerenciaIds.some((id) => relacionadas.has(id))
}
