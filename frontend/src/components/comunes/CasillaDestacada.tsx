import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

interface Props {
  id?: string
  marcada: boolean
  alCambiar: (marcada: boolean) => void
  conError?: boolean
  'data-clave'?: string
}

/** Una casilla grande dentro de un recuadro: se ve a simple vista si está marcada o no. */
export function CasillaDestacada({ id, marcada, alCambiar, conError, 'data-clave': clave }: Props) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex h-11 w-full cursor-pointer items-center gap-3 rounded-md border-2 px-3 text-sm font-medium transition-colors',
        marcada ? 'border-primary bg-primary/10 text-foreground' : 'border-input bg-background text-muted-foreground hover:border-primary/50',
        conError && !marcada && 'border-destructive',
      )}
    >
      <Checkbox
        id={id}
        data-clave={clave}
        checked={marcada}
        aria-invalid={conError && !marcada ? true : undefined}
        onCheckedChange={(valor) => alCambiar(valor === true)}
        className="size-6 rounded-md border-2 border-primary/70 [&_svg]:size-5"
      />
      {marcada ? 'Marcado' : 'Sin marcar'}
    </label>
  )
}
