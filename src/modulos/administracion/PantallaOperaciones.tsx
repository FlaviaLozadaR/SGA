import { Building2, CalendarDays, ChevronDown, ChevronRight, FileText, ScrollText, MapPin, Package, Search, User } from 'lucide-react'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { textoSinResponsable, cajasDelDocumento, motivoNoPuedeRegistrarEn, type Documento, type Solicitud, puedeEnCajas } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes } from '@/modelo/permisos'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ETAPAS, dos } from '../inicio/etapas'
import { agruparPorSolicitud, contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, eventoDeRecoleccion, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido, transicionesDeEtapa, type FilaDeOperaciones, type PestanaDeOperaciones } from './operaciones'
import { Link, useSearchParams } from 'react-router-dom'
import { paginarEntrega } from '../documentos/entrega'
import { ObservacionesDeEtapa } from '../solicitudes/ObservacionesDeEtapa'
import { resumirHistorial, type LineaDeHistorial } from './historialResumido'
import { etapaDelDocumento } from './repositorio'
import { ArchivoIntermedioPorCaja } from '../cajas/ArchivoIntermedioPorCaja'
import { ArchivoIntermedioPorDocumento } from '../cajas/ArchivoIntermedioPorDocumento'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { DialogoRecoleccion } from './DialogoRecoleccion'

/** En Operaciones la última etapa se llama «Archivo Intermedio»: de ahí salen a Archivo Final. */
const tituloDeEtapa = (e: { id: string; titulo: string }) => (e.id === 'archivo' ? 'Archivo Intermedio' : e.titulo.slice(4))

const PESTANAS: { id: PestanaDeOperaciones; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  ...ETAPAS.map((e) => ({ id: e.id as PestanaDeOperaciones, etiqueta: tituloDeEtapa(e) })),
]
/** Cada cuánto se vuelve a leer la lista, para que el seguimiento se mantenga al día sin recargar. */
const REFRESCO_MS = 30_000
const POR_PAGINA = 15

/**
 * «Operaciones y seguimiento»: todas las solicitudes activas y sus documentos por etapa, con quién es el responsable y cuánto
 * llevan así. El responsable se puede cambiar desde aquí mientras la solicitud no haya cerrado su registro.
 */
