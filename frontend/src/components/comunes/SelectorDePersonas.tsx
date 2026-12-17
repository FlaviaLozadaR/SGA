import { ChevronsUpDown, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { normalizarTexto } from '@/lib/texto'

export interface PersonaElegible {
  id: string
  nombre: string
  /** Texto extra para encontrarla al buscar, por ejemplo la llave. */
  detalle?: string
}

/**
 * Elige varias personas de una lista que puede crecer: un desplegable con buscador para agregar, y debajo las ya elegidas,
 * cada una con su botón para quitarla.
 */
export function SelectorDePersonas({
  id,
  personas,
  elegidas,
  alCambiar,
  placeholder,
  textoVacio,
  sinElegidas,
}: {
  id?: string
  personas: readonly PersonaElegible[]
  elegidas: readonly string[]
  alCambiar: (ids: string[]) => void
  placeholder: string
  textoVacio: string
  sinElegidas: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [consulta, setConsulta] = useState('')
  const disponibles = useMemo(() => {
    const palabras = normalizarTexto(consulta).split(/\s+/).filter(Boolean)
    return personas.filter((p) => !elegidas.includes(p.id) && palabras.every((w) => normalizarTexto(`${p.nombre} ${p.detalle ?? ''}`).includes(w)))
  }, [personas, elegidas, consulta])
  const seleccion = elegidas.map((x) => personas.find((p) => p.id === x)).filter((p): p is PersonaElegible => !!p)

  return (
    <div className="space-y-2">
      <Popover
        open={abierto}
        onOpenChange={(v) => {
          setAbierto(v)
          if (!v) setConsulta('')
        }}
      >
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={abierto} className="w-full justify-between bg-transparent font-normal">
            <span className="text-muted-foreground">{placeholder}</span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
          <Command shouldFilter={false}>
            <CommandInput value={consulta} onValueChange={setConsulta} placeholder="Buscar por nombre o llave" aria-label="Buscar persona" />
            <CommandEmpty>{textoVacio}</CommandEmpty>
            <CommandList>
              <CommandGroup>
                {disponibles.map((p) => (
                  <CommandItem key={p.id} value={p.id} onSelect={() => alCambiar([...elegidas, p.id])}>
                    <span className="min-w-0 flex-1 truncate">{p.nombre}</span>
                    {p.detalle && <span className="text-xs text-muted-foreground">{p.detalle}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {seleccion.length === 0 ? (
        <p className="text-sm text-muted-foreground">{sinElegidas}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {seleccion.map((p) => (
            <li key={p.id} className="inline-flex items-center gap-1 rounded-full border bg-background py-1 pl-3 pr-1 text-sm">
              {p.nombre}
              <button type="button" className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Quitar a ${p.nombre}`} onClick={() => alCambiar(elegidas.filter((x) => x !== p.id))}>
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
