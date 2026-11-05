import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

interface Props {
  etiqueta: string
  /** Ya formateado. */
  valor: string
  ayuda?: string
  /** A dónde lleva al hacer clic, con su filtro aplicado. */
  ruta: string
}

/** Tarjeta de contador clicable. Toda la tarjeta es un solo enlace. */
export function StatCard({ etiqueta, valor, ayuda, ruta }: Props) {
  return (
    <Link
      to={ruta}
      className="group flex items-start justify-between gap-2 rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-muted-foreground">{etiqueta}</span>
        <span className="mt-1 block text-3xl font-semibold tracking-tight">{valor}</span>
        {ayuda && <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span>}
      </span>
      <ChevronRight
        className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  )
}
