import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'

export interface DocumentoElegible {
  id: string
  codigoBarras: string
  titulo: string
  numeroPedido: string | null
}

interface Props {
  id?: string
  documentos: readonly DocumentoElegible[]
  /** Código de barras del documento elegido; vacío si no hay ninguno. */
  valor: string
  alCambiar: (codigoBarras: string) => void
  className?: string
}

const MAXIMO_VISIBLE = 50

const textoDe = (d: DocumentoElegible) => normalizarTexto(`${d.codigoBarras} ${d.titulo} ${d.numeroPedido ?? ''}`)

/**
 * Los documentos que coinciden con lo escrito: cada palabra tiene que aparecer en el código, el título o el
 * pedido. Un código completo (pegado o leído con el lector) va primero.
 */
export function filtrarDocumentos(documentos: readonly DocumentoElegible[], consulta: string): DocumentoElegible[] {
  const exacto = consulta.trim()
  const palabras = normalizarTexto(consulta).split(/\s+/).filter(Boolean)
  const coinciden = palabras.length === 0 ? [...documentos] : documentos.filter((d) => palabras.every((p) => textoDe(d).includes(p)))
  return coinciden.sort((a, b) => Number(b.codigoBarras === exacto) - Number(a.codigoBarras === exacto))
}

/**
 * Desplegable con buscador para elegir un documento. Ocupa todo el ancho de su contenedor y corta con puntos
 * suspensivos el texto largo. Se puede escribir parte del código, del título o del pedido, o pegar o escanear
 * un código completo y pulsar Enter.
 */
export function SelectorDocumento({ id, documentos, valor, alCambiar, className }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [consulta, setConsulta] = useState('')
  const elegido = documentos.find((d) => d.codigoBarras === valor)
  const resultados = useMemo(() => filtrarDocumentos(documentos, consulta), [documentos, consulta])
  const visibles = resultados.slice(0, MAXIMO_VISIBLE)

  const cambiarAbierto = (siguiente: boolean) => {
    setAbierto(siguiente)
    if (!siguiente) setConsulta('')
  }
  const elegir = (codigoBarras: string) => {
    alCambiar(codigoBarras)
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
            {elegido ? `${elegido.codigoBarras} — ${elegido.titulo}` : 'Buscar documento…'}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" aria-label="Elegir documento" className="w-(--radix-popover-trigger-width) min-w-72 max-w-[90vw] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            value={consulta}
            onValueChange={setConsulta}
            placeholder="Código, título o pedido…"
            aria-label="Buscar documento por código, título o pedido"
            onKeyDown={(evento) => {
              // Un lector de códigos escribe el código y pulsa Enter: se elige sin tener que bajar a la lista.
              if (evento.key !== 'Enter') return
              const completo = documentos.find((d) => d.codigoBarras === consulta.trim())
              if (!completo) return
              evento.preventDefault()
              elegir(completo.codigoBarras)
            }}
          />
          <CommandList>
            <CommandEmpty>No hay documentos con ese código, título o pedido.</CommandEmpty>
            <CommandGroup>
              {visibles.map((documento) => (
                <CommandItem key={documento.id} value={documento.codigoBarras} onSelect={() => elegir(documento.codigoBarras)}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">
                      <span className="font-medium tabular-nums">{documento.codigoBarras}</span>
                      <span className="text-muted-foreground"> — {documento.titulo}</span>
                    </span>
                    {documento.numeroPedido && (
                      <span className="block truncate text-xs text-muted-foreground">Pedido {documento.numeroPedido}</span>
                    )}
                  </span>
                  {valor === documento.codigoBarras && <Check className="size-4 shrink-0 text-primary" aria-label="Elegido" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {resultados.length > MAXIMO_VISIBLE && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground" role="status">
              Se muestran {MAXIMO_VISIBLE} de {resultados.length}. Escribe más del código, el título o el pedido para acotar.
            </p>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
