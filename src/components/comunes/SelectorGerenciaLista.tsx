import { useMemo } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { rutaGerencia } from '@/lib/gerencias'
import { cn } from '@/lib/utils'
import type { Gerencia, Id } from '@/modelo'

interface Props {
  id?: string
  gerencias: readonly Gerencia[]
  valor: Id | null
  alCambiar: (id: Id) => void
  deshabilitado?: boolean
  textoVacio?: string
  'aria-invalid'?: true
  'aria-describedby'?: string
  'aria-label'?: string
  className?: string
}

/** Todas las gerencias en una lista plana, con su ruta completa (PEB/CORP/CAS), en orden alfabético y bien juntas. */
export function SelectorGerenciaLista({ gerencias, valor, alCambiar, deshabilitado, textoVacio = 'Elige una gerencia', className, ...control }: Props) {
  const opciones = useMemo(() => gerencias.map((g) => ({ id: g.id, ruta: rutaGerencia(g.id, gerencias) })).sort((a, b) => a.ruta.localeCompare(b.ruta)), [gerencias])
  return (
    <Select value={valor ?? ''} onValueChange={alCambiar} disabled={deshabilitado}>
      <SelectTrigger className={cn('w-full font-mono', className)} {...control}>
        <SelectValue placeholder={textoVacio} />
      </SelectTrigger>
      <SelectContent>
        {opciones.map((g) => (
          <SelectItem key={g.id} value={g.id} className="py-0.5 font-mono text-xs leading-5">
            {g.ruta}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
