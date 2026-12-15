import { HandHelping } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import type { Documento } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

interface Props {
  /** Los documentos marcados en la lista, todos pedibles. */
  documentos: readonly Documento[]
  codigo: (d: Documento) => string
  alLimpiar: () => void
  /** Se llama al enviar la solicitud, para volver a consultar y vaciar la selección. */
  alEnviar: () => void
}

/** Sale cuando hay documentos marcados en Búsqueda: los pide todos juntos, en un solo pedido de préstamo. */
export function BarraDePrestamo({ documentos, codigo, alLimpiar, alEnviar }: Props) {
  const actor = useActor()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  if (documentos.length === 0) return null

  async function pedir() {
    setEnviando(true)
    try {
      const pedido = await servicios.prestamos.solicitar({ documentoIds: documentos.map((d) => d.id), motivo }, actor)
      toast.success(`Solicitud de préstamo enviada (${pedido.codigo}): ${documentos.length} ${documentos.length === 1 ? 'documento' : 'documentos'} en un solo pedido.`)
      setAbierto(false)
      setMotivo('')
      alEnviar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo enviar la solicitud.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-t bg-primary/5 px-4 py-2.5 text-sm">
        <HandHelping className="size-4 text-primary" aria-hidden />
        <span>
          <strong>{documentos.length}</strong> {documentos.length === 1 ? 'documento marcado' : 'documentos marcados'} para préstamo
        </span>
        <Button type="button" size="sm" onClick={() => setAbierto(true)}>
          Solicitar préstamo
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={alLimpiar}>
          Quitar marcas
        </Button>
      </div>

      <Dialog open={abierto} onOpenChange={(a) => !enviando && setAbierto(a)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Solicitar préstamo</DialogTitle>
            <DialogDescription>
              Se envía un solo pedido con {documentos.length === 1 ? 'este documento' : `estos ${documentos.length} documentos`}. Archivo los buscará en sus cajas y te avisará dónde retirarlos.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2 text-sm">
            {documentos.map((d) => (
              <li key={d.id} className="flex gap-2">
                <span className="shrink-0 font-mono text-xs font-semibold text-primary">{codigo(d)}</span>
                <span className="truncate">{d.titulo}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5">
            <label htmlFor="motivo-prestamo-varios" className="text-sm font-medium">
              ¿Para qué los necesitas? <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <Textarea id="motivo-prestamo-varios" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: revisión para una auditoría" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="button" onClick={pedir} disabled={enviando}>
              {enviando ? 'Enviando…' : 'Enviar solicitud'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
