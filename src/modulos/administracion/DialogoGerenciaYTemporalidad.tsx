import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { rutaGerencia } from '@/lib/gerencias'
import { DISPOSICIONES_FINALES, type DisposicionFinal, type Gerencia, type TipoAdministrado } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { aniosDeRetencion, problemaDeLosAnios } from '@/modelo/reglas/tiposDocumentales'

const LISTA = 'h-10 w-full rounded-md border bg-background px-3 text-sm'

/** La gerencia responsable del tipo, cuántos años se guarda en cada archivo y qué se hace al final. */
export function DialogoGerenciaYTemporalidad({ tipo, gerencias, alCerrar, alTerminar }: { tipo: TipoAdministrado; gerencias: readonly Gerencia[]; alCerrar: () => void; alTerminar: () => void }) {
  const actor = useActor()
  const [gerenciaId, setGerencia] = useState(tipo.gerenciaIds[0] ?? '')
  const [activo, setActivo] = useState(String(aniosDeRetencion(tipo.tiempoAI, tipo.unidad)))
  const [central, setCentral] = useState(String(aniosDeRetencion(tipo.tiempoAC, tipo.unidad)))
  const [disposicion, setDisposicion] = useState<DisposicionFinal>(tipo.disposicionFinal)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  // Como se escriben las gerencias: PEB/CORP/CAS.
  const opciones = gerencias.map((g) => ({ id: g.id, ruta: rutaGerencia(g.id, gerencias).replace(/\s*\/\s*/g, '/') })).sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'))
  const problemas = { activo: problemaDeLosAnios(activo), central: problemaDeLosAnios(central) }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (!gerenciaId || problemas.activo || problemas.central) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.tiposAdministrados.actualizarResponsableYTemporalidad(tipo.id, { gerenciaId, aniosActivo: Number(activo), aniosCentral: Number(central), disposicionFinal: disposicion }, actor)
      toast.success(`Gerencia y temporalidad de «${tipo.nombre}» guardadas.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  const campoDeAnios = (id: 'activo' | 'central', titulo: string, valor: string, poner: (v: string) => void) => (
    <div className="space-y-1.5">
      <Label htmlFor={`anios-${id}`}>{titulo}</Label>
      <Input id={`anios-${id}`} type="number" min={0} max={99} step="any" className="h-10 font-mono" value={valor} aria-invalid={intentado && Boolean(problemas[id])} onChange={(e) => poner(e.target.value)} />
      {intentado && problemas[id] && <p className="text-xs text-destructive">{problemas[id]}</p>}
    </div>
  )

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Gerencia Responsable y Temporalidad</DialogTitle>
            <DialogDescription>{tipo.nombre}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="gerencia-responsable">Gerencia Responsable (define campos y temporalidad)</Label>
            <select id="gerencia-responsable" className={`${LISTA} font-mono`} value={gerenciaId} onChange={(e) => setGerencia(e.target.value)}>
              {!gerenciaId && <option value="">Elige la gerencia…</option>}
              {opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.ruta}
                </option>
              ))}
            </select>
            {intentado && !gerenciaId && <p className="text-xs text-destructive">Elige la gerencia.</p>}
            {tipo.gerenciaIds.length > 1 && <p className="text-xs text-amber-800">Hoy aplica a {tipo.gerenciaIds.length} gerencias. Al guardar queda solo la elegida.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {campoDeAnios('activo', 'Archivo Activo (años)', activo, setActivo)}
            {campoDeAnios('central', 'Archivo Central (años)', central, setCentral)}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="disposicion-final">Disposición Final</Label>
            <select id="disposicion-final" className={LISTA} value={disposicion} onChange={(e) => setDisposicion(e.target.value as DisposicionFinal)}>
              {DISPOSICIONES_FINALES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
