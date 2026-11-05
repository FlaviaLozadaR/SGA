import { formatearFechaHora } from '@/lib/fechas'

export interface EntradaTimeline {
  id: string
  titulo: string
  referencia?: string | null
  autor: string
  fecha: string
  /** Cambio de valor, ya en lenguaje claro: "Recibida → Asignada". */
  cambio?: string | null
  detalle?: string | null
}

/** Línea de tiempo, de lo más reciente a lo más antiguo. */
export function Timeline({ entradas }: { entradas: readonly EntradaTimeline[] }) {
  return (
    <ol className="space-y-4">
      {entradas.map((entrada, indice) => (
        <li key={entrada.id} className="relative pl-5">
          {indice < entradas.length - 1 && (
            <span className="absolute top-3 -bottom-4 left-[3.5px] w-px bg-border" aria-hidden />
          )}
          <span className="absolute top-1.5 left-0 size-2 rounded-full bg-primary" aria-hidden />
          <p className="text-sm">
            <span className="font-medium">{entrada.titulo}</span>
            {entrada.referencia && <span className="text-muted-foreground"> · {entrada.referencia}</span>}
          </p>
          {entrada.cambio && <p className="text-sm text-muted-foreground">{entrada.cambio}</p>}
          {entrada.detalle && <p className="text-sm text-muted-foreground">{entrada.detalle}</p>}
          <p className="text-xs text-muted-foreground">
            {entrada.autor} · <time dateTime={entrada.fecha}>{formatearFechaHora(entrada.fecha)}</time>
          </p>
        </li>
      ))}
    </ol>
  )
}
