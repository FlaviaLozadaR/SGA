import { useRef } from 'react'
import { CircleIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Opcion {
  valor: string
  etiqueta: string
}

export interface PropsGrupoOpciones {
  opciones: readonly Opcion[]
  valor: string
  alCambiar: (valor: string) => void
  'aria-labelledby'?: string
  'aria-invalid'?: true
  'aria-describedby'?: string
  className?: string
}

/**
 * Dado un grupo de opciones, la opción actual y una tecla de flecha, devuelve la siguiente opción
 * en la dirección indicada (circular). Teclas distintas a las flechas devuelven el valor sin cambios.
 */
export function siguienteValor(opciones: readonly Opcion[], valorActual: string, tecla: string): string {
  const idx = opciones.findIndex((o) => o.valor === valorActual)
  if (idx === -1) return valorActual
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return opciones[(idx + 1) % opciones.length]!.valor
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return opciones[(idx - 1 + opciones.length) % opciones.length]!.valor
  return valorActual
}

/**
 * Grupo de opciones en el que cada opción es alcanzable con TAB, se selecciona con Espacio o Enter
 * y también se puede navegar con las flechas. Reemplaza RadioGroup en los formularios donde el
 * número de opciones es pequeño y fijo.
 */
export function GrupoOpciones({
  opciones,
  valor,
  alCambiar,
  'aria-labelledby': labelledby,
  'aria-invalid': invalid,
  'aria-describedby': describedby,
  className,
}: PropsGrupoOpciones) {
  const botones = useRef<(HTMLButtonElement | null)[]>([])

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledby}
      aria-invalid={invalid}
      aria-describedby={describedby}
      className={className}
    >
      {opciones.map((opcion, i) => {
        const seleccionado = valor === opcion.valor
        return (
          <label key={opcion.valor} className="flex cursor-pointer items-center gap-2 text-sm">
            <button
              type="button"
              role="radio"
              aria-checked={seleccionado}
              tabIndex={0}
              ref={(el) => {
                botones.current[i] = el
              }}
              onClick={() => alCambiar(opcion.valor)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault()
                  alCambiar(opcion.valor)
                } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
                  e.preventDefault()
                  const nuevo = siguienteValor(opciones, valor, e.key)
                  alCambiar(nuevo)
                  botones.current[opciones.findIndex((o) => o.valor === nuevo)]?.focus()
                }
              }}
              className={cn(
                'relative aspect-square size-4 shrink-0 rounded-full border border-input text-primary shadow-xs',
                'outline-none transition-[color,box-shadow]',
                'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
                'disabled:cursor-not-allowed disabled:opacity-50',
              )}
            >
              {seleccionado && (
                <CircleIcon
                  aria-hidden
                  className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 fill-primary"
                />
              )}
            </button>
            {opcion.etiqueta}
          </label>
        )
      })}
    </div>
  )
}
