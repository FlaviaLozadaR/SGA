import { AlertCircle } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { crearNumeroSeguimiento, ErrorServicio } from '@/servicios/errores'

interface Props {
  error: unknown
  children?: ReactNode
}

/** Muestra los errores en lenguaje claro, nunca el detalle técnico. */
export function MensajeError({ error, children }: Props) {
  const conocido = error instanceof ErrorServicio ? error : null
  const [numeroPropio] = useState(crearNumeroSeguimiento)
  // Lo que no se reconoce no se muestra con detalle técnico, pero queda en la consola para quien investiga.
  useEffect(() => {
    if (error && !conocido) console.error(`[${numeroPropio}] Error inesperado:`, error)
  }, [error, conocido, numeroPropio])
  // Lo que la persona puede arreglar sola no lleva número de soporte; lo desconocido, sí.
  const ofreceSoporte = conocido ? conocido.requiereSoporte : true
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-5">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="font-medium">{conocido?.message ?? 'Algo salió mal al cargar esta información.'}</p>
          {ofreceSoporte && (
            <p className="text-sm text-muted-foreground">
              Si el problema sigue, avisa a soporte con este número: {conocido?.numeroSeguimiento ?? numeroPropio}.
            </p>
          )}
          {children && <div className="pt-3">{children}</div>}
        </div>
      </div>
    </div>
  )
}
