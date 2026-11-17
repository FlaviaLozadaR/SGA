import { FileText, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { requiereUbicacion, type Solicitud } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes } from '@/modelo/permisos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ETAPAS, dos } from '../inicio/etapas'
import { contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido, type PestanaDeOperaciones } from './operaciones'
import { useSearchParams } from 'react-router-dom'
import { DialogoAccion } from '../solicitudes/DialogoAccion'
import type { PeticionAccion } from '../solicitudes/tipos'

const PESTANAS: { id: PestanaDeOperaciones; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  ...ETAPAS.map((e) => ({ id: e.id as PestanaDeOperaciones, etiqueta: e.titulo.slice(4) })),
]
/** Cada cuánto se vuelve a leer la lista, para que el seguimiento se mantenga al día sin recargar. */
const REFRESCO_MS = 30_000

/**
 * «Operaciones y seguimiento»: todas las solicitudes activas y sus documentos por etapa, con quién es el responsable y cuánto
 * llevan así. El responsable se puede cambiar desde aquí mientras la solicitud no haya cerrado su registro.
 */
export function PantallaOperaciones() {
  const actor = useActor()
  const { gerencias, usuarios, tiposDocumentales } = useDatosComunes()
  const [parametros, setParametros] = useSearchParams()
  const [texto, setTexto] = useState('')
  // Una solicitud que llegó sin vagón: se pide el vagón (recibir) y después se asigna a quien se eligió.
  const [recibiendo, setRecibiendo] = useState<{ peticion: PeticionAccion; responsableId: string } | null>(null)
  const pestanaPedida = parametros.get('etapa')
  const pestana: PestanaDeOperaciones = PESTANAS.some((p) => p.id === pestanaPedida) ? (pestanaPedida as PestanaDeOperaciones) : 'todas'

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, historial] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos), listarTodo(servicios.historial)])
    return filasDeOperaciones(solicitudes, documentos, historial)
  }, 'operaciones')
  const { reintentar } = consulta
  useEffect(() => {
    const reloj = window.setInterval(reintentar, REFRESCO_MS)
    return () => window.clearInterval(reloj)
  }, [reintentar])

  const equipo = useMemo(() => usuarios.filter((u) => u.activo && u.roles.some(esOperativo)), [usuarios])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')
  const filas = consulta.datos ?? []
  const cuenta = useMemo(() => contarPorEtapa(filas), [filas])
  const visibles = useMemo(() => filtrarOperaciones(filas, pestana, texto, (id) => (id ? nombreDe(id) : '')), [filas, pestana, texto, usuarios]) // eslint-disable-line react-hooks/exhaustive-deps
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'

  function elegirPestana(id: PestanaDeOperaciones) {
    setParametros(id === 'todas' ? {} : { etapa: id }, { replace: true })
  }

  async function asignar(solicitudId: string, responsableId: string) {
    try {
      await servicios.solicitudes.asignar([solicitudId], responsableId, actor)
      toast.success('Responsable cambiado.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el responsable.')
    }
    reintentar()
  }

  /** Elegir responsable: si la solicitud solo está enviada, primero se recibe (pidiendo el vagón si falta) y luego se asigna. */
  async function elegirResponsable(solicitud: Solicitud, responsableId: string) {
    if (solicitud.estado !== 'enviada') return asignar(solicitud.id, responsableId)
    if (requiereUbicacion(solicitud.formato) && !solicitud.ubicacionTemporal) {
      setRecibiendo({ peticion: { accion: 'recibir', solicitudes: [solicitud] }, responsableId })
      return
    }
    try {
      await servicios.solicitudes.recibir([solicitud.id], { ubicacionTemporal: solicitud.ubicacionTemporal }, actor)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo recibir la solicitud.')
      reintentar()
      return
    }
    await asignar(solicitud.id, responsableId)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Operaciones y seguimiento en tiempo real
          </h1>
          <p className="text-sm text-muted-foreground">Vista general en lista de todas las solicitudes activas por etapa y supervisor responsable.</p>
        </div>
        <div className="relative w-full max-w-xs" role="search">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Filtrar" placeholder="Filtrar por código o responsable…" className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
      </div>

      <div role="tablist" aria-label="Etapa" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {PESTANAS.map(({ id, etiqueta }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            onClick={() => elegirPestana(id)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {etiqueta}
            {consulta.datos && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{cuenta[id]}</span>}
          </button>
        ))}
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Operaciones">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. ingreso', 'Cód. documento', 'Solicitud / tipo', 'Origen / estación', 'Gerencia propietaria', 'Etapa', 'Responsable', 'Tiempo'].map((t) => (
                      <th key={t} scope="col" className={`px-4 py-2.5 ${t === 'Tiempo' ? 'text-right' : ''}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => {
                    const etapa = ETAPAS.find((e) => e.id === f.etapa)!
                    const Icono = etapa.icono
                    const reasignable = puedeAsignarSolicitudes(actor.rol, actor.esReemplazo) && (ESTADOS_ASIGNABLES_DESDE_OPERACIONES as readonly string[]).includes(f.solicitud.estado)
                    const tiempo = f.etapa === 'archivo' ? 'Completado' : formatearTranscurrido(f.desde)
                    return (
                      <tr key={f.id} className="border-b last:border-0">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{f.solicitud.codigoGenerico}</td>
                        <td className="px-4 py-3 font-mono text-xs">{f.documento?.codigoBarras ?? '—'}</td>
                        <td className="min-w-56 px-4 py-3">
                          <span className="block font-medium">{f.documento?.titulo ?? f.solicitud.tipoDocumentalIds.map((id) => tipoDe(id)).join(', ')}</span>
                          <span className="text-xs text-muted-foreground">{f.documento ? tipoDe(f.documento.tipoDocumentalId) : `Solicita: ${f.solicitud.solicitante}`}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <FileText className="size-4" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[f.solicitud.formato]}
                          </span>
                          {f.solicitud.ubicacionTemporal && <span className="block text-xs text-muted-foreground">{f.solicitud.ubicacionTemporal}</span>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{rutaGerencia(f.solicitud.gerenciaId, gerencias)}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                            <Icono className="size-4" aria-hidden />
                            {etapa.titulo.slice(4)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {reasignable ? (
                            <select
                              aria-label={`Responsable de ${f.solicitud.codigoGenerico}`}
                              className="h-9 w-56 max-w-full rounded-md border bg-background px-2 text-sm"
                              value={f.solicitud.responsableId ?? ''}
                              onChange={(e) => void elegirResponsable(f.solicitud, e.target.value)}
                            >
                              {!f.solicitud.responsableId && (
                                <option value="" disabled>
                                  Pendiente de asignar
                                </option>
                              )}
                              {equipo.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.nombre}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span>{nombreDe(f.solicitud.responsableId)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-muted-foreground">{tiempo ?? '—'}</td>
                      </tr>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                        No hay nada en esta etapa con ese filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {recibiendo && (
              <DialogoAccion
                peticion={recibiendo.peticion}
                alCerrar={() => setRecibiendo(null)}
                alTerminar={() => {
                  const { peticion, responsableId } = recibiendo
                  setRecibiendo(null)
                  // Ya se recibió con su vagón: ahora se le asigna a quien se eligió.
                  void asignar(peticion.solicitudes[0]!.id, responsableId)
                }}
              />
            )}
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {dos(visibles.length)} {visibles.length === 1 ? 'fila' : 'filas'} · Se actualiza solo cada 30 segundos. El tiempo cuenta desde el último cambio registrado.
            </p>
          </section>
        )}
      </EstadoBloque>
    </div>
  )
}
