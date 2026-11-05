import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface Props {
  ruta: string
  /** Nombre para lectores de pantalla, si el texto visible no basta. */
  etiqueta?: string
  children: ReactNode
}

/** Enlace principal de una fila de tabla. */
export function EnlaceTabla({ ruta, etiqueta, children }: Props) {
  return (
    <Link
      to={ruta}
      aria-label={etiqueta}
      className="font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {children}
    </Link>
  )
}
