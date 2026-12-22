import { Archive, FilePlus2, FileText, HandHelping, Inbox, Layers, MapPin, Search, Truck, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { ETIQUETAS_ROL, type Documento, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { COLOR_ETAPA, ETAPAS, etapaDe, resumir } from './etapas'
import { BienvenidaDelInicio } from './InicioFlujo'

const dos = (n: number) => String(n).padStart(2, '0')

function Cifra({ titulo, valor, ayuda }: { titulo: string; valor: number; ayuda: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{dos(valor)}</p>
      <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{ayuda}</p>
    </div>
  )
}

/** «2h 15m», «1d 2h»: lo que lleva desde su último movimiento. */
function transcurrido(desde: string | undefined): string {
  if (!desde) return '—'
  const minutos = Math.max(0, Math.floor((Date.now() - new Date(desde).getTime()) / 60000))
  if (!Number.isFinite(minutos)) return '—'
  const dias = Math.floor(minutos / 1440)
  const horas = Math.floor((minutos % 1440) / 60)
  return dias > 0 ? `${dias}d ${horas}h` : `${horas}h ${minutos % 60}m`
}

const ETAPAS_DEL_AUXILIAR = [
  { id: 'recoleccion', titulo: 'Recolección', icono: Truck, tono: 'text-orange-600' },
  { id: 'ingreso', titulo: 'Ingreso', icono: Inbox, tono: 'text-sky-700' },
  { id: 'procesamiento', titulo: 'Producción', icono: Layers, tono: 'text-teal-600' },
  { id: 'digitalizacion', titulo: 'Digitalización', icono: ScanLine, tono: 'text-sky-600' },
  { id: 'archivo', titulo: 'Archivo Intermedio', icono: Archive, tono: 'text-primary' },
] as const

/**
 * Inicio del Auxiliar: lo suyo y lo que le toca preparar: recolecciones pendientes, los expedientes que tiene asignados, las
 * etapas con trabajo y los préstamos por despachar.
 */
export function InicioAuxiliar() {
  const { usuario, rol } = useSesion()
  const { gerencias, usuarios } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, prestamos, historial] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
      listarTodo(servicios.documentos),
      listarTodo(servicios.prestamos),
      listarTodo(servicios.historial),
    ])
    const ultimo = new Map<string, string>()
    for (const e of historial) if (e.entidad === 'solicitud' || e.entidad === 'documento') if ((ultimo.get(e.entidadId) ?? '') < e.fecha) ultimo.set(e.entidadId, e.fecha)
    return { solicitudes, documentos, prestamos, ultimo }
  }, `inicio-auxiliar:${usuario.id}`)

  const primerNombre = usuario.nombre.split(' ')[0]

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol={ETIQUETAS_ROL[rol]}
        descripcion="Resumen de recolecciones físicas pendientes, expedientes asignados a su bandeja y preparación de préstamos."
        etiquetaSuperior="Operación de Archivo · Auxiliar"
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nuevo-documento' })}>
                <FilePlus2 aria-hidden />
                Catalogar Documento
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'operaciones' })}>
                <Layers aria-hidden />
                Ir a Operaciones
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'busqueda-repositorio' })}>
                <Search aria-hidden />
                Buscar
              </Link>
            </Button>
          </>
        }
      />

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ solicitudes, documentos, prestamos, ultimo }) => {
          const resumen = resumir(solicitudes, documentos)
          const activas = solicitudes.filter((s) => s.estado !== 'completada' && s.estado !== 'cancelada')
          const recolecciones = solicitudes.filter((s) => etapaDe(s, resumen.enCalidad) === 'recoleccion')
          const mias = activas.filter((s) => s.responsableId === usuario.id)
          const enEscaneo = documentos.filter((d) => d.estado === 'en_digitalizacion' && d.formato === 'fisico').length
          const porDespachar = prestamos.filter((p) => p.estado === 'por_atender' || p.estado === 'preparando')
          // La bandeja: los documentos que tiene a su cargo y que todavía no llegaron al archivo.
          const solicitudDe = (d: Documento): Solicitud | undefined => solicitudes.find((s) => s.id === d.solicitudId)
          const bandeja = documentos.filter((d) => {
            const s = solicitudDe(d)
            return s && d.estado !== 'publicado' && s.estado !== 'cancelada' && (d.responsableDeEtapaId ?? s.responsableId) === usuario.id
          })
          const maximo = Math.max(1, ...ETAPAS_DEL_AUXILIAR.map((e) => resumen.porEtapa[e.id]))
          return (
            <>
              <section aria-label="Mis números" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Cifra titulo="Pendientes de Recolección" valor={recolecciones.length} ayuda="Solicitudes físicas por retirar en estación" />
                <Cifra titulo="Asignados a Mí" valor={mias.length} ayuda={`Expedientes activos de ${primerNombre}`} />
                <Cifra titulo="En Digitalización" valor={enEscaneo} ayuda="Documentos físicos en escaneo OCR" />
                <Cifra titulo="Préstamos por Despachar" valor={porDespachar.length} ayuda="Solicitudes físicas pendientes de entrega" />
              </section>

              <section aria-label="Etapas operativas activas" className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">Etapas Operativas Activas</h2>
                    <p className="text-sm text-muted-foreground">Haga clic en una etapa para abrir directamente su cola de trabajo en Operaciones.</p>
                  </div>
                  <Link to={rutaDe({ pantallaId: 'operaciones' })} className="text-sm font-medium text-primary hover:underline">
                    Ver todas →
                  </Link>
                </div>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {ETAPAS_DEL_AUXILIAR.map(({ id, titulo, icono: Icono, tono }) => (
                    <li key={id}>
                      <Link to={rutaDe({ pantallaId: 'operaciones', filtros: { etapa: id } })} className="block rounded-lg border p-4 transition-colors hover:border-primary/60 hover:bg-muted/20">
                        <span className={`flex items-center gap-2 text-sm font-medium ${tono}`}>
                          <Icono className="size-4" aria-hidden />
                          {titulo}
                        </span>
                        <span className="mt-3 flex items-baseline justify-between">
                          <span className="font-mono text-2xl font-semibold tabular-nums">{dos(resumen.porEtapa[id])}</span>
                          <span className="text-xs text-muted-foreground">activas</span>
                        </span>
                        <span className="mt-3 block h-1 rounded-full bg-muted" aria-hidden>
                          <span className="block h-full rounded-full bg-primary/60" style={{ width: `${resumen.porEtapa[id] === 0 ? 0 : Math.max(12, (resumen.porEtapa[id] / maximo) * 100)}%` }} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="grid gap-4 lg:grid-cols-3">
                <section aria-label="Mi bandeja de trabajo" className="min-h-[24rem] overflow-hidden rounded-xl border bg-card lg:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-2 p-5 pb-3">
                    <div>
                      <h2 className="text-lg font-semibold">Mi Bandeja de Trabajo</h2>
                      <p className="text-sm text-muted-foreground">Documentos activos asignados actualmente a {usuario.nombre}.</p>
                    </div>
                    <Link to={rutaDe({ pantallaId: 'operaciones' })} className="text-sm font-medium text-primary hover:underline">
                      Abrir Seguimiento
                    </Link>
                  </div>
                  {bandeja.length === 0 ? (
                    <p className="border-t px-5 py-12 text-center text-sm text-muted-foreground">No tiene documentos asignados por ahora.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                            {['Cód. Solicitud', 'Documento', 'Origen', 'Etapa', 'Tiempo'].map((t) => (
                              <th key={t} scope="col" className="px-5 py-2.5">
                                {t}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {bandeja.slice(0, 8).map((d) => {
                            const s = solicitudDe(d)!
                            const etapa = ETAPAS.find((e) => e.id === etapaDe(s, resumen.enCalidad))
                            const Icono = etapa?.icono
                            return (
                              <tr key={d.id} className="border-b last:border-0">
                                <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                                <td className="min-w-56 px-5 py-3">
                                  <span className="block max-w-72 truncate font-medium">{d.titulo}</span>
                                  <span className="text-xs text-muted-foreground">
                                    {d.codigoBarras} · {rutaGerencia(d.gerenciaId, gerencias)}
                                  </span>
                                </td>
                                <td className="px-5 py-3">
                                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${COLOR_ORIGEN[s.formato]}`}>
                                    <FileText className="size-3.5" aria-hidden />
                                    {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                                  </span>
                                </td>
                                <td className="px-5 py-3">
                                  <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'}`}>
                                    {Icono && <Icono className="size-4" aria-hidden />}
                                    {etapa ? etapa.titulo.slice(4) : '—'}
                                  </span>
                                </td>
                                <td className="px-5 py-3 font-mono text-xs whitespace-nowrap">{transcurrido(ultimo.get(d.id) ?? ultimo.get(s.id))}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <div className="space-y-4">
                  <section aria-label="Recolecciones pendientes" className="overflow-hidden rounded-xl border bg-card">
                    <div className="flex items-center justify-between gap-3 border-b p-5">
                      <h2 className="flex items-center gap-2 text-lg font-semibold">
                        <MapPin className="size-5 text-red-600" aria-hidden />
                        Recolecciones Pendientes
                      </h2>
                      <span className="flex items-center gap-3">
                        <Link to={rutaDe({ pantallaId: 'operaciones', filtros: { etapa: 'recoleccion' } })} className="text-xs font-medium text-primary hover:underline">
                          Ir a Recolección
                        </Link>
                      </span>
                    </div>
                    {recolecciones.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-muted-foreground">No hay recolecciones pendientes.</p>
                    ) : (
                      <ul className="space-y-3 p-4">
                        {recolecciones.slice(0, 4).map((s) => (
                          <li key={s.id} className="rounded-lg border p-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-red-700">{s.codigoGenerico}</span>
                              <span className="font-mono text-[11px] text-muted-foreground">{rutaGerencia(s.gerenciaId, gerencias)}</span>
                            </div>
                            <p className="mt-1 font-medium">{s.observaciones || `${s.cantidadDocumentos} documentos`}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Estación: {s.ubicacionTemporal ?? '—'} · {s.solicitante}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section aria-label="Préstamos por despachar" className="overflow-hidden rounded-xl border bg-card">
                    <div className="flex items-center justify-between gap-3 border-b p-5">
                      <h2 className="flex items-center gap-2 text-lg font-semibold">
                        <HandHelping className="size-5 text-primary" aria-hidden />
                        Préstamos por Despachar
                      </h2>
                      <Link to={rutaDe({ pantallaId: 'prestamos' })} className="text-xs font-medium text-primary hover:underline">
                        Ir a Préstamos
                      </Link>
                    </div>
                    {porDespachar.length === 0 ? (
                      <p className="px-5 py-8 text-center text-sm text-muted-foreground">No hay préstamos por despachar.</p>
                    ) : (
                      <ul className="space-y-3 p-4">
                        {porDespachar.slice(0, 4).map((p) => {
                          const primero = documentos.find((d) => d.id === p.items[0]?.documentoId)
                          return (
                            <li key={p.id} className="rounded-lg border p-3 text-sm">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-semibold">{p.codigo}</span>
                                <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">{p.estado === 'preparando' ? 'Preparando' : 'Solicitado'}</span>
                              </div>
                              <p className="mt-1 font-medium">
                                {primero?.titulo ?? 'Documento'}
                                {p.items.length > 1 ? ` (+${p.items.length - 1} más)` : ''}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {usuarios.find((u) => u.id === p.solicitanteId)?.nombre ?? 'Solicitante'}
                                {primero ? ` (${rutaGerencia(primero.gerenciaId, gerencias)})` : ''}
                              </p>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </>
          )
        }}
      </EstadoBloque>
    </div>
  )
}
