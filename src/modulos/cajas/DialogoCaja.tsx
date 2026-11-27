import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ETIQUETAS_PROCESO_DE_CAJA, PROCESOS_DE_CAJA, type Actor, type Caja, type ProcesoDeCaja } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

/** Crear o editar una caja, con los mismos campos. Los precintos son opcionales: suelen colocarse cuando ya está llena. */
export function DialogoCaja({ caja, conDocumentos, actor, hoy, gerenciaInicial = null, alCerrar, alTerminar }: {
  caja: Caja | null
  conDocumentos: boolean
  actor: Actor
  hoy: string
  /** Gerencia que viene elegida al crear desde otra pantalla. */
  gerenciaInicial?: string | null
  alCerrar: () => void
  alTerminar: (creada?: Caja) => void
}) {
  const [gerenciaId, setGerenciaId] = useState<string | null>(caja?.gerenciaId ?? gerenciaInicial)
  const [proceso, setProceso] = useState<ProcesoDeCaja | ''>(caja?.proceso ?? '')
  const [ubicacion, setUbicacion] = useState(caja?.ubicacion ?? '')
  const [descripcion, setDescripcion] = useState(caja?.descripcion ?? '')
  const [codigoAnterior, setCodigoAnterior] = useState(caja?.codigoAnterior ?? '')
  const [precinto1, setPrecinto1] = useState(caja?.precinto1 ?? '')
  const [precinto2, setPrecinto2] = useState(caja?.precinto2 ?? '')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const { gerencias } = useDatosComunes()
  const faltaGerencia = intentado && gerenciaId === null
  const faltaProceso = intentado && proceso === ''

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (gerenciaId === null || proceso === '' || guardando) return
    setGuardando(true)
    try {
      const escrito = { gerenciaId, proceso, ubicacion, descripcion, codigoAnterior: codigoAnterior.trim() || null, precinto1: precinto1.trim() || null, precinto2: precinto2.trim() || null }
      if (caja) {
        await servicios.cajas.actualizar(caja.id, escrito, actor)
        toast.success(`Caja ${caja.numero}: cambios guardados.`)
      } else {
        // Todas las cajas son iguales para quien las usa: el modelo todavía guarda un tipo, y se crea siempre con el mismo.
        const creada = await servicios.cajas.crear({ ...escrito, tipo: 'temporal', fechaRecepcion: hoy }, actor)
        toast.success(`Caja ${creada.numero} creada.`)
        alTerminar(creada)
      }
      if (caja) alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar la caja.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{caja ? `Editar la caja ${caja.numero}` : 'Nueva caja'}</DialogTitle>
            <DialogDescription>{caja ? 'El código no cambia.' : 'El código lo genera el sistema al guardar.'}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="caja-gerencia">
              Gerencia <span className="text-destructive">*</span>
            </Label>
            <SelectorGerencia id="caja-gerencia" className="h-10" gerencias={gerencias} valor={gerenciaId} alCambiar={setGerenciaId} deshabilitado={conDocumentos} aria-invalid={faltaGerencia || undefined} />
            {conDocumentos && <p className="text-xs text-muted-foreground">No se cambia: la caja ya tiene documentos.</p>}
            {faltaGerencia && <p className="text-xs text-destructive">Elige la gerencia de la caja.</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="caja-proceso">
                Proceso <span className="text-destructive">*</span>
              </Label>
              <select
                id="caja-proceso"
                value={proceso}
                onChange={(e) => setProceso(e.target.value as ProcesoDeCaja)}
                aria-invalid={faltaProceso || undefined}
                className={`h-10 w-full rounded-md border bg-background px-3 text-sm ${faltaProceso ? 'border-destructive' : ''}`}
              >
                <option value="">Seleccionar…</option>
                {PROCESOS_DE_CAJA.map((p) => (
                  <option key={p} value={p}>
                    {ETIQUETAS_PROCESO_DE_CAJA[p]}
                  </option>
                ))}
              </select>
              {faltaProceso && <p className="text-xs text-destructive">Elige el proceso.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="caja-ubicacion">Ubicación</Label>
              <Input id="caja-ubicacion" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Ej. 4.1.3" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-descripcion">Descripción</Label>
            <Input id="caja-descripcion" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-codigo-anterior">Código anterior</Label>
            <Input id="caja-codigo-anterior" value={codigoAnterior} onChange={(e) => setCodigoAnterior(e.target.value)} maxLength={20} placeholder="Opcional" />
          </div>
          <fieldset className="space-y-2 border-t pt-3">
            <legend className="sr-only">Precintos de seguridad</legend>
            <p className="text-xs text-muted-foreground">Precintos (opcionales): se colocan cuando la caja está llena y lista para custodia externa.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="caja-precinto-1">Precinto 1</Label>
                <Input id="caja-precinto-1" value={precinto1} onChange={(e) => setPrecinto1(e.target.value)} maxLength={30} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="caja-precinto-2">Precinto 2</Label>
                <Input id="caja-precinto-2" value={precinto2} onChange={(e) => setPrecinto2(e.target.value)} maxLength={30} className="font-mono" />
              </div>
            </div>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando ? 'Guardando…' : caja ? 'Guardar cambios' : 'Crear caja'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