export function PantallaOperaciones() {
  const actor = useActor()
  const { gerencias, usuarios, tiposDocumentales } = useDatosComunes()
  const [parametros, setParametros] = useSearchParams()
  const [texto, setTexto] = useState('')
  const [recogiendo, setRecogiendo] = useState<Solicitud | null>(null)
  const [logAbierto, setLogAbierto] = useState<(FilaDeOperaciones & { variosDocumentos?: boolean }) | null>(null)
  // Las solicitudes con sus documentos a la vista.
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set())
  const vista = parametros.get('vista') === 'caja' ? 'caja' : 'documento'
  // Lo marcado en Archivo Intermedio se conserva al pasar de Vista Documento a Vista Caja y al revés.
  const [marcadosAI, setMarcadosAI] = useState<ReadonlySet<string>>(new Set())
  // Junto a «Organizar cajas»: ahí ponen las dos vistas el aviso y el botón de enviar a Archivo Final.
  const [lugarDeEnvio, setLugarDeEnvio] = useState<HTMLDivElement | null>(null)
  const pestanaPedida = parametros.get('etapa')
  const pestana: PestanaDeOperaciones = PESTANAS.some((p) => p.id === pestanaPedida) ? (pestanaPedida as PestanaDeOperaciones) : 'todas'

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, historial] = await Promise.all([
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.documentos),
      listarTodo(servicios.historial),
    ])
    // Solicitudes de las que ya pasó una parte al Archivo y todavía queda algo en Digitalización.
    const parciales = new Map<string, string>()
    for (const s of solicitudes) {
      if (s.estado !== 'en_digitalizacion') continue
      const suyos = documentos.filter((d) => d.solicitudId === s.id && d.estado !== 'anulado')
      const pasaron = suyos.filter((d) => d.estado === 'publicado').length
      if (pasaron > 0) parciales.set(s.id, `${pasaron} de ${suyos.length} ya en Archivo`)
    }
    return { filas: filasDeOperaciones(solicitudes, documentos, historial), parciales }
  }, 'operaciones')
  const { reintentar } = consulta
  useEffect(() => {
    const reloj = window.setInterval(reintentar, REFRESCO_MS)
    return () => window.clearInterval(reloj)
  }, [reintentar])

  /** Una solicitud que todavía no tiene documentos, en la que esta persona puede registrar. */
  const sePuedeRegistrar = (f: FilaDeOperaciones) => !f.documento && motivoNoPuedeRegistrarEn(f.solicitud, actor) === null
  const equipo = useMemo(() => usuarios.filter((u) => u.activo && u.roles.some(esOperativo)), [usuarios])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')
  const filas = consulta.datos?.filas ?? []
  // Hasta Digitalización se sigue por solicitud; en Archivo Intermedio, por documento o por caja.
  const cuenta = useMemo(() => contarPorEtapa(agruparPorSolicitud(filas).map((g) => g.filas[0]!)), [filas])
  const visibles = useMemo(() => filtrarOperaciones(filas, pestana, texto, (id) => (id ? nombreDe(id) : '')), [filas, pestana, texto, usuarios]) // eslint-disable-line react-hooks/exhaustive-deps
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'
  const grupos = useMemo(() => agruparPorSolicitud(visibles), [visibles])
  const [paginaPedida, setPagina] = useState(1)
  // Al cambiar de pestaña o de búsqueda se vuelve a la primera.
  useEffect(() => setPagina(1), [pestana, texto])
  const { filas: gruposDeLaPagina, pagina, totalPaginas } = paginarEntrega(grupos, paginaPedida, POR_PAGINA)
  const descripcionDe = (s: Solicitud) => s.observaciones?.trim() || s.tipoDocumentalIds.map((id) => tipoDe(id)).join(', ') || 'Sin descripción'
  // Se dice de dónde se viene, para que el documento tenga cómo volver a esta misma pestaña.
  const abrir = (solicitudId: string, documentoId?: string) =>
    rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: solicitudId, ...(documentoId ? { documento: documentoId } : {}), desde: 'operaciones', ...(pestana === 'todas' ? {} : { pestana }) } })
  const rutaDeDocumento = (f: FilaDeOperaciones) => abrir(f.solicitud.id, f.documento!.id)
  function alternarAbierta(id: string) {
    setAbiertas((actuales) => {
      const siguiente = new Set(actuales)
      if (siguiente.has(id)) siguiente.delete(id)
      else siguiente.add(id)
      return siguiente
    })
  }

  function elegirPestana(id: PestanaDeOperaciones) {
    setMarcadosAI(new Set())
    setParametros(id === 'todas' ? {} : { etapa: id }, { replace: true })
  }

  async function asignar(solicitudId: string, responsableId: string) {
    try {
      await servicios.solicitudes.asignarDesdeOperaciones([solicitudId], responsableId, actor)
      toast.success('Responsable cambiado.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el responsable.')
    }
    reintentar()
  }

  /** Elegir responsable: lo asigna el Supervisor, sin recibir la solicitud todavía (la física sigue en Recolección). */
  function elegirResponsable(solicitud: Solicitud, responsableId: string) {
    return asignar(solicitud.id, responsableId)
  }

  /** La única etapa que se cambia a mano es Recolección → Ingreso: se recibe la solicitud. */
  function elegirEtapa(fila: FilaDeOperaciones, destino: string) {
    if (!transicionesDeEtapa(fila, actor).some((opcion) => opcion.destino === destino)) return
    setRecogiendo(fila.solicitud)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Operaciones y seguimiento en tiempo real
          </h1>
          <p className="text-sm text-muted-foreground">Sigue cada solicitud por etapa. Solo se cambia a mano Recolección → Ingreso; el Supervisor asigna al responsable.</p>
        </div>
        <div className="relative w-full max-w-xs" role="search">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Filtrar" placeholder={pestana === 'archivo' ? 'Buscar solicitud, documento o caja…' : 'Filtrar por código o responsable…'} className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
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
          <>
          {pestana === 'archivo' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Vista de la tabla" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
                  {(
                    [
                      ['documento', 'Vista Documento', FileText],
                      ['caja', 'Vista Caja', Package],
                    ] as const
                  ).map(([id, titulo, Icono]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={vista === id}
                      onClick={() => setParametros({ etapa: 'archivo', ...(id === 'caja' ? { vista: id } : {}) }, { replace: true })}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${vista === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <Icono className="size-4" aria-hidden />
                      {titulo}
                    </button>
                  ))}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
                <div ref={setLugarDeEnvio} className="contents" />
                {puedeEnCajas('modificar', actor.rol, actor.esReemplazo) && (
                  <Link
                    to="/cajas"
                    state={{ marcados: [...marcadosAI] }}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-amarillo bg-amarillo/30 pr-3 pl-4 text-sm font-semibold whitespace-nowrap text-neutral-900 shadow-sm transition hover:bg-amarillo/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <Package className="size-4" aria-hidden />
                    Organizar cajas
                    {marcadosAI.size > 0 && <span className="min-w-5 rounded-full bg-white/70 px-1.5 text-center text-xs tabular-nums">{marcadosAI.size}</span>}
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                )}
                </div>
              </div>
              {vista === 'caja' ? (
                <ArchivoIntermedioPorCaja texto={texto} alCambiar={reintentar} soloEnvio lugarDeEnvio={lugarDeEnvio} seleccionCompartida={{ marcados: marcadosAI, alMarcar: setMarcadosAI }} />
              ) : (
                <ArchivoIntermedioPorDocumento
                  lugarDeEnvio={lugarDeEnvio}
                  texto={texto}
                  alCambiar={reintentar}
                  seleccionCompartida={{ marcados: marcadosAI, alMarcar: setMarcadosAI }}
                  alVerLogDeSolicitud={(solicitudId) => {
                    const fila = filas.find((f) => f.solicitud.id === solicitudId && f.etapa === 'archivo')
                    if (fila) setLogAbierto({ ...fila, variosDocumentos: true })
                  }}
                />
              )}
            </div>
          ) : (
          <section className="rounded-xl border bg-card" aria-label="Operaciones">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. ingreso', 'Cód. documento', 'Solicitud / tipo', 'Origen / estación', 'Gerencia propietaria', 'Etapa', 'Responsable', 'Tiempo', 'Log'].map((t) => (
                      <th key={t} scope="col" className={`px-4 py-2.5 ${t === 'Tiempo' ? 'text-right' : ''}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gruposDeLaPagina.map((g) => {
                    const f = g.filas[0]!
                    const varios = g.filas.length > 1
                    const abierta = abiertas.has(g.id)
                    const etapa = ETAPAS.find((e) => e.id === f.etapa)!
                    const reasignable = puedeAsignarSolicitudes(actor.rol, actor.esReemplazo) && (ESTADOS_ASIGNABLES_DESDE_OPERACIONES as readonly string[]).includes(f.solicitud.estado)
                    const tiempo = f.etapa === 'archivo' ? 'Completado' : formatearTranscurrido(g.desde)
                    const transiciones = transicionesDeEtapa(f, actor)
                    return (
                      <Fragment key={g.id}>
                      <tr className="border-b last:border-0">
                        <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap text-primary">
                          {sePuedeRegistrar(f) || f.documento ? (
                            <Link to={abrir(f.solicitud.id)} className="underline-offset-2 hover:underline" title={f.documento ? 'Abrir la solicitud completa' : 'Registrar el documento de esta solicitud'}>
                              {f.solicitud.codigoGenerico}
                            </Link>
                          ) : (
                            f.solicitud.codigoGenerico
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {varios ? (
                            <button type="button" aria-expanded={abierta} onClick={() => alternarAbierta(g.id)} className="inline-flex items-center gap-1 font-sans text-xs font-semibold whitespace-nowrap text-primary hover:underline">
                              <ChevronRight className={`size-3.5 transition-transform ${abierta ? 'rotate-90' : ''}`} aria-hidden />
                              {g.filas.length} documentos
                            </button>
                          ) : f.documento ? (
                            <Link
                              to={abrir(f.solicitud.id, f.documento.id)}
                              className="font-semibold text-primary underline-offset-2 hover:underline"
                              title="Abrir el documento"
                            >
                              {f.documento.codigoDocumento ?? f.documento.codigoBarras}
                            </Link>
                          ) : sePuedeRegistrar(f) ? (
                            <Link to={abrir(f.solicitud.id)} className="font-sans font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline">
                              Registrar documento
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="min-w-56 px-4 py-3">
                          <span className="block font-medium">{varios ? descripcionDe(f.solicitud) : (f.documento?.titulo ?? f.solicitud.tipoDocumentalIds.map((id) => tipoDe(id)).join(', '))}</span>
                          <span className="text-xs text-muted-foreground">
                            {f.documento && !varios ? tipoDe(f.documento.tipoDocumentalId) : `Solicita: ${f.solicitud.solicitante}`}
                            {g.etapa === 'calidad' && f.solicitud.estado === 'en_calidad' ? (f.solicitud.verificacionDeCalidad ? ' · Verificada' : ' · Sin verificar') : ''}
                            {f.documento && f.etapa === 'archivo' && f.solicitud.formato === 'fisico' ? ` · ${detalleDeArchivo(f.documento)}` : ''}
                          </span>
                          {consulta.datos?.parciales.has(f.solicitud.id) && (
                            <span className="mt-0.5 block text-xs font-medium text-azul-oscuro">{consulta.datos.parciales.get(f.solicitud.id)}</span>
                          )}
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
                          {transiciones.length === 0 ? (
                            <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${etapa.tono}`} title={ayudaEtapaSinCambio(f)}>
                              <etapa.icono className="size-4 shrink-0" aria-hidden />
                              {tituloDeEtapa(etapa)}
                            </span>
                          ) : (
                          <select
                            aria-label={`Cambiar etapa de ${f.solicitud.codigoGenerico}${f.documento ? `, documento ${f.documento.codigoBarras}` : ''}`}
                            className={`h-9 w-44 max-w-full rounded-md border bg-background px-2 text-sm font-medium ${etapa.tono}`}
                            value={f.etapa}
                            title={transiciones.length > 0 ? 'Recibir la solicitud: pasa de Recolección a Ingreso.' : ayudaEtapaSinCambio(f)}
                            onChange={(e) => elegirEtapa(f, e.target.value)}
                          >
                            <option value={f.etapa}>{etapa.titulo.slice(4)}</option>
                            {transiciones.map((transicion) => {
                              const siguiente = ETAPAS.find((item) => item.id === transicion.destino)
                              return (
                                <option key={transicion.destino} value={transicion.destino}>
                                  {siguiente?.titulo.slice(4) ?? transicion.destino}
                                </option>
                              )
                            })}
                          </select>
                          )}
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
                            <span>{f.solicitud.responsableId ? nombreDe(f.solicitud.responsableId) : textoSinResponsable(f.solicitud)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-muted-foreground">{tiempo ?? '—'}</td>
                        <td className="px-4 py-3 text-center">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Ver log de ${f.solicitud.codigoGenerico}`} onClick={() => setLogAbierto({ ...f, variosDocumentos: varios })}>
                            <ScrollText className="size-4" aria-hidden />
                          </Button>
                        </td>
                      </tr>
                      {varios && abierta && (
                        <tr className="border-b bg-muted/30">
                          <td colSpan={10} className="px-4 py-2">
                            <ul className="divide-y rounded-lg border bg-card" aria-label={`Documentos de ${f.solicitud.codigoGenerico}`}>
                              {g.filas.map((x) => (
                                <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                                  <Link to={rutaDeDocumento(x)} className="font-mono text-xs font-semibold text-primary underline-offset-2 hover:underline" title="Abrir el documento">
                                    {x.documento!.codigoDocumento ?? x.documento!.codigoBarras}
                                  </Link>
                                  <span className="min-w-0 flex-1 truncate">{x.documento!.titulo}</span>
                                  <span className="text-xs text-muted-foreground">{tipoDe(x.documento!.tipoDocumentalId)}</span>
                                </li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                        No hay nada en esta etapa con ese filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {recogiendo && <DialogoRecoleccion solicitud={recogiendo} equipo={equipo} actor={actor} alCerrar={() => setRecogiendo(null)} alTerminar={reintentar} />}
            {totalPaginas > 1 && (
              <nav className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm" aria-label="Páginas">
                <span className="text-muted-foreground">
                  Página {pagina} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                    Anterior
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>
                    Siguiente
                  </Button>
                </div>
              </nav>
            )}
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {dos(grupos.length)} {grupos.length === 1 ? 'fila' : 'filas'} · Se actualiza solo cada 30 segundos. El tiempo cuenta desde el último cambio registrado.
            </p>
          </section>
          )}
          </>
        )}
      </EstadoBloque>
      <PanelLogOperaciones fila={logAbierto && { ...(filas.find((f) => f.id === logAbierto.id) ?? logAbierto), variosDocumentos: logAbierto.variosDocumentos }} alCerrar={() => setLogAbierto(null)} />
    </div>
  )
}

/** «Folio: 36 hojas · Caja: CAJA-INT-0479 · Contenedor: CONT-0479» de un documento físico en Archivo Intermedio. */
function detalleDeArchivo(documento: Documento): string {
  const intermedio = cajasDelDocumento(documento).archivo_intermedio
  const partes = [
    documento.folio?.trim() ? `Folio: ${documento.folio.trim()}` : null,
    intermedio?.caja.trim() ? `Caja: ${intermedio.caja.trim()}` : null,
    intermedio?.contenedor.trim() ? `Contenedor: ${intermedio.contenedor.trim()}` : null,
  ]
  return partes.filter(Boolean).join(' · ') || 'Sin caja anotada'
}

function ayudaEtapaSinCambio(fila: FilaDeOperaciones): string {
  if (fila.etapa === 'recoleccion') return 'Solo quien recogió los documentos (el responsable asignado) o el Supervisor puede pasarla a Ingreso.'
  return 'La etapa no se cambia aquí: avanza sola con el trabajo del flujo.'
}

function PanelLogOperaciones({ fila, alCerrar }: { fila: (FilaDeOperaciones & { variosDocumentos?: boolean }) | null; alCerrar: () => void }) {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  // Por defecto, el historial resumido; el completo, solo si se pide.
  const [completo, setCompleto] = useState(false)
  useEffect(() => setCompleto(false), [fila?.id])
  const consulta = useConsulta(async () => {
    if (!fila) return { documentos: [], eventosSolicitud: [], eventosDocumento: [], cajas: [] }
    const [documentos, eventosSolicitud, eventosDocumento, cajas] = await Promise.all([
      listarTodo(servicios.documentos, { filtros: { solicitudId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento' } }),
      listarTodo(servicios.cajas),
    ])
    const idsDocumentos = new Set(documentos.map((documento) => documento.id))
    return {
      cajas,
      documentos,
      eventosSolicitud,
      eventosDocumento: eventosDocumento.filter((evento) => idsDocumentos.has(evento.entidadId)),
    }
  }, `operaciones-log:${fila?.id ?? 'cerrado'}:${fila?.desde ?? ''}`)
  const documentos = consulta.datos?.documentos ?? []
  const historial = [...(consulta.datos?.eventosSolicitud ?? []), ...(consulta.datos?.eventosDocumento ?? [])].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id),
  )
  const documentoPorId = new Map(documentos.map((d) => [d.id, d]))
  const resumido = resumirHistorial(consulta.datos?.eventosSolicitud ?? [], consulta.datos?.eventosDocumento ?? [], documentos, (id) => {
    const t = tiposDocumentales.find((item) => item.id === documentoPorId.get(id)?.tipoDocumentalId)
    return t?.grupo && t.subtipo ? `${t.grupo} · ${t.subtipo}` : (t?.nombre ?? '')
  })
  const modificaciones = resumido.filter((l) => l.esModificacion)
  const lineas: LineaDeHistorial[] = completo
    ? historial.map((e) => {
        const d = documentoPorId.get(e.entidadId)
        return { id: e.id, fecha: e.fecha, titulo: d ? `${e.accion} (${d.codigoDocumento ?? d.codigoBarras})` : e.accion, usuarioId: e.usuarioId, ...(e.detalle ? { detalle: e.detalle } : {}), esModificacion: modificaciones.some((m) => m.id === e.id) }
      })
    : resumido
  /** Dónde está hoy cada documento: su etapa y, si va en caja, cuál y en qué cosido. */
  const dondeQuedo = (d: Documento) => {
    if (d.despachoExterno) return `Archivo Final · Caja ${d.despachoExterno.cajaExterna} · ${d.despachoExterno.contenedor}`
    const etapa = d.estado === 'publicado' ? 'Archivo Intermedio' : nombreDeEtapaDe(d)
    const actual = cajaActualDe(d, consulta.datos?.cajas ?? [])
    return [etapa, actual && `Caja ${actual.caja.numero}`, actual?.contenedor].filter(Boolean).join(' · ')
  }
  const nombreDeEtapaDe = (d: Documento) => {
    const suya = fila && etapaDelDocumento(d, fila.solicitud)
    const etapa = ETAPAS.find((e) => e.id === suya)
    return etapa ? tituloDeEtapa(etapa) : ''
  }
  // En Archivo Intermedio la solicitud puede estar repartida: arriba va la caja y el cosido de todos sus documentos, si son uno.
  const resumenDeLugar = (que: (actual: NonNullable<ReturnType<typeof cajaActualDe>>) => string, plural: string) => {
    const valores = [...new Set(documentos.flatMap((d) => cajaActualDe(d, consulta.datos?.cajas ?? []) ?? []).map(que).filter(Boolean))]
    return valores.length === 0 ? 'Sin caja' : valores.length === 1 ? valores[0]! : `Repartida en ${valores.length} ${plural} (ver documentos)`
  }
  const eventoRecoleccion = eventoDeRecoleccion(consulta.datos?.eventosSolicitud ?? [])
  // Lo que se anotó al recoger; en las anteriores, lo que dice el historial.
  const anotada = fila?.solicitud.recoleccion ?? null
  const recoleccion = anotada ? { fecha: anotada.fechaHora, usuarioId: anotada.recolectadoPorId } : eventoRecoleccion
  const nombreUsuario = (id: string) => usuarios.find((usuario) => usuario.id === id)?.nombre ?? id
  // El folio, la caja y el contenedor son de cada documento; la caja que se muestra es la de la etapa en que está.
  const documento = documentos.find((d) => d.id === fila?.documento?.id) ?? fila?.documento ?? null
  const lugar = documento ? cajasDelDocumento(documento)[fila?.etapa === 'archivo' ? 'archivo_intermedio' : 'trabajo'] : undefined
  const etapaActual = ETAPAS.find((e) => e.id === fila?.etapa)
  const nombreEtapa = etapaActual ? tituloDeEtapa(etapaActual) : ''
  const descripcionSolicitud =
    fila?.solicitud.observaciones?.trim() ||
    fila?.solicitud.tipoDocumentalIds.map((id) => tiposDocumentales.find((tipo) => tipo.id === id)?.nombre).filter(Boolean).join(', ') ||
    'Solicitud sin descripción'
  const tipoDeDocumento = (tipoId: string) => {
    const tipo = tiposDocumentales.find((item) => item.id === tipoId)
    return tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? 'Tipo pendiente de catalogación'
  }

  return (
    <Sheet open={fila !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        {fila && (
          <>
            <div className="border-b px-6 pt-5 pb-4 pr-12">
              <p className="font-mono text-sm font-semibold text-primary">{fila.solicitud.codigoGenerico}</p>
              <SheetTitle className="mt-1 text-xl leading-7">{(!fila.variosDocumentos && fila.documento?.titulo) || 'Historial de la solicitud'}</SheetTitle>
              <SheetDescription className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5" aria-hidden />
                  {fila.variosDocumentos ? `${documentos.length} documentos` : (fila.documento?.codigoDocumento ?? fila.documento?.codigoBarras ?? ETIQUETAS_FORMATO_SOLICITUD[fila.solicitud.formato])}
                </span>
                {fila.documento && (
                  <span className="inline-flex items-center gap-1">
                    {nombreEtapa}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-3.5" aria-hidden />
                  {rutaGerencia(fila.solicitud.gerenciaId, gerencias)}
                </span>
              </SheetDescription>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <User className="size-3.5" aria-hidden />
                Responsable actual: {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : textoSinResponsable(fila.solicitud)}
              </p>
            </div>
            <section className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <EstadoBloque
                consulta={consulta}
                esqueleto={<Skeleton className="mb-4 h-40 w-full rounded-lg" role="status" aria-label="Cargando información de la solicitud" />}
              >
                {() => (
                  <>
                    <dl className="mb-6 divide-y rounded-xl border bg-muted/20 px-4 text-sm">
                      <DatoLog etiqueta="Solicitud">{descripcionSolicitud}</DatoLog>
                      <DatoLog etiqueta="Gerencia Propietaria">{rutaGerencia(fila.solicitud.gerenciaId, gerencias)}</DatoLog>
                      <DatoLog etiqueta="Solicitante">{fila.solicitud.solicitante}</DatoLog>
                      {(fila.solicitud.atendidaEnCalidadPorIds?.length ?? 0) > 0 && (
                        <DatoLog etiqueta="Atendió en Control de Calidad">{fila.solicitud.atendidaEnCalidadPorIds!.map(nombreUsuario).join(', ')}</DatoLog>
                      )}
                      <DatoLog etiqueta="Responsable Actual">
                        {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : textoSinResponsable(fila.solicitud)}
                      </DatoLog>
                      {documento && <DatoLog etiqueta="Folio (documentos)">{documento.folio?.trim() || 'Pendiente de registrar'}</DatoLog>}
                      {documento && fila.solicitud.formato === 'fisico' && (
                        <>
                          <DatoLog etiqueta={`Caja (${nombreEtapa})`}>{fila.etapa === 'archivo' ? resumenDeLugar((a) => a.caja.numero, 'cajas') : lugar?.caja.trim() || 'Pendiente de registrar'}</DatoLog>
                          <DatoLog etiqueta="Contenedor">{fila.etapa === 'archivo' ? resumenDeLugar((a) => a.contenedor, 'cosidos') : lugar?.contenedor.trim() || 'Pendiente de registrar'}</DatoLog>
                        </>
                      )}
                      {fila.solicitud.formato === 'fisico' && (
                        <>
                          <DatoLog etiqueta="Ubicación / Estación">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-4 text-emerald-700" aria-hidden />
                              {fila.solicitud.ubicacionTemporal ?? 'Sin ubicación registrada'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Fecha de Recolección">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="size-4 text-emerald-700" aria-hidden />
                              {recoleccion ? formatearFechaHora(recoleccion.fecha) : 'Pendiente de registrar'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Recolectado por">{recoleccion ? nombreUsuario(recoleccion.usuarioId) : 'Pendiente de registrar'}</DatoLog>
                          {anotada?.observacion && <DatoLog etiqueta="Observación de la recolección">{anotada.observacion}</DatoLog>}
                        </>
                      )}
                      {fila.solicitud.formato === 'fisico' && fila.solicitud.estado === 'completada' && (
                        <DatoLog etiqueta="Organización">
                          {fila.solicitud.organizada ? (
                            <span className="text-primary">
                              Organizada el {formatearFechaHora(fila.solicitud.organizada.fecha)} por {nombreUsuario(fila.solicitud.organizada.porId)}
                            </span>
                          ) : (
                            <span className="text-amber-800">Pendiente: faltan documentos en cajas cerradas</span>
                          )}
                        </DatoLog>
                      )}
                      {fila.solicitud.formato === 'digital' && (
                        <DatoLog etiqueta="Fecha de recepción">{formatearFecha(fila.solicitud.fechaRecepcion)}</DatoLog>
                      )}
                    </dl>

                    <div className="mb-3 empty:hidden">
                    </div>
                    <div className="mb-6 empty:hidden">
                      {/* Aquí solo se leen: se anotan en «Nuevo documento». */}
                      <ObservacionesDeEtapa solicitudId={fila.solicitud.id} soloLectura />
                    </div>

                    {/* Con muchos documentos empieza plegado, para que el historial quede a la mano. */}
                    <details key={fila.id} open={documentos.length <= 3 || fila.etapa === 'archivo'} className="group mb-6">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-1 text-base font-semibold [&::-webkit-details-marker]:hidden">
                        Documentos vinculados ({documentos.length})
                        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                      </summary>
                                          {documentos.length === 0 ? (
                      <p className="mb-5 rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">Todavía no hay documentos vinculados.</p>
                    ) : (
                      <ul className="mt-3 divide-y rounded-xl border">
                        {documentos.map((documento) => (
                          <li key={documento.id} className="flex items-start justify-between gap-4 px-4 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{documento.titulo}</p>
                              <p className="text-xs text-muted-foreground">{tipoDeDocumento(documento.tipoDocumentalId)}</p>
                              {fila.solicitud.formato === 'fisico' && <p className="mt-0.5 text-xs font-medium text-azul-oscuro">{dondeQuedo(documento)}</p>}
                            </div>
                            <span className="shrink-0 pt-0.5 font-mono text-xs font-semibold text-primary">
                              {documento.codigoDocumento ?? documento.codigoBarras}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    </details>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-semibold">Historial del proceso ({lineas.length})</h3>
                      {(completo || historial.length > resumido.length) && (
                        <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setCompleto(!completo)}>
                          {completo ? 'Ver el resumen' : `Ver historial completo (${historial.length})`}
                        </button>
                      )}
                    </div>
                    {lineas.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Esta solicitud todavía no tiene eventos.</p>
                    ) : (
                      <ol className="space-y-0">
                        {lineas.map((linea, indice) => (
                          <li key={linea.id} className="relative pb-5 pl-6 last:pb-0">
                            {indice < lineas.length - 1 && <span className="absolute top-2 bottom-0 left-[3px] w-px bg-border" aria-hidden />}
                            <span className={`absolute top-1 left-0 size-2 rounded-full ring-2 ring-background ${linea.esModificacion ? 'bg-amber-500' : indice === lineas.length - 1 ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
                            <p className="font-mono text-xs text-muted-foreground">
                              {formatearFechaHora(linea.fecha)}
                              {linea.hasta ? ` – ${linea.hasta.slice(0, 10) === linea.fecha.slice(0, 10) ? linea.hasta.slice(11, 16) : formatearFechaHora(linea.hasta)}` : ''}
                            </p>
                            <p className={`mt-0.5 text-sm font-semibold ${linea.esModificacion ? 'text-amber-800' : ''}`}>{linea.titulo}</p>
                            <p className="text-xs text-muted-foreground">
                              Por: <span className={linea.esModificacion ? 'font-semibold text-foreground' : ''}>{nombreUsuario(linea.usuarioId)}</span>
                            </p>
                            {linea.detalle && <p className="mt-1 text-xs leading-5 text-muted-foreground">{linea.detalle}</p>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </EstadoBloque>
            </section>
            <div className="border-t p-4">
              <Button className="w-full" onClick={alCerrar}>
                Cerrar log
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function DatoLog({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="shrink-0 text-muted-foreground">{etiqueta}</dt>
      <dd className="max-w-[65%] text-right font-medium">{children}</dd>
    </div>
  )
}
