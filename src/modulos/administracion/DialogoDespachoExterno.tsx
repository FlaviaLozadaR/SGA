import { Package, Truck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Actor, Documento } from '@/modelo'
import { servicios } from '@/servicios'

interface Props {
  /** Los documentos de Archivo Intermedio que se despachan juntos. */
  documentos: readonly Documento[]
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/**
 * «Enviar a Archivo Externo»: los documentos elegidos se empacan en una Caja Externa, se les asigna su contenedor (número de
 * cocido) y se despachan al almacén de custodia. Salen con una misma remesa y pasan a Archivo Final.
 */
export function DialogoDespachoExterno({ documentos, actor, alCerrar, alTerminar }: Props) {
  const [cajaExterna, setCajaExterna] = useState('')
  const [contenedor, setContenedor] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const faltaCaja = intentado && cajaExterna.trim() === ''
  const faltaContenedor = intentado && contenedor.trim() === ''

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (cajaExterna.trim() === '' || contenedor.trim() === '' || enviando) return
    setEnviando(true)
    try {
      const despachados = await servicios.documentos.despacharAArchivoExterno(
        documentos.map((d) => d.id),
        { cajaExterna, contenedor },
        actor,
      )
      const remesa = despachados[0]?.despachoExterno?.remesa
      toast.success(`${despachados.length} ${despachados.length === 1 ? 'documento despachado' : 'documentos despachados'} a Archivo Externo${remesa ? ` · ${remesa}` : ''}.`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo despachar a Archivo Externo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={confirmar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Truck className="size-5 text-primary" aria-hidden />
              Enviar a Archivo Externo
            </DialogTitle>
            <DialogDescription>Empaca los documentos en una Caja Externa, asigna su contenedor y despáchalos al almacén de custodia.</DialogDescription>
          </DialogHeader>

          <div className="max-h-40 overflow-y-auto rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
              {documentos.length} {documentos.length === 1 ? 'documento' : 'documentos'} en esta remesa
            </p>
            <ul className="space-y-1">
              {documentos.map((d) => (
                <li key={d.id} className="flex items-baseline gap-2">
                  <span className="font-mono text-xs font-semibold text-primary">{d.codigoDocumento ?? d.codigoBarras}</span>
                  <span className="truncate">{d.titulo}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="despacho-caja" className="flex items-center gap-1.5">
                <Package className="size-4 text-primary" aria-hidden />
                Caja Externa <span className="text-destructive">*</span>
              </Label>
              <Input
                id="despacho-caja"
                value={cajaExterna}
                onChange={(e) => setCajaExterna(e.target.value)}
                maxLength={24}
                placeholder="Ej. CAJA-EXT-0108"
                aria-invalid={faltaCaja || undefined}
                className={faltaCaja ? 'border-destructive' : ''}
              />
              {faltaCaja && <p className="text-xs text-destructive">Indica la Caja Externa.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="despacho-contenedor">
                Contenedor <span className="text-destructive">*</span>
              </Label>
              <Input
                id="despacho-contenedor"
                value={contenedor}
                onChange={(e) => setContenedor(e.target.value)}
                maxLength={24}
                placeholder="Ej. CONT-0465"
                aria-invalid={faltaContenedor || undefined}
                className={faltaContenedor ? 'border-destructive' : ''}
              />
              {faltaContenedor && <p className="text-xs text-destructive">Indica el contenedor (número de cocido).</p>}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">La remesa se asigna sola al despachar. Los documentos pasan a Archivo Final.</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? 'Despachando…' : 'Enviar a Archivo Externo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
