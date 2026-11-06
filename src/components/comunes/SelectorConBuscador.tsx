import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'

const MAXIMO_VISIBLE = 50

/**
 * Las opciones que coinciden con lo escrito: cada palabra tiene que aparecer en el texto de búsqueda de la
 * opción, sin tildes ni mayúsculas y en cualquier orden. Si lo escrito es exactamente el código de una opción
 * (pegado o leído con un lector), esa va primero.
 */
export function filtrarOpciones<T>(
  opciones: readonly T[],
  consulta: string,
  textoBusqueda: (opcion: T) => string,
  codigoExacto?: (opcion: T) => string,
): T[] {
  const exacto = consulta.trim()
  const palabras = normalizarTexto(consulta).split(/\s+/).filter(Boolean)
  const coinciden = palabras.length === 0 ? [...opciones] : opciones.filter((o) => {
    const texto = normalizarTexto(textoBusqueda(o))
    return palabras.every((palabra) => texto.includes(palabra))
  })
  if (!codigoExacto) return coinciden
  return coinciden.sort((a, b) => Number(codigoExacto(b) === exacto) - Number(codigoExacto(a) === exacto))
}

export interface PropsSelectorConBuscador<T> {
  id?: string
  opciones: readonly T[]
  /** Valor de la opción elegida; vacío si no hay ninguna. */
  valor: string
  alCambiar: (valor: string, opcion: T) => void
  /** Lo que identifica a cada opción (es lo que recibe `valor` y `alCambiar`). */
  valorDe: (opcion: T) => string
  /** Todo lo que se puede escribir para encontrarla: código, texto, gerencia… */
  textoBusqueda: (opcion: T) => string
  /** Si lo escrito coincide con este código, se elige con Enter. */
  codigoExacto?: (opcion: T) => string
  /** Texto de la opción elegida, en el botón. */
  etiqueta: (opcion: T) => string
  renderOpcion: (opcion: T) => ReactNode
  placeholder: string
  placeholderBusqueda: string
  etiquetaBusqueda: string
  etiquetaDialogo: string
  textoVacio: string
  pistaAcotar: string
  /** Agrega, mientras haya algo elegido, una primera opción para quitar la elección («Todas las cajas»). */
  quitar?: { texto: string; alQuitar: () => void }
  className?: string
}

/**
 * Desplegable con buscador para elegir de una lista larga. Ocupa todo el ancho de su contenedor, corta con
 * puntos suspensivos el texto largo y muestra hasta 50 resultados. Las pantallas lo usan a través de
 * `SelectorDocumento`, `SelectorCaja` y `SelectorSolicitud`, que solo dicen qué se busca y cómo se ve cada opción.
 */
export function SelectorConBuscador<T>({
  id,
  opciones,
  valor,
  alCambiar,
  valorDe,
  textoBusqueda,
  codigoExacto,
  etiqueta,
  renderOpcion,
  placeholder,
  placeholderBusqueda,
  etiquetaBusqueda,
  etiquetaDialogo,
  textoVacio,
  pistaAcotar,
  quitar,
  className,
}: PropsSelectorConBuscador<T>) {
  const [abierto, setAbierto] = useState(false)
  const [consulta, setConsulta] = useState('')
  const elegido = opciones.find((o) => valorDe(o) === valor)
  const resultados = useMemo(
    () => filtrarOpciones(opciones, consulta, textoBusqueda, codigoExacto),
    [opciones, consulta, textoBusqueda, codigoExacto],
  )
  const visibles = resultados.slice(0, MAXIMO_VISIBLE)

  const cambiarAbierto = (siguiente: boolean) => {
    setAbierto(siguiente)
    if (!siguiente) setConsulta('')
  }
  const elegir = (opcion: T) => {
    alCambiar(valorDe(opcion), opcion)
    cambiarAbierto(false)
  }

  return (
    <Popover open={abierto} onOpenChange={cambiarAbierto}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={abierto}
          className={cn('w-full min-w-0 justify-between bg-transparent font-normal', className)}
        >
          <span className={cn('min-w-0 flex-1 truncate text-left', !elegido && 'text-muted-foreground')}>
            {elegido ? etiqueta(elegido) : placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={etiquetaDialogo} className="w-(--radix-popover-trigger-width) min-w-72 max-w-[90vw] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            value={consulta}
            onValueChange={setConsulta}
            placeholder={placeholderBusqueda}
            aria-label={etiquetaBusqueda}
            onKeyDown={(evento) => {
              // Un lector de códigos escribe el código y pulsa Enter: se elige sin tener que bajar a la lista.
              if (evento.key !== 'Enter' || !codigoExacto) return
              // Si el código es de una única opción se elige sin más. Si está en varias (los números de caja se
              // reciclan), Enter elige la resaltada, como en cualquier lista, y las demás siguen a la vista.
              const coinciden = opciones.filter((o) => codigoExacto(o) === consulta.trim())
              if (coinciden.length !== 1) return
              evento.preventDefault()
              elegir(coinciden[0] as T)
            }}
          />
          {/* Fuera de la lista: dentro de ella, un texto suelto no es una opción válida para los lectores de pantalla. */}
          <CommandEmpty>{textoVacio}</CommandEmpty>
          <CommandList>
            <CommandGroup>
              {quitar && valor !== '' && consulta.trim() === '' && (
                <CommandItem
                  value="__quitar__"
                  onSelect={() => {
                    quitar.alQuitar()
                    cambiarAbierto(false)
                  }}
                >
                  {quitar.texto}
                </CommandItem>
              )}
              {visibles.map((opcion) => (
                <CommandItem key={valorDe(opcion)} value={valorDe(opcion)} onSelect={() => elegir(opcion)}>
                  <span className="min-w-0 flex-1">{renderOpcion(opcion)}</span>
                  {valor === valorDe(opcion) && <Check className="size-4 shrink-0 text-primary" aria-label="Elegido" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {resultados.length > MAXIMO_VISIBLE && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground" role="status">
              Se muestran {MAXIMO_VISIBLE} de {resultados.length}. {pistaAcotar}
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
