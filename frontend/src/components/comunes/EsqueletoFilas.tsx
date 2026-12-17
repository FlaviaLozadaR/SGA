import { Skeleton } from '@/components/ui/skeleton'

/** Lo que se ve mientras carga una tabla. */
export function EsqueletoFilas({ filas = 6 }: { filas?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: filas }, (_, indice) => (
        <Skeleton key={indice} className="h-10 w-full" />
      ))}
    </div>
  )
}
