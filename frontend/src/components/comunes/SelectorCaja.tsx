import { useCallback } from 'react'
import type { Caja } from '@/modelo'
import { SelectorConBuscador, filtrarOpciones } from './SelectorConBuscador'

export type CajaElegible = Pick<Caja, 'id' | 'numero' | 'codigoAnterior' | 'tipo' | 'ubicacion' | 'gerenciaId' | 'descripcion'>

const TIPO_CAJA: Record<Caja['tipo'], string> = { temporal: 'Temporal', definitiva: 'Definitiva' }

interface Props {
  id?: string
  cajas: readonly CajaElegible[]
  /** Nombre de la gerencia, para poder buscar por ella. Conviene que sea estable entre renders. */
  nombreGerencia: (gerenciaId: string) => string
  /** Id interno de la caja elegida: el número de 9 dígitos se recicla y puede repetirse. */
  valor: string
  alCambiar: (valor: string, caja: CajaElegible) => void
  placeholder?: string
  /** Una primera opción para quitar la elección, por ejemplo «Todas las cajas». */
  quitar?: { texto: string; alQuitar: () => void }
  className?: string
}

/** Lo que se puede escribir para encontrar una caja: número, código anterior, ubicación, descripción, gerencia o tipo. */
export function textoBusquedaCaja(caja: CajaElegible, nombreGerencia: (gerenciaId: string) => string): string {
  return [caja.numero, caja.codigoAnterior, caja.ubicacion, caja.descripcion, nombreGerencia(caja.gerenciaId), TIPO_CAJA[caja.tipo]]
    .filter(Boolean)
    .join(' ')
}

export function filtrarCajas(
  cajas: readonly CajaElegible[],
  consulta: string,
  nombreGerencia: (gerenciaId: string) => string,
): CajaElegible[] {
  return filtrarOpciones(cajas, consulta, (c) => textoBusquedaCaja(c, nombreGerencia), (c) => c.numero)
}

/** Elegir una caja de una lista larga escribiendo parte de su número, ubicación, descripción o gerencia. */
export function SelectorCaja({ id, cajas, nombreGerencia, valor, alCambiar, placeholder, quitar, className }: Props) {
  const textoBusqueda = useCallback((c: CajaElegible) => textoBusquedaCaja(c, nombreGerencia), [nombreGerencia])
  return (
    <SelectorConBuscador
      id={id}
      className={className}
      quitar={quitar}
      opciones={cajas}
      valor={valor}
      alCambiar={alCambiar}
      valorDe={(c) => c.id}
      textoBusqueda={textoBusqueda}
      codigoExacto={(c) => c.numero}
      etiqueta={(c) => `${c.numero} — ${c.ubicacion}`}
      renderOpcion={(c) => (
        <>
          <span className="block truncate">
            <span className="font-medium tabular-nums">{c.numero}</span>
            <span className="text-muted-foreground"> — {c.ubicacion}</span>
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {nombreGerencia(c.gerenciaId)} · {TIPO_CAJA[c.tipo]}
            {c.descripcion && ` · ${c.descripcion}`}
          </span>
        </>
      )}
      placeholder={placeholder ?? 'Buscar caja…'}
      placeholderBusqueda="Número, ubicación o gerencia…"
      etiquetaBusqueda="Buscar caja por número, ubicación o gerencia"
      etiquetaDialogo="Elegir caja"
      textoVacio="No hay cajas con ese número, ubicación o gerencia."
      pistaAcotar="Escribe más del número, la ubicación o la gerencia para acotar."
    />
  )
}
