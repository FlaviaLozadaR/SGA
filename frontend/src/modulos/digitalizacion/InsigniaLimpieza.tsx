import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { ETIQUETAS_ESTADO_COLA } from '@/lib/etiquetas'
import { TONO_COLA } from '@/lib/tonos'
import type { EstadoCola } from '@/modelo'

interface Props {
  estado: EstadoCola
  /** Números de las páginas dudosas, para «Limpio con avisos». */
  dudosas?: readonly number[]
  className?: string
}

/** Cómo va la limpieza de un documento: el estado, y qué páginas hay que mirar si quedó con avisos. */
export function InsigniaLimpieza({ estado, dudosas = [], className }: Props) {
  return (
    <span className={className}>
      <EstadoBadge etiqueta={ETIQUETAS_ESTADO_COLA[estado]} tono={TONO_COLA[estado]} />
      {estado === 'limpio_con_avisos' && dudosas.length > 0 && (
        <span className="mt-1 block text-xs text-amber-900">
          {dudosas.length === 1 ? 'Página dudosa' : 'Páginas dudosas'}: {dudosas.join(', ')}
        </span>
      )}
    </span>
  )
}
