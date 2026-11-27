import { MessageSquareWarning } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { esOperativo, MOTIVOS_DE_DEMORA, type Id } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { etapaDeLaSolicitud, TITULOS_DE_ETAPA, type EtapaDelPanel } from '../administracion/etapasDelFlujo'

const CAMPO = 'w-full rounded-md border bg-background px-2 text-sm'

/**
 * Las incidencias que demoraron una solicitud, anotadas en la etapa en que está: un motivo de la lista y, si hace falta, una
 * explicación. Solo se agregan; quedan en el historial y explican los tiempos de cada etapa.
 */
export function ObservacionesDeEtapa({ solicitudId, soloLectura = false }: { solicitudId: Id; soloLectura?: boolean }) {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const [motivo, setMotivo] = useState('')
  const [texto, setTexto] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)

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
      await servicios.solicitudes.anotarObservacion(solicitudId, { motivo, texto }, actor)
      toast.success('Observación anotada.')
      setMotivo('')
      setTexto('')
      setIntentado(false)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo anotar la observación.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 text-sm" aria-label="Observaciones del procesamiento">
      <h3 className="flex items-center gap-2 font-semibold">
        <MessageSquareWarning className="size-4 text-amber-600" aria-hidden />
        Observaciones del procesamiento
        {anotadas.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{anotadas.length}</span>}
      </h3>

      {anotadas.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sin observaciones. Anota aquí lo que demore el trabajo.</p>
      ) : (
        <ul className="max-h-56 space-y-2 overflow-y-auto">
          {anotadas.map((o) => (
            <li key={o.id} className="rounded-md border-l-4 border-l-amber-400 bg-amber-50 px-3 py-2 text-xs">
              <p className="font-semibold">
                {TITULOS_DE_ETAPA[o.etapa as EtapaDelPanel] ?? o.etapa} · {o.motivo}
              </p>
              {o.texto && <p className="mt-0.5 whitespace-pre-line">{o.texto}</p>}
              <p className="mt-0.5 text-muted-foreground">
                {usuarios.find((u) => u.id === o.porId)?.nombre ?? o.porId} · {formatearFechaHora(o.fecha)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {puedeAnotar && (
        <form onSubmit={anotar} noValidate className="space-y-2 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            Se anota en la etapa actual: <strong className="text-foreground">{TITULOS_DE_ETAPA[etapa]}</strong>
          </p>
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
    </section>
  )
}
