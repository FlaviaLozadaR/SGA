import { HandHelping, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import type { Documento, Id } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

interface Props {
  /** Los documentos que se fueron agregando al pedido, todos pedibles. */
  documentos: readonly Documento[]
  codigo: (d: Documento) => string
  alQuitar: (id: Id) => void
  alVaciar: () => void
  /** Se llama al enviar la solicitud, para volver a consultar y vaciar el pedido. */
  alEnviar: () => void
}

/**
 * Un botón flotante, abajo a la derecha, que aparece en cuanto se agrega un documento: «Continuar con la solicitud». Abre la lista de
 * lo agregado (se puede quitar uno o vaciar todo), el motivo opcional y el envío, que sale como un solo pedido.
 */
export function BarraDePrestamo({ documentos, codigo, alQuitar, alVaciar, alEnviar }: Props) {
  const actor = useActor()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  // Si se quita el último, la ventana se cierra sola.
  useEffect(() => {
    if (documentos.length === 0) setAbierto(false)
  }, [documentos.length])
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
      <Button type="button" size="lg" className="fixed right-6 bottom-6 z-40 h-12 gap-2 rounded-full px-5 shadow-lg" onClick={() => setAbierto(true)}>
        <HandHelping aria-hidden />
        Continuar con la solicitud
        <span className="grid min-w-6 place-items-center rounded-full bg-white px-1.5 text-xs font-semibold text-primary">{documentos.length}</span>
      </Button>

      <Dialog open={abierto} onOpenChange={(a) => !enviando && setAbierto(a)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tu solicitud de préstamo</DialogTitle>
            <DialogDescription>Se envía un solo pedido con todo lo que agregaste. {documentos.some((d) => d.formato !== 'digital') && 'Archivo buscará el papel en sus cajas y te avisará dónde retirarlo. '}{documentos.some((d) => d.formato === 'digital') && 'Los digitales podrás verlos cuando Archivo los apruebe.'}</DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-md border">
            {documentos.map((d) => (
              <li key={d.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold text-primary">{codigo(d)}</p>
                  <p className="truncate">{d.titulo}</p>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" title="Quitar de la solicitud" aria-label={`Quitar ${codigo(d)} de la solicitud`} disabled={enviando} onClick={() => alQuitar(d.id)}>
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          <div className="space-y-1.5">
            <label htmlFor="motivo-prestamo-varios" className="text-sm font-medium">
              Motivo del préstamo <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <Textarea id="motivo-prestamo-varios" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: revisión para una auditoría" />
          </div>
          <DialogFooter className="sm:justify-between">
            <Button type="button" variant="ghost" onClick={alVaciar} disabled={enviando}>
              Vaciar todo
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setAbierto(false)} disabled={enviando}>
                Seguir buscando
              </Button>
              <Button type="button" onClick={pedir} disabled={enviando}>
                {enviando ? 'Enviando…' : 'Enviar solicitud'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
