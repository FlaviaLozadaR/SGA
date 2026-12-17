import { CalendarClock, MapPin } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Actor, Solicitud, Usuario } from '@/modelo'
import { servicios } from '@/servicios'

const MAXIMO_OBSERVACION = 500

/** «2026-11-25T08:46» con la hora de este computador, que es lo que entiende el campo de fecha y hora. */
function ahoraParaElCampo(): string {
  const ahora = new Date()
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}T${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`
}

interface Props {
  solicitud: Solicitud
  /** Las personas activas del equipo, entre las que se elige quién recogió. */
  equipo: readonly Usuario[]
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/**
 * «Registro manual de recolección física»: se anota cuándo se recogieron los documentos y quién los recogió (puede no ser quien
 * tenía asignada la solicitud), con una observación opcional. Al guardar, la solicitud pasa de Recolección a Ingreso.
 */
export function DialogoRecoleccion({ solicitud, equipo, actor, alCerrar, alTerminar }: Props) {
  const [fechaHora, setFechaHora] = useState('')
  const [recolectadoPorId, setRecolectadoPorId] = useState(solicitud.responsableId ?? '')
  const [observacion, setObservacion] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const falta = { fechaHora: fechaHora === '', quien: recolectadoPorId === '' }
  const futura = fechaHora !== '' && Date.parse(fechaHora) > Date.now() + 60_000

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (falta.fechaHora || falta.quien || futura || guardando) return
    setGuardando(true)
    try {
      await servicios.solicitudes.recibir(
        [solicitud.id],
        { ubicacionTemporal: solicitud.ubicacionTemporal, recoleccion: { fechaHora: `${fechaHora}:00`, recolectadoPorId, observacion: observacion.trim() || null } },
        actor,
      )
      toast.success(`${solicitud.codigoGenerico}: recolección registrada. Pasó a Ingreso.`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo registrar la recolección.')
    } finally {
      setGuardando(false)
    }
  }

  const campo = 'h-10 w-full rounded-md border bg-background px-3 text-sm'
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader>
            <p className="font-mono text-xs font-semibold text-primary">
              {solicitud.codigoGenerico} · Recolección → Ingreso
            </p>
            <DialogTitle>Registro manual de recolección física</DialogTitle>
            <DialogDescription className="sr-only">Anota cuándo y quién recogió los documentos físicos.</DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{solicitud.observaciones || 'Entrega física'}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="size-3.5 text-emerald-700" aria-hidden />
              Estación de retiro: {solicitud.ubicacionTemporal ?? 'sin ubicación registrada'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="recoleccion-fecha" className="flex items-center gap-1.5">
                <CalendarClock className="size-4 text-emerald-700" aria-hidden />
                Fecha y hora de recolección <span className="text-destructive">*</span>
              </Label>
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setFechaHora(ahoraParaElCampo())}>
                Usar fecha/hora actual
              </button>
            </div>
            <Input
              id="recoleccion-fecha"
              type="datetime-local"
              value={fechaHora}
              max={ahoraParaElCampo()}
              onChange={(e) => setFechaHora(e.target.value)}
              aria-invalid={intentado && (falta.fechaHora || futura) ? true : undefined}
              className={`h-10 ${intentado && (falta.fechaHora || futura) ? 'border-destructive' : ''}`}
            />
            {intentado && falta.fechaHora && <p className="text-xs text-destructive">Escribe la fecha y la hora en que se recogieron los documentos.</p>}
            {intentado && futura && <p className="text-xs text-destructive">La recolección no puede ser en el futuro.</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recoleccion-quien">
              Recolectado por <span className="text-destructive">*</span>
            </Label>
            <select
              id="recoleccion-quien"
              className={`${campo} ${intentado && falta.quien ? 'border-destructive' : ''}`}
              value={recolectadoPorId}
              onChange={(e) => setRecolectadoPorId(e.target.value)}
              aria-invalid={intentado && falta.quien ? true : undefined}
            >
              <option value="">Seleccionar responsable…</option>
              {equipo.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>
            {intentado && falta.quien && <p className="text-xs text-destructive">Elige quién recogió los documentos.</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recoleccion-observacion">Observación</Label>
            <Textarea
              id="recoleccion-observacion"
              rows={3}
              maxLength={MAXIMO_OBSERVACION}
              placeholder="Opcional. Por ejemplo: faltó un anexo, o los recogió otra persona."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Opcional. Hasta {MAXIMO_OBSERVACION} caracteres.</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Pasar a Ingreso'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
