import { Building2, Plus, Warehouse } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_PROCESO_DE_CAJA, PROCESOS_DE_CAJA, siguienteNumeroCaja, type Actor, type Caja, type ProcesoDeCaja } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

const ARCHIVOS = {
  AI: { icono: Building2, ayuda: 'Oficinas PEB' },
  CE: { icono: Warehouse, ayuda: 'Custodia Externa' },
} as const

/** Crear una caja (archivo, gerencia y ubicación; el código lo pone el sistema) o corregir su gerencia y su ubicación. */
export function DialogoCaja({ caja, conDocumentos, actor, hoy, gerenciaInicial = null, archivoInicial = 'AI', alCerrar, alTerminar }: {
  caja: Caja | null
  conDocumentos: boolean
  actor: Actor
  hoy: string
  /** Gerencia que viene elegida al crear desde otra pantalla. */
  gerenciaInicial?: string | null
  /** El archivo que viene marcado en una caja nueva. */
  archivoInicial?: ProcesoDeCaja
  alCerrar: () => void
  alTerminar: (creada?: Caja) => void
}) {
  const [gerenciaId, setGerenciaId] = useState<string | null>(caja?.gerenciaId ?? gerenciaInicial)
  const [archivo, setArchivo] = useState<ProcesoDeCaja>(caja?.proceso ?? archivoInicial)
  const [ubicacion, setUbicacion] = useState(caja?.ubicacion ?? '')
  const [guardando, setGuardando] = useState(false)
  const { gerencias } = useDatosComunes()
  // El código que le tocará; el definitivo lo pone el sistema al guardar.
  const codigo = useConsulta(async () => (caja ? caja.numero : siguienteNumeroCaja(await listarTodo(servicios.cajas), 'temporal')), `codigo-de-caja:${caja?.id ?? 'nueva'}`).datos
  const completa = gerenciaId !== null && ubicacion.trim() !== ''

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!completa || guardando) return
    setGuardando(true)
    try {
      if (caja) {
        await servicios.cajas.actualizar(caja.id, { gerenciaId: gerenciaId!, ubicacion }, actor)
        toast.success(`Caja ${caja.numero}: cambios guardados.`)
        alTerminar()
      } else {
        // Todas las cajas son iguales para quien las usa: el modelo todavía guarda un tipo, y se crea siempre con el mismo.
        const creada = await servicios.cajas.crear({ gerenciaId: gerenciaId!, proceso: archivo, ubicacion, descripcion: '', codigoAnterior: null, precinto1: null, precinto2: null, tipo: 'temporal', fechaRecepcion: hoy }, actor)
        toast.success(`Caja ${creada.numero} creada.`)
        alTerminar(creada)
      }
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar la caja.')
    } finally {
      setGuardando(false)
    }
  }

  const obligatorio = <span className="text-destructive">*</span>

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {caja ? (
                <>
                  Editar Caja <span className="font-mono">{caja.numero}</span>
                </>
              ) : (
                'Crear Nueva Caja Física'
              )}
            </DialogTitle>
            <DialogDescription className="sr-only">{caja ? 'Gerencia y ubicación de la caja.' : 'Archivo, gerencia y ubicación de la caja nueva.'}</DialogDescription>
          </DialogHeader>

          {caja ? (
            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3 text-sm">
              <span className="text-muted-foreground">Archivo asignado</span>
              <span className="rounded-md bg-azul-oscuro/10 px-2.5 py-1 text-xs font-semibold text-azul-oscuro">{ETIQUETAS_PROCESO_DE_CAJA[caja.proceso]}</span>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="caja-codigo">Código de Caja</Label>
                  <span className="text-xs font-medium text-primary">Generado automáticamente</span>
                </div>
                <Input id="caja-codigo" readOnly value={codigo ?? ''} className="h-11 bg-muted/40 font-mono font-semibold" />
              </div>
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Archivo {obligatorio}</legend>
                <div className="grid grid-cols-2 gap-3">
                  {PROCESOS_DE_CAJA.map((p) => {
                    const { icono: Icono, ayuda } = ARCHIVOS[p]
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={archivo === p}
                        onClick={() => setArchivo(p)}
                        className={`rounded-lg border p-3 text-left transition ${archivo === p ? 'border-azul-oscuro bg-azul-oscuro/10 text-azul-oscuro' : 'bg-background hover:bg-muted/40'}`}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          <Icono className="size-4 shrink-0" aria-hidden />
                          {ETIQUETAS_PROCESO_DE_CAJA[p]}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">{ayuda}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="caja-gerencia">Gerencia {obligatorio}</Label>
            <SelectorGerencia id="caja-gerencia" className="h-11" gerencias={gerencias} valor={gerenciaId} alCambiar={setGerenciaId} deshabilitado={conDocumentos} />
            {conDocumentos && <p className="text-xs text-muted-foreground">No se cambia: la caja ya tiene documentos.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-ubicacion">Ubicación {obligatorio}</Label>
            <Input id="caja-ubicacion" className="h-11" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Ej. Edificio central · Subsuelo · Estante B-03" />
          </div>

          <DialogFooter className="border-t pt-4">
            <Button type="button" variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!completa || guardando}>
              {!caja && !guardando && <Plus aria-hidden />}
              {guardando ? 'Guardando…' : caja ? 'Guardar Cambios' : 'Crear Caja'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
