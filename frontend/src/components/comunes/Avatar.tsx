import { cn } from '@/lib/utils'

/** Las iniciales de una persona: la primera letra de sus dos primeras palabras. */
export function iniciales(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean)
  return palabras
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('')
}

/** Un círculo con las iniciales, para reconocer a una persona de un vistazo. */
export function Avatar({ nombre, className }: { nombre: string; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary', className)}>
      {iniciales(nombre) || '?'}
    </span>
  )
}
