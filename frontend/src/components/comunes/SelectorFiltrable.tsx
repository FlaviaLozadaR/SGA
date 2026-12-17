import { Check, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface Props {
  /** Los nombres que se pueden elegir, en el orden en que se muestran. */
  opciones: readonly string[]
  /** El elegido, o vacío para «todos». */
  valor: string
  alCambiar: (valor: string) => void
  /** La primera opción, la que quita el filtro: «Todos los Tipos». */
  textoTodos: string
  placeholderBusqueda: string
  textoSinResultados: string
  'aria-label': string
  className?: string
  /** Opciones que se marcan con un punto de color, y qué significa ese punto. */
  destacadas?: readonly string[]
  textoDestacadas?: string
  /** Cuando siempre hay que elegir una: no se ofrece quitar la elección. */
  sinTodos?: boolean
}

/** Un filtro de lista con buscador arriba, con el mismo aspecto que el de gerencias. */
export function SelectorFiltrable({ opciones, valor, alCambiar, textoTodos, placeholderBusqueda, textoSinResultados, className, destacadas = [], textoDestacadas, sinTodos = false, ...control }: Props) {
  const [abierto, setAbierto] = useState(false)
  const elegir = (nuevo: string) => {
    alCambiar(nuevo)
    setAbierto(false)
  }
  const fila = 'h-8 cursor-pointer gap-2 rounded-md px-2.5 py-0 text-sm data-[selected=true]:bg-primary/10 data-[selected=true]:text-foreground'

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={abierto}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs transition-colors outline-none',
            'hover:border-primary/40 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
            abierto && 'border-primary ring-[3px] ring-primary/15',
            className,
          )}
          {...control}
        >
          <span className="truncate">{valor || textoTodos}</span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', abierto && 'rotate-180')} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={4} className="w-[max(var(--radix-popover-trigger-width),18rem)] overflow-hidden rounded-lg p-0 shadow-lg">
        <Command>
          <CommandInput placeholder={placeholderBusqueda} aria-label={placeholderBusqueda} className="h-10 text-sm" />
          <CommandList className="max-h-80 p-1.5">
            <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">{textoSinResultados}</CommandEmpty>
            <CommandGroup className="p-0">
              {!sinTodos && (
                <CommandItem value={textoTodos} onSelect={() => elegir('')} className={cn(fila, 'font-medium')}>
                  <span className="flex-1 truncate">{textoTodos}</span>
                  {!valor && <Check className="size-4 text-primary" aria-label="Elegida" />}
                </CommandItem>
              )}
              {opciones.map((opcion) => (
                <CommandItem key={opcion} value={opcion} onSelect={() => elegir(opcion)} className={fila}>
                  {destacadas.includes(opcion) && <span className="size-2 shrink-0 rounded-full bg-amarillo ring-1 ring-amber-600/40" aria-label={textoDestacadas} />}
                  <span className={cn('flex-1 truncate', destacadas.includes(opcion) && 'font-semibold text-azul-oscuro')}>{opcion}</span>
                  {valor === opcion && <Check className="size-4 text-primary" aria-label="Elegida" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {destacadas.length > 0 && textoDestacadas && (
            <p className="flex items-center gap-2 border-t bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-amarillo ring-1 ring-amber-600/40" aria-hidden />
              {textoDestacadas}
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
