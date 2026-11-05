import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ordenarComoArbol, rutaGerencia } from '@/lib/gerencias'
import { cn } from '@/lib/utils'
import type { Gerencia, Id } from '@/modelo'

interface Props {
  id?: string
  gerencias: readonly Gerencia[]
  valor: Id | null
  alCambiar: (id: Id | null) => void
  /** Texto cuando no hay nada elegido. */
  textoVacio?: string
  /** Agrega una opción para quitar la elección. */
  permiteVaciar?: boolean
  'aria-invalid'?: true
  'aria-describedby'?: string
  'aria-label'?: string
  className?: string
}

/** Selector del árbol de gerencias, con buscador. */
export function SelectorGerencia({
  gerencias,
  valor,
  alCambiar,
  textoVacio = 'Elige una gerencia',
  permiteVaciar = false,
  className,
  ...control
}: Props) {
  const [abierto, setAbierto] = useState(false)
  const arbol = useMemo(() => ordenarComoArbol(gerencias), [gerencias])
  const elegir = (id: Id | null) => {
    alCambiar(id)
    setAbierto(false)
  }

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={abierto}
          className={cn('w-full justify-between bg-transparent font-normal', className)}
          {...control}
        >
          <span className={cn('truncate', !valor && 'text-muted-foreground')}>
            {valor ? rutaGerencia(valor, gerencias) : textoVacio}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput placeholder="Buscar gerencia…" aria-label="Buscar gerencia" />
          <CommandList>
            <CommandEmpty>No hay gerencias con ese nombre.</CommandEmpty>
            <CommandGroup>
              {permiteVaciar && (
                <CommandItem value="todas las gerencias" onSelect={() => elegir(null)}>
                  <span className="flex-1">{textoVacio}</span>
                  {!valor && <Check className="size-4 text-primary" aria-label="Elegida" />}
                </CommandItem>
              )}
              {arbol.map((gerencia) => (
                <CommandItem
                  key={gerencia.id}
                  value={`${gerencia.codigo} ${gerencia.nombre} ${rutaGerencia(gerencia.id, gerencias)}`}
                  onSelect={() => elegir(gerencia.id)}
                  style={{ paddingLeft: `${gerencia.nivel * 0.75}rem` }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{gerencia.codigo}</span>
                    <span className="text-muted-foreground"> · {gerencia.nombre}</span>
                  </span>
                  {valor === gerencia.id && <Check className="size-4 text-primary" aria-label="Elegida" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
