import { Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Actor, Solicitud, Usuario } from '@/modelo'
import { servicios } from '@/servicios'
import { QuienesAtendieron } from './QuienesAtendieron'

interface Props {
  solicitud: Solicitud
  totalDocumentos: number
  supervisores: readonly Usuario[]
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/** «Devolver al Auxiliar»: Control de Calidad regresa la solicitud completa a Producción, diciendo qué hay que corregir. */
export function DialogoDevolverSolicitud({ solicitud, totalDocumentos, supervisores, actor, alCerrar, alTerminar }: Props) {
  const [motivo, setMotivo] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const falta = intentado && motivo.trim() === ''
  const [quienes, setQuienes] = useState<string[]>(() => (supervisores.some((u) => u.id === actor.usuarioId) ? [actor.usuarioId] : []))

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (motivo.trim() === '' || quienes.length === 0 || enviando) return
    setEnviando(true)
    try {
      await servicios.solicitudes.devolverAProduccion(solicitud.id, motivo, actor, quienes)
      toast.success(`${solicitud.codigoGenerico} volvió a Producción.`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo devolver la solicitud.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={confirmar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Undo2 className="size-5 text-destructive" aria-hidden />
              Devolver al Auxiliar
            </DialogTitle>
            <DialogDescription>
              Se devuelve la solicitud {solicitud.codigoGenerico} completa a Producción, con sus {totalDocumentos} {totalDocumentos === 1 ? 'documento' : 'documentos'}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="motivo-devolucion">
              ¿Qué hay que corregir? <span className="text-destructive">*</span>
            </Label>
            <Textarea id="motivo-devolucion" rows={4} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-invalid={falta || undefined} />
            {falta && <p className="text-xs text-destructive">Escribe qué hay que corregir.</p>}
          </div>
          <QuienesAtendieron supervisores={supervisores} elegidos={quienes} alCambiar={setQuienes} falta={intentado && quienes.length === 0} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={enviando}>
              {enviando ? 'Devolviendo…' : 'Devolver solicitud'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
