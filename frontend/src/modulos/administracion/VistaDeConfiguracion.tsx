import type { ReactNode } from 'react'

/** El encabezado común de las opciones de «Configuración»: el título, una línea que explica y el contenido. */
export function VistaDeConfiguracion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {titulo}
        </h1>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}
