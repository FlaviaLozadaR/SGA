import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

interface Props {
  etiqueta: string
  /** Ya formateado. */
  valor: string
  ayuda?: string
  /** A dónde lleva al hacer clic, con su filtro aplicado. */
  ruta: string
  /** Cuando la tarjeta es un filtro de la propia pantalla: indica que está aplicado. */
  activa?: boolean
  /** Versión más chica, sin flecha, para filas de muchas tarjetas. */
  compacta?: boolean
}

/** Tarjeta de contador clicable. Toda la tarjeta es un solo enlace. */
export function StatCard({ etiqueta, valor, ayuda, ruta, activa = false, compacta = false }: Props) {
  return (
    <Link
      to={ruta}
      replace={compacta}
      aria-current={activa ? 'true' : undefined}
      className={cn(
        'group flex items-start justify-between gap-2 rounded-lg border bg-card transition-colors hover:border-primary/50 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none',
        compacta ? 'p-3' : 'p-4',
        activa && 'border-primary bg-accent/50 ring-1 ring-primary',
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-muted-foreground">{etiqueta}</span>
        <span className={cn('mt-1 block font-semibold tracking-tight', compacta ? 'text-2xl' : 'text-3xl')}>{valor}</span>
        {ayuda && <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span>}
      </span>
      {!compacta && (
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      )}
    </Link>
  )
}
