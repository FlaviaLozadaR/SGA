import { Check, Circle } from 'lucide-react'
import { useMemo } from 'react'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'
import type { EventoHistorial, Solicitud } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'

/** Los cuatro hitos que ve quien entrega: cuándo entregó y cuándo Archivo recibió, empezó y terminó de procesar. */
const HITOS = [
  { id: 'entrego', titulo: 'Entregaste al Archivo', accion: 'creo la solicitud' },
  { id: 'recibio', titulo: 'Archivo recibió la entrega', accion: 'recibio la solicitud' },
  { id: 'inicio', titulo: 'Inició el procesamiento', accion: 'comenzo el registro' },
  { id: 'concluyo', titulo: 'Concluyó el procesamiento', accion: 'finalizo el registro' },
] as const

const aMs = (iso: string) => new Date(iso).getTime()

function textoDuracion(desde: string, hasta: string): string {
  const minutos = Math.max(0, Math.round((aMs(hasta) - aMs(desde)) / 60000))
  const dias = Math.floor(minutos / 1440)
  if (dias >= 1) return `${dias} ${dias === 1 ? 'día' : 'días'}`
  const horas = Math.floor(minutos / 60)
  if (horas >= 1) return `${horas} ${horas === 1 ? 'hora' : 'horas'}`
  return 'menos de una hora'
}

export function TrazabilidadEntrega({ solicitud, ahora }: { solicitud: Solicitud; ahora: string }) {
  const consulta = useConsulta(
    () => listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: solicitud.id } }),
    `trazabilidad:${solicitud.id}:${solicitud.estado}`,
  )

  const fechas = useMemo(() => {
    const eventos: EventoHistorial[] = consulta.datos ?? []
    const primera = (accion: string) =>
      eventos
        .filter((e) => normalizarTexto(e.accion).startsWith(accion))
        .map((e) => e.fecha)
        .sort()[0]
    return HITOS.map((h) => ({ ...h, fecha: primera(h.accion) ?? (h.id === 'entrego' ? solicitud.fechaRecepcion : undefined) }))
  }, [consulta.datos, solicitud.fechaRecepcion])

  const entrega = fechas[0]?.fecha
  const fin = fechas[3]?.fecha
  const cancelada = solicitud.estado === 'cancelada'

  return (
    <section aria-label="Historial de la entrega" className="space-y-3">
      <h3 className="text-sm font-semibold">Historial de la entrega</h3>
      <ol className="space-y-0">
        {fechas.map((h, i) => (
          <li key={h.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn('grid size-6 place-items-center rounded-full border-2', h.fecha ? 'border-primary bg-primary text-primary-foreground' : 'border-muted bg-muted text-muted-foreground')}>
                {h.fecha ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-2.5" aria-hidden />}
              </span>
              {i < fechas.length - 1 && <span className={cn('w-0.5 flex-1', fechas[i + 1]?.fecha ? 'bg-primary' : 'bg-muted')} aria-hidden />}
            </div>
            <div className="pb-4">
              <p className={cn('text-sm font-medium', !h.fecha && 'text-muted-foreground')}>{h.titulo}</p>
              <p className="font-mono text-xs text-muted-foreground">{h.fecha ? formatearFechaHora(h.fecha) : 'Pendiente'}</p>
            </div>
          </li>
        ))}
      </ol>
      {cancelada ? (
        <p className="text-xs text-muted-foreground">Esta entrega fue cancelada.</p>
      ) : (
        entrega && (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            {fin ? `Tiempo total en Archivo: ${textoDuracion(entrega, fin)}.` : `Lleva ${textoDuracion(entrega, ahora)} en Archivo.`}
          </p>
        )
      )}
    </section>
  )
}
