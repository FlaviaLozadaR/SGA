import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { paginarEntrega } from '@/modulos/documentos/entrega'

/** Cuántos elementos muestra como mucho cada página de una lista. */
export const POR_PAGINA = 15

/** Parte una lista en páginas. Cuando cambia `filtro` (lo que se busca o se elige) se vuelve a la primera. */
export function usePaginas<T>(items: readonly T[], filtro: string) {
  const [pedida, setPedida] = useState(1)
  useEffect(() => setPedida(1), [filtro])
  const { filas, pagina, totalPaginas, total } = paginarEntrega(items, pedida, POR_PAGINA)
  return { filas, pagina, totalPaginas, total, irA: setPedida }
}

interface Props {
  pagina: number
  totalPaginas: number
  total: number
  irA: (pagina: number) => void
  className?: string
  /** Se muestra aunque todo entre en una página. */
  siempre?: boolean
}

/** «16–30 de 54» con anterior y siguiente. Si todo entra en una página no se muestra. */
export function Paginacion({ pagina, totalPaginas, total, irA, className = 'border-t px-4 py-2.5', siempre = false }: Props) {
  if (total === 0 || (totalPaginas <= 1 && !siempre)) return null
  return (
    <nav className={`flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground ${className}`} aria-label="Páginas">
      <span className="tabular-nums">
        {(pagina - 1) * POR_PAGINA + 1}–{Math.min(pagina * POR_PAGINA, total)} de {total}
      </span>
      <span className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={pagina <= 1} onClick={() => irA(pagina - 1)}>
          <ChevronLeft aria-hidden />
          Anterior
        </Button>
        <span className="tabular-nums">
          {pagina} / {totalPaginas}
        </span>
        <Button type="button" variant="outline" size="sm" disabled={pagina >= totalPaginas} onClick={() => irA(pagina + 1)}>
          Siguiente
          <ChevronRight aria-hidden />
        </Button>
      </span>
    </nav>
  )
}
