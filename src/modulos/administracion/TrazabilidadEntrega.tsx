import { Check, Circle, X } from 'lucide-react'
import { useMemo } from 'react'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'
import type { EventoHistorial, Id, Solicitud } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'

interface Hito {
  id: string
  titulo: string
  fecha: string | undefined
  /** Quién lo hizo: el nombre, o `undefined` si no se sabe. */
  por?: string | undefined
  detalle?: string | null | undefined
  /** Solo lo ve el equipo de archivo. */
  interno?: boolean
}

const aMs = (iso: string) => new Date(iso).getTime()

function textoDuracion(desde: string, hasta: string): string {
  const minutos = Math.max(0, Math.round((aMs(hasta) - aMs(desde)) / 60000))
  const dias = Math.floor(minutos / 1440)
  if (dias >= 1) return `${dias} ${dias === 1 ? 'día' : 'días'}`
  const horas = Math.floor(minutos / 60)
  if (horas >= 1) return `${horas} ${horas === 1 ? 'hora' : 'horas'}`
  return 'menos de una hora'
}

/**
 * El recorrido de la entrega por cada etapa, con cuándo pasó y quién lo hizo. Está escrito en neutro: lo ven quien la pidió, el
 * Gestor y el equipo de archivo. Lo que es solo del equipo (devoluciones de Calidad) no se muestra a los demás.
 */
export function TrazabilidadEntrega({ solicitud, ahora }: { solicitud: Solicitud; ahora: string }) {
  const { usuarios } = useDatosComunes()
  const { rol } = useSesion()
  const interno = rol !== 'usuario' && rol !== 'gestor'
  const consulta = useConsulta(
    () => listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: solicitud.id } }),
    `trazabilidad:${solicitud.id}:${solicitud.estado}`,
  )

  const hitos = useMemo(() => {
    const eventos: EventoHistorial[] = [...(consulta.datos ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha))
    const nombre = (id: Id | null | undefined) => (id ? usuarios.find((u) => u.id === id)?.nombre : undefined)
    const primero = (...acciones: string[]) => eventos.find((e) => acciones.some((a) => normalizarTexto(e.accion).startsWith(a)))
    const fisica = solicitud.formato !== 'digital'

    const entrega = primero('creo la solicitud')
    const recibida = primero('recibio la solicitud')
    const asignada = primero('asigno la solicitud', 'reasigno la solicitud')
    const registro = primero('comenzo el registro')
    const finRegistro = primero('finalizo el registro')
    const aCalidad = primero('envio la solicitud a control de calidad', 'paso a control de calidad')
    const aDigitalizacion = primero('envio la solicitud a digitalizacion', 'paso a digitalizacion')
    const alArchivo = primero('envio la solicitud al archivo', 'paso al archivo')
    const cancelada = primero('cancelo la solicitud')
    const recoleccion = solicitud.recoleccion

    const lista: Hito[] = [
      { id: 'entrega', titulo: 'Entrega al Archivo', fecha: entrega?.fecha ?? solicitud.fechaRecepcion, por: nombre(entrega?.usuarioId) ?? nombre(solicitud.solicitanteId) ?? solicitud.solicitante },
      fisica
        ? { id: 'recibida', titulo: 'Documentación recogida', fecha: recoleccion?.fechaHora ?? recibida?.fecha, por: nombre(recoleccion?.recolectadoPorId) ?? nombre(recibida?.usuarioId), detalle: recoleccion?.observacion }
        : { id: 'recibida', titulo: 'Archivo recibió la entrega', fecha: recibida?.fecha, por: nombre(recibida?.usuarioId) },
      { id: 'asignada', titulo: 'Responsable asignado', fecha: asignada?.fecha, por: nombre(asignada?.usuarioId), detalle: nombre(solicitud.responsableId) ? `Responsable: ${nombre(solicitud.responsableId)}` : null },
      { id: 'registro', titulo: 'Inició el registro de documentos', fecha: registro?.fecha, por: nombre(registro?.usuarioId) },
      ...(finRegistro ? [{ id: 'fin', titulo: 'Finalizó el registro', fecha: finRegistro.fecha, por: nombre(finRegistro.usuarioId) }] : []),
      { id: 'calidad', titulo: 'Enviada a Control de Calidad', fecha: aCalidad?.fecha, por: nombre(aCalidad?.usuarioId) },
      ...(solicitud.devolucionDeCalidad
        ? [{ id: 'devuelta', titulo: 'Devuelta a Producción por Control de Calidad', fecha: solicitud.devolucionDeCalidad.fecha, por: nombre(solicitud.devolucionDeCalidad.porId), detalle: solicitud.devolucionDeCalidad.motivo, interno: true }]
        : []),
      { id: 'verificada', titulo: 'Verificada en Control de Calidad', fecha: solicitud.verificacionDeCalidad?.fecha, por: nombre(solicitud.verificacionDeCalidad?.porId) },
      { id: 'digitalizacion', titulo: 'Enviada a Digitalización', fecha: aDigitalizacion?.fecha, por: nombre(aDigitalizacion?.usuarioId) },
      { id: 'archivo', titulo: 'Llegó al Archivo', fecha: alArchivo?.fecha, por: nombre(alArchivo?.usuarioId) },
    ]
    const visibles = lista.filter((h) => interno || !h.interno)
    if (solicitud.estado !== 'cancelada') return visibles
    // Una cancelada no sigue: se muestra hasta donde llegó y por qué se canceló.
    return [
      ...visibles.filter((h) => h.fecha),
      { id: 'cancelada', titulo: 'Cancelada', fecha: cancelada?.fecha, por: nombre(cancelada?.usuarioId), detalle: solicitud.motivoCancelacion },
    ]
  }, [consulta.datos, solicitud, usuarios, interno])

  const entrega = hitos[0]?.fecha
  const fin = hitos.find((h) => h.id === 'archivo')?.fecha
  const cancelada = solicitud.estado === 'cancelada'

  return (
    <section aria-label="Historial de la entrega" className="space-y-3">
      <h3 className="text-sm font-semibold">Historial de la entrega</h3>
      <ol className="space-y-0">
        {hitos.map((h, i) => {
          const esCancelacion = h.id === 'cancelada'
          return (
            <li key={h.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full border-2',
                    esCancelacion ? 'border-destructive bg-destructive text-white' : h.fecha ? 'border-primary bg-primary text-primary-foreground' : 'border-muted bg-muted text-muted-foreground',
                  )}
                >
                  {esCancelacion ? <X className="size-3.5" aria-hidden /> : h.fecha ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-2.5" aria-hidden />}
                </span>
                {i < hitos.length - 1 && <span className={cn('w-0.5 flex-1', hitos[i + 1]?.fecha ? 'bg-primary' : 'bg-muted')} aria-hidden />}
              </div>
              <div className="min-w-0 pb-4">
                <p className={cn('text-sm font-medium', !h.fecha && !esCancelacion && 'text-muted-foreground')}>{h.titulo}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {h.fecha ? formatearFechaHora(h.fecha) : 'Pendiente'}
                  {h.fecha && h.por ? ` · ${h.por}` : ''}
                </p>
                {h.detalle && <p className="mt-0.5 text-xs text-muted-foreground">{h.detalle}</p>}
              </div>
            </li>
          )
        })}
      </ol>
      {!cancelada && entrega && (
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          {fin ? `Tiempo total en Archivo: ${textoDuracion(entrega, fin)}.` : `Lleva ${textoDuracion(entrega, ahora)} en Archivo.`}
        </p>
      )}
    </section>
  )
}
