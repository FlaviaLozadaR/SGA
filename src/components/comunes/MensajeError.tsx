import { AlertCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { ErrorServicio } from '@/servicios/errores'

interface Props {
  error: unknown
  children?: ReactNode
}

/** Muestra los errores en lenguaje claro, nunca el detalle técnico. */
export function MensajeError({ error, children }: Props) {
  const conocido = error instanceof ErrorServicio ? error : null
  return (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-card p-5">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="font-medium">{conocido?.message ?? 'Algo salió mal al cargar esta información.'}</p>
          <p className="text-sm text-muted-foreground">
            {conocido
              ? `Si el problema sigue, avisa a soporte con este número: ${conocido.numeroSeguimiento}.`
              : 'Vuelve a intentarlo en unos minutos. Si el problema sigue, avisa a soporte.'}
          </p>
          {children && <div className="pt-3">{children}</div>}
        </div>
      </div>
    </div>
  )
}
