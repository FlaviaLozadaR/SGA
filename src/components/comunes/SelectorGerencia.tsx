import { Check, ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { rutaGerencia } from '@/lib/gerencias'
import { cn } from '@/lib/utils'
import type { Gerencia, Id } from '@/modelo'

interface Props {
  id?: string
  gerencias: readonly Gerencia[]
  valor: Id | null
  alCambiar: (id: Id | null) => void
  /** Texto cuando no hay nada elegido. Con `permiteVaciar` y sin texto, dice «Todas las Gerencias (PEB)». */
  textoVacio?: string
  /** Agrega la primera opción, «Todas las Gerencias», para quitar la elección. */
  permiteVaciar?: boolean
  deshabilitado?: boolean
  /** Una gerencia que no se puede elegir: devuelve el motivo que se muestra junto a ella, o `null` si sí se puede. */
  noElegible?: (id: Id) => string | null
  'aria-invalid'?: true
  'aria-describedby'?: string
  'aria-label'?: string
  className?: string
}

/** La ruta con lo de arriba en gris y la gerencia propia en negrita: PEB/CORP/ **CAS**. */
function Ruta({ ruta }: { ruta: string }) {
  const corte = ruta.lastIndexOf('/')
  if (corte < 0) return <span className="font-mono font-semibold">{ruta}</span>
  return (
    <>
      <span className="font-mono text-muted-foreground">{ruta.slice(0, corte + 1)}</span>
      <span className="font-mono font-semibold">{ruta.slice(corte + 1)}</span>
    </>
  )
}

/**
 * Selector de gerencia: todas, en una lista plana con su ruta completa (PEB/CORP/CAS), en orden alfabético, con las filas muy
 * juntas, un buscador arriba y una altura corta con desplazamiento. Es el mismo en toda la aplicación.
 */
export function SelectorGerencia({ gerencias, valor, alCambiar, textoVacio, permiteVaciar = false, deshabilitado, noElegible, className, ...control }: Props) {
  const [abierto, setAbierto] = useState(false)
  const opciones = useMemo(() => gerencias.map((g) => ({ id: g.id, ruta: rutaGerencia(g.id, gerencias).replaceAll(' / ', '/'), nombre: g.nombre })).sort((a, b) => a.ruta.localeCompare(b.ruta)), [gerencias])
  const raiz = gerencias.find((g) => !g.padreId)?.codigo
  const textoTodas = textoVacio && textoVacio !== 'Elige una gerencia' && !/^todas/i.test(textoVacio) ? textoVacio : `Todas las Gerencias${raiz ? ` (${raiz})` : ''}`
  const vacio = permiteVaciar ? textoTodas : (textoVacio ?? 'Elige una gerencia')
  const elegida = opciones.find((o) => o.id === valor)
  const elegir = (id: Id | null) => {
    alCambiar(id)
    setAbierto(false)
  }
  const fila = 'h-7 cursor-pointer gap-2 rounded-md px-2.5 py-0 font-mono text-xs data-[selected=true]:bg-primary/10 data-[selected=true]:text-foreground'

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={abierto}
          disabled={deshabilitado}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 font-mono text-sm shadow-xs transition-colors outline-none',
            'hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive',
            abierto && 'border-primary ring-[3px] ring-primary/15',
            className,
          )}
          {...control}
        >
          <span className={cn('truncate', !elegida && 'font-sans text-muted-foreground')}>{elegida ? <Ruta ruta={elegida.ruta} /> : vacio}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', abierto && 'rotate-180')} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} className="w-[max(var(--radix-popover-trigger-width),17rem)] overflow-hidden rounded-lg p-0 shadow-lg">
        <Command>
          <CommandInput placeholder="Buscar gerencia…" aria-label="Buscar gerencia" className="h-9 text-sm" />
          <CommandList className="max-h-64 p-1.5">
            <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">No hay gerencias con ese nombre.</CommandEmpty>
            <CommandGroup className="p-0">
              {permiteVaciar && (
                <CommandItem value={textoTodas} onSelect={() => elegir(null)} className={cn(fila, 'mb-1 border-b border-dashed rounded-b-none pb-0.5 font-sans font-medium')}>
                  <span className="flex-1 truncate">{textoTodas}</span>
                  {!valor && <Check className="size-3.5 text-primary" aria-label="Elegida" />}
                </CommandItem>
              )}
              {opciones.map((g) => (
                <CommandItem key={g.id} value={`${g.ruta} ${g.nombre}`} disabled={Boolean(noElegible?.(g.id))} onSelect={() => elegir(g.id)} className={fila}>
                  <span className="flex-1 truncate">
                    <Ruta ruta={g.ruta} />
                    {noElegible?.(g.id) && <span className="font-sans text-muted-foreground"> ({noElegible(g.id)})</span>}
                  </span>
                  {valor === g.id && <Check className="size-3.5 text-primary" aria-label="Elegida" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
