import { Check, ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { Id, Proveedor } from '@/modelo'

interface Props {
  id?: string
  proveedores: readonly Proveedor[]
  valor: Id | null
  alCambiar: (id: Id | null) => void
  'aria-invalid'?: true
  'aria-describedby'?: string
  'data-clave'?: string
  className?: string
}

/** Selector de proveedores con buscador por código, empresa o nombre. */
export function SelectorProveedor({ proveedores, valor, alCambiar, className, ...control }: Props) {
  const [abierto, setAbierto] = useState(false)
  const elegido = proveedores.find((p) => p.id === valor)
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
          <span className={cn('truncate', !elegido && 'text-muted-foreground')}>
            {elegido ? `${elegido.codigo} · ${elegido.empresa}` : 'Elige un proveedor'}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 max-w-[90vw] p-0">
        <Command>
          <CommandInput placeholder="Buscar por código o nombre…" aria-label="Buscar proveedor" />
          <CommandList>
            <CommandEmpty>No hay proveedores con ese código o nombre.</CommandEmpty>
            <CommandGroup>
              {valor && (
                <CommandItem value="quitar proveedor elegido" onSelect={() => elegir(null)}>
                  Quitar el proveedor elegido
                </CommandItem>
              )}
              {proveedores.map((proveedor) => (
                <CommandItem
                  key={proveedor.id}
                  value={`${proveedor.codigo} ${proveedor.empresa} ${proveedor.nombre}`}
                  onSelect={() => elegir(proveedor.id)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{proveedor.codigo}</span>
                    <span className="text-muted-foreground"> · {proveedor.empresa}</span>
                  </span>
                  {valor === proveedor.id && <Check className="size-4 text-primary" aria-label="Elegido" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
