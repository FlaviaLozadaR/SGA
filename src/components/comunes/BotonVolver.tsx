import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

/**
 * «← Volver…», siempre arriba a la izquierda de la pantalla y a la vista, en todas las pantallas a las que se llega
 * desde otra (detalles, revisiones, registro). Es un enlace: se puede abrir en otra pestaña.
 */
export function BotonVolver({ a, children }: { a: string; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2 self-start">
      <Link to={a}>
        <ArrowLeft aria-hidden />
        {children}
      </Link>
    </Button>
  )
}
