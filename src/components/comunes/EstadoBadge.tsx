import { cn } from '@/lib/utils'

export type Tono = 'neutro' | 'info' | 'atencion' | 'exito' | 'error'

const CLASES: Record<Tono, string> = {
  neutro: 'bg-muted text-foreground',
  info: 'bg-sky-100 text-sky-900',
  atencion: 'bg-amber-100 text-amber-900',
  exito: 'bg-accent text-accent-foreground',
  error: 'bg-red-100 text-red-900',
}

/** El significado siempre va en el texto; el color solo lo refuerza. */
export function EstadoBadge({ etiqueta, tono }: { etiqueta: string; tono: Tono }) {
  return (
    <span className={cn('inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', CLASES[tono])}>
      {etiqueta}
    </span>
  )
}
