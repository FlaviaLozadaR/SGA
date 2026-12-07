import { ChevronDown, Info, MessageSquareWarning } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { esOperativo, MOTIVOS_DE_DEMORA, type Id } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { etapaDeLaSolicitud, etapasRecorridas, TITULOS_DE_ETAPA, type EtapaDelPanel } from '../administracion/etapasDelFlujo'
import { colorDeEtapaPorNombre } from '../inicio/etapas'

/** En observaciones, la última etapa se llama como en Operaciones. */
const nombreDeEtapa = (etapa: string) => (etapa === 'archivo' ? 'Archivo Intermedio' : (TITULOS_DE_ETAPA[etapa as EtapaDelPanel] ?? etapa))

const CAMPO = 'w-full rounded-md border bg-background px-2 text-sm'

/**
 * Las incidencias que demoraron una solicitud, anotadas en la etapa en que está: un motivo de la lista y, si hace falta, una
 * explicación. Solo se agregan; quedan en el historial y explican los tiempos de cada etapa.
 */
export function ObservacionesDeEtapa({ solicitudId, soloLectura = false }: { solicitudId: Id; soloLectura?: boolean }) {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const [motivo, setMotivo] = useState('')
  // Vacío: la etapa en la que está ahora.
  const [etapaElegida, setEtapaElegida] = useState('')
  const [texto, setTexto] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [abierta, setAbierta] = useState(false)

  const consulta = useConsulta(async () => {
    const [solicitud, documentos] = await Promise.all([servicios.solicitudes.obtener(solicitudId), listarTodo(servicios.documentos, { filtros: { solicitudId } })])
    return { solicitud, enCalidad: new Set(documentos.some((d) => d.estado === 'en_calidad') ? [solicitudId] : []) }
  }, `observaciones-de-etapa:${solicitudId}`)

  const solicitud = consulta.datos?.solicitud
  // De consulta y sin nada anotado, no ocupa lugar.
  if (!solicitud || (soloLectura && !solicitud.incidencias?.length)) return null
  const etapa = etapaDeLaSolicitud(solicitud, consulta.datos!.enCalidad)
  const anotadas = solicitud.incidencias ?? []
  const puedeAnotar = !soloLectura && esOperativo(actor.rol) && etapa !== null
  const faltaMotivo = intentado && motivo === ''
  const faltaTexto = intentado && motivo === 'Otro' && texto.trim() === ''

  async function anotar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (motivo === '' || (motivo === 'Otro' && texto.trim() === '') || guardando) return
    setGuardando(true)
    try {
      await servicios.solicitudes.anotarObservacion(solicitudId, { motivo, texto, ...(etapaElegida ? { etapa: etapaElegida } : {}) }, actor)
      toast.success('Observación anotada.')
      setMotivo('')
      setTexto('')
      setEtapaElegida('')
      setIntentado(false)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo anotar la observación.')
    } finally {
      setGuardando(false)
    }
  }

  const contenido = (
    <>
      {anotadas.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sin observaciones. Anota aquí lo que demore el trabajo.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-y-auto">
          {anotadas.map((o) => {
            const quien = usuarios.find((u) => u.id === o.porId)?.nombre ?? o.porId
            return (
              <li key={o.id} className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`font-semibold ${colorDeEtapaPorNombre(nombreDeEtapa(o.etapa))}`}>{nombreDeEtapa(o.etapa)}</span>
                  <span className="text-muted-foreground tabular-nums">{formatearFechaHora(o.fecha)}</span>
                </div>
                <p className="mt-2 text-sm font-semibold">{o.motivo}</p>
                {o.texto && <p className="mt-1 rounded-md bg-white px-2.5 py-1.5 whitespace-pre-line">{o.texto}</p>}
                <p className="mt-2 flex items-center gap-2 text-muted-foreground">
                  <span className="grid size-5 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary" aria-hidden>
                    {quien
                      .split(' ')
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join('')}
                  </span>
                  {quien}
                </p>
              </li>
            )
          })}
        </ul>
      )}

      {puedeAnotar && (
        <form onSubmit={anotar} noValidate className="space-y-2 border-t pt-3">
          <label className="block space-y-1 text-xs text-muted-foreground">
            ¿En qué etapa ocurrió?
            <select aria-label="Etapa de la observación" className={`${CAMPO} h-9 text-foreground`} value={etapaElegida || etapa} onChange={(e) => setEtapaElegida(e.target.value)}>
              {etapasRecorridas(solicitud.formato !== 'digital', etapa).map((e) => (
                <option key={e} value={e}>
                  {nombreDeEtapa(e)}
                  {e === etapa ? ' (actual)' : ''}
                </option>
              ))}
            </select>
          </label>
          <select aria-label="Motivo de la observación" className={`${CAMPO} h-9 ${faltaMotivo ? 'border-destructive' : ''}`} value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Elige el motivo…</option>
            {MOTIVOS_DE_DEMORA.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <textarea
            aria-label="Detalle de la observación"
            className={`${CAMPO} min-h-16 py-1.5 ${faltaTexto ? 'border-destructive' : ''}`}
            placeholder={motivo === 'Otro' ? 'Explica qué pasó' : 'Detalle (opcional)'}
            maxLength={500}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          {faltaMotivo && <p className="text-xs text-destructive">Elige el motivo.</p>}
          {faltaTexto && <p className="text-xs text-destructive">Con «Otro», explica qué pasó.</p>}
          <Button type="submit" size="sm" variant="outline" disabled={guardando}>
            {guardando ? 'Anotando…' : 'Anotar observación'}
          </Button>
        </form>
      )}
    </>
  )

  // Donde se trabaja: un botón amarillo arriba, que abre la ventana.
  if (!soloLectura) {
    return (
      <>
        <button
          type="button"
          aria-label="Observaciones del procesamiento"
          title="Anota lo que demore el trabajo"
          onClick={() => setAbierta(true)}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-amarillo bg-amarillo/30 pr-4 pl-3 text-sm font-semibold whitespace-nowrap text-neutral-900 shadow-sm transition hover:bg-amarillo/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Info className="size-4" aria-hidden />
          Observaciones
          {anotadas.length > 0 && <span className="min-w-5 rounded-full bg-white px-1.5 text-center text-xs tabular-nums">{anotadas.length}</span>}
        </button>
        <Dialog open={abierta} onOpenChange={setAbierta}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Observaciones del procesamiento</DialogTitle>
              <DialogDescription>Lo que demoró la solicitud, en la etapa en que ocurrió.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">{contenido}</div>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  return (
    <details className="group rounded-xl border bg-card text-sm" aria-label="Observaciones del procesamiento">
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold [&::-webkit-details-marker]:hidden">
        <MessageSquareWarning className="size-4 text-amber-600" aria-hidden />
        <span className="flex-1">Observaciones del procesamiento</span>
        {anotadas.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{anotadas.length}</span>}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 border-t p-4">{contenido}</div>
    </details>
  )
}
