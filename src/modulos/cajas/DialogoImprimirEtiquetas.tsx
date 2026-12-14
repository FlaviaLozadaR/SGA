import { Printer } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { tramo } from '@/lib/tramo'
import type { Documento } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { ESTILO_DE_IMPRESION, EtiquetaConCodigo, TAMANOS } from './EtiquetaConCodigo'

/** En la hoja solo salen las etiquetas: se oculta toda la aplicación, incluida esta ventana. */
const SOLO_LA_HOJA = '@media print { html, body { height: auto !important; overflow: visible !important; } body > *:not(.hoja-de-etiquetas) { display: none !important; } }'

interface Props {
  /** Los documentos físicos de la solicitud, en el orden en que se numeran. */
  documentos: readonly Documento[]
  alCerrar: () => void
}

/** Imprimir las etiquetas de una solicitud sin salir de donde se está: todos sus documentos o un rango. */
export function DialogoImprimirEtiquetas({ documentos, alCerrar }: Props) {
  const actor = useActor()
  const [porRango, setPorRango] = useState(false)
  const [desde, setDesde] = useState('1')
  const [hasta, setHasta] = useState(String(documentos.length))
  const [tamanoId, setTamanoId] = useState<string>(TAMANOS[0].id)
  const [preguntando, setPreguntando] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const tamano = TAMANOS.find((t) => t.id === tamanoId) ?? TAMANOS[0]
  const elegidos = porRango ? tramo(documentos, Number(desde), Number(hasta)) : [...documentos]
  const incluidos = new Set((elegidos ?? []).map((d) => d.id))
  const cuantas = elegidos?.length ?? 0

  /** Las etiquetas no se dan por impresas todavía: puede que la persona cancele la impresión. */
  function imprimir() {
    window.print()
    setPreguntando(true)
  }

  async function registrar() {
    setGuardando(true)
    try {
      await Promise.all((elegidos ?? []).map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
      toast.success('Las etiquetas quedaron registradas como impresas.')
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo registrar la impresión.')
      setGuardando(false)
    }
  }

  const numero = (valor: string, cambiar: (v: string) => void, nombre: string) => (
    <Input
      inputMode="numeric"
      aria-label={nombre}
      className="h-8 w-16 text-center tabular-nums"
      value={valor}
      onFocus={() => setPorRango(true)}
      onChange={(e) => {
        setPorRango(true)
        cambiar(e.target.value.replace(/\D/g, ''))
      }}
    />
  )

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent>
        {preguntando ? (
          <>
            <DialogHeader>
              <DialogTitle>¿Se imprimieron las etiquetas?</DialogTitle>
              <DialogDescription>
                Si las imprimiste, las dejo registradas como impresas. Si cancelaste la impresión o algo salió mal, no las marco y puedes imprimirlas de nuevo.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPreguntando(false)} disabled={guardando}>
                No, no se imprimieron
              </Button>
              <Button type="button" onClick={() => void registrar()} disabled={guardando}>
                Sí, se imprimieron
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Imprimir etiquetas</DialogTitle>
              <DialogDescription>Una etiqueta con código de barras por documento.</DialogDescription>
            </DialogHeader>

            <div className="space-y-2 text-sm">
              <label className="flex h-8 cursor-pointer items-center gap-2">
                <input type="radio" name="que-imprimir" className="size-4 accent-primary" checked={!porRango} onChange={() => setPorRango(false)} />
                Todos los documentos ({documentos.length})
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name="que-imprimir" className="size-4 accent-primary" checked={porRango} onChange={() => setPorRango(true)} />
                  Un rango: del
                </label>
                {numero(desde, setDesde, 'Desde el documento número')}
                al
                {numero(hasta, setHasta, 'Hasta el documento número')}
              </div>
              {!elegidos && (
                <p role="alert" className="text-xs text-destructive">
                  Escribe un rango entre 1 y {documentos.length}.
                </p>
              )}
            </div>

            <ol className="max-h-48 divide-y overflow-y-auto rounded-md border text-xs">
              {documentos.map((d, i) => (
                <li key={d.id} className={`grid grid-cols-[2rem_6rem_minmax(0,1fr)] gap-2 px-3 py-1.5 ${incluidos.has(d.id) ? '' : 'opacity-40'}`}>
                  <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="font-mono font-semibold text-primary">{d.codigoBarras}</span>
                  <span className="truncate" title={d.titulo}>
                    {d.titulo}
                  </span>
                </li>
              ))}
            </ol>

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              Tamaño:
              <Select value={tamanoId} onValueChange={setTamanoId}>
                <SelectTrigger aria-label="Tamaño de la etiqueta" className="w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANOS.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={alCerrar}>
                Cancelar
              </Button>
              <Button type="button" onClick={imprimir} disabled={cuantas === 0}>
                <Printer aria-hidden />
                Imprimir ({cuantas})
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
      {createPortal(
        <div className="hoja-de-etiquetas hidden print:flex">
          <style>{`${ESTILO_DE_IMPRESION} ${SOLO_LA_HOJA}`}</style>
          {(elegidos ?? []).map((d) => (
            <EtiquetaConCodigo key={d.id} codigo={d.codigoBarras} nombre={`Etiqueta de documento ${d.codigoBarras}`} anchoMm={tamano.ancho} altoMm={tamano.alto} />
          ))}
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
