import { useMatches } from 'react-router-dom'
import type { Pantalla } from './pantallas'

/** La pantalla del catálogo que corresponde a la dirección actual (cada ruta lleva su pantalla en `handle`). */
export function usePantallaActual(): Pantalla | undefined {
  const matches = useMatches()
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i]?.handle as { pantalla?: Pantalla } | undefined
    if (handle?.pantalla) return handle.pantalla
  }
  return undefined
}
