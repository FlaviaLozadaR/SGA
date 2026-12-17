import type { ReactNode } from 'react'

interface Props {
  titulo: string
  descripcion?: string
  /** Botones de acción, alineados a la derecha. */
  acciones?: ReactNode
}

export function EncabezadoPagina({ titulo, descripcion, acciones }: Props) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {/* Enfocable por código: a dónde va el foco cuando desaparece el control que se usó. */}
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {titulo}
        </h1>
        {descripcion && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {acciones && <div className="flex shrink-0 items-center gap-2">{acciones}</div>}
    </header>
  )
}
