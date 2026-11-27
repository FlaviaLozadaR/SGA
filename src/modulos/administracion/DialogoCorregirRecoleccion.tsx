import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Actor, Solicitud } from '@/modelo'
import { servicios } from '@/servicios'

/** Una fecha guardada, como la entiende el campo de fecha y hora: «2026-11-13T07:50», en la hora de este computador. */
function paraElCampo(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`
}

interface Props {
  solicitud: Solicitud
  /** La fecha y hora que está anotada ahora. */
  fechaActual: string
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/** «Editar fecha y hora»: el Supervisor corrige cuándo se recogieron los documentos. El cambio queda en el historial. */
export function DialogoCorregirRecoleccion({ solicitud, fechaActual, actor, alCerrar, alTerminar }: Props) {
  const [fechaHora, setFechaHora] = useState(() => paraElCampo(new Date(fechaActual)))
  const [guardando, setGuardando] = useState(false)
  const futura = fechaHora !== '' && Date.parse(fechaHora) > Date.now() + 60_000
  const problema = fechaHora === '' ? 'Escribe la fecha y la hora en que se recogieron los documentos.' : futura ? 'La recolección no puede ser en el futuro.' : null

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (problema || guardando) return
    setGuardando(true)
    try {
      await servicios.solicitudes.corregirRecoleccion(solicitud.id, fechaHora, actor)
      toast.success('Fecha de recolección corregida.')
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo corregir la fecha.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader>
            <p className="font-mono text-xs font-semibold text-primary">{solicitud.codigoGenerico}</p>
            <DialogTitle>Editar fecha y hora de recolección</DialogTitle>
            <DialogDescription>El cambio queda anotado en el historial.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="corregir-fecha">Fecha y hora de recolección</Label>
            <Input id="corregir-fecha" type="datetime-local" value={fechaHora} max={paraElCampo(new Date())} onChange={(e) => setFechaHora(e.target.value)} aria-invalid={problema ? true : undefined} className="h-10" />
            {problema && <p className="text-xs text-destructive">{problema}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando || problema !== null}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
