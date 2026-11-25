import { Building2, CalendarDays, FileText, History, MapPin, Search, Truck, User } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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
import { cajasDelDocumento, type Documento, type Solicitud } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes } from '@/modelo/permisos'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ETAPAS, dos } from '../inicio/etapas'
import { contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, eventoDeRecoleccion, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido, transicionesDeEtapa, type FilaDeOperaciones, type PestanaDeOperaciones } from './operaciones'
import { Link, useSearchParams } from 'react-router-dom'
import { DialogoDespachoExterno } from './DialogoDespachoExterno'
import { DialogoRecoleccion } from './DialogoRecoleccion'

/** En Operaciones la última etapa se llama «Archivo Intermedio»: de ahí salen a Archivo Externo. */
const tituloDeEtapa = (e: { id: string; titulo: string }) => (e.id === 'archivo' ? 'Archivo Intermedio' : e.titulo.slice(4))

const PESTANAS: { id: PestanaDeOperaciones; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  ...ETAPAS.map((e) => ({ id: e.id as PestanaDeOperaciones, etiqueta: tituloDeEtapa(e) })),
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
  const [recogiendo, setRecogiendo] = useState<Solicitud | null>(null)
  // Archivo Intermedio: los documentos marcados para despachar a Archivo Externo.
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set())
  const [despachando, setDespachando] = useState<readonly Documento[] | null>(null)
  const [logAbierto, setLogAbierto] = useState<FilaDeOperaciones | null>(null)
  const pestanaPedida = parametros.get('etapa')
  const pestana: PestanaDeOperaciones = PESTANAS.some((p) => p.id === pestanaPedida) ? (pestanaPedida as PestanaDeOperaciones) : 'todas'

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, historial] = await Promise.all([
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.documentos),
      listarTodo(servicios.historial),
    ])
    return { filas: filasDeOperaciones(solicitudes, documentos, historial) }
  }, 'operaciones')
  const { reintentar } = consulta
  useEffect(() => {
    const reloj = window.setInterval(reintentar, REFRESCO_MS)
    return () => window.clearInterval(reloj)
  }, [reintentar])

  const puedeDespachar = actor.rol === 'colaborador' || actor.rol === 'auxiliar'
  const equipo = useMemo(() => usuarios.filter((u) => u.activo && u.roles.some(esOperativo)), [usuarios])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')
  const filas = consulta.datos?.filas ?? []
  const cuenta = useMemo(() => contarPorEtapa(filas), [filas])
  const visibles = useMemo(() => filtrarOperaciones(filas, pestana, texto, (id) => (id ? nombreDe(id) : '')), [filas, pestana, texto, usuarios]) // eslint-disable-line react-hooks/exhaustive-deps
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'

  function elegirPestana(id: PestanaDeOperaciones) {
    setMarcados(new Set())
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
          <>
            {pestana === 'archivo' && (
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4" aria-label="Archivo Intermedio">
                <p className="max-w-3xl text-sm">
                  <strong className="text-primary">Archivo Intermedio (Oficinas PEB):</strong> Seleccione uno o varios documentos para empacar en una Caja Externa, asignar su Contenedor y despachar al
                  almacén de custodia.
                </p>
                <Button type="button" disabled={!puedeDespachar || marcados.size === 0} onClick={() => setDespachando(filas.flatMap((f) => (f.documento && marcados.has(f.documento.id) ? [f.documento] : [])))}>
                  <Truck aria-hidden />
                  Enviar a Archivo Externo{marcados.size > 0 ? ` (${marcados.size})` : ''}
                </Button>
              </section>
            )}
          <section className="rounded-xl border bg-card" aria-label="Operaciones">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {pestana === 'archivo' && (
                      <th scope="col" className="w-10 px-4 py-2.5">
                        <input
                          type="checkbox"
                          aria-label="Marcar todos los documentos de Archivo Intermedio"
                          disabled={!puedeDespachar}
                          checked={visibles.some((f) => f.documento) && visibles.every((f) => !f.documento || marcados.has(f.documento.id))}
                          onChange={(e) => setMarcados(new Set(e.target.checked ? visibles.flatMap((f) => (f.documento ? [f.documento.id] : [])) : []))}
                        />
                      </th>
                    )}
                    {['Cód. ingreso', 'Cód. documento', 'Solicitud / tipo', 'Origen / estación', 'Gerencia propietaria', 'Etapa', 'Responsable', 'Tiempo', ...(pestana === 'archivo' ? ['Acciones'] : []), 'Log'].map((t) => (
                      <th key={t} scope="col" className={`px-4 py-2.5 ${t === 'Tiempo' ? 'text-right' : ''}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => {
                    const etapa = ETAPAS.find((e) => e.id === f.etapa)!
                    const reasignable = puedeAsignarSolicitudes(actor.rol, actor.esReemplazo) && (ESTADOS_ASIGNABLES_DESDE_OPERACIONES as readonly string[]).includes(f.solicitud.estado)
                    const tiempo = f.etapa === 'archivo' ? 'Completado' : formatearTranscurrido(f.desde)
                    const transiciones = transicionesDeEtapa(f, actor)
                    return (
                      <tr key={f.id} className="border-b last:border-0">
                        {pestana === 'archivo' && (
                          <td className="px-4 py-3">
                            {f.documento && (
                              <input
                                type="checkbox"
                                aria-label={`Marcar ${f.documento.codigoDocumento ?? f.documento.codigoBarras}`}
                                disabled={!puedeDespachar}
                                checked={marcados.has(f.documento.id)}
                                onChange={(e) => {
                                  const documentoId = f.documento!.id
                                  setMarcados((actuales) => {
                                    const siguiente = new Set(actuales)
                                    if (e.target.checked) siguiente.add(documentoId)
                                    else siguiente.delete(documentoId)
                                    return siguiente
                                  })
                                }}
                              />
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{f.solicitud.codigoGenerico}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {f.documento ? (
                            <Link
                              to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: f.solicitud.id, documento: f.documento.id } })}
                              className="font-semibold text-primary underline-offset-2 hover:underline"
                              title="Abrir el documento"
                            >
                              {f.documento.codigoDocumento ?? f.documento.codigoBarras}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="min-w-56 px-4 py-3">
                          <span className="block font-medium">{f.documento?.titulo ?? f.solicitud.tipoDocumentalIds.map((id) => tipoDe(id)).join(', ')}</span>
                          <span className="text-xs text-muted-foreground">
                            {f.documento ? tipoDe(f.documento.tipoDocumentalId) : `Solicita: ${f.solicitud.solicitante}`}
                            {f.documento && f.etapa === 'archivo' && f.solicitud.formato === 'fisico' ? ` · ${detalleDeArchivo(f.documento)}` : ''}
                          </span>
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
                            <span>{nombreDe(f.solicitud.responsableId)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap text-muted-foreground">{tiempo ?? '—'}</td>
                        <td className="px-4 py-3 text-center">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Ver log de ${f.solicitud.codigoGenerico}`} onClick={() => setLogAbierto(f)}>
                            <History className="size-4" aria-hidden />
                          </Button>
                        </td>
                      </tr>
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
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {dos(visibles.length)} {visibles.length === 1 ? 'fila' : 'filas'} · Se actualiza solo cada 30 segundos. El tiempo cuenta desde el último cambio registrado.
            </p>
          </section>
          </>
        )}
      </EstadoBloque>
      {despachando && <DialogoDespachoExterno documentos={despachando} actor={actor} alCerrar={() => setDespachando(null)} alTerminar={() => { setMarcados(new Set()); reintentar() }} />}
      <PanelLogOperaciones fila={logAbierto} alCerrar={() => setLogAbierto(null)} />
    </div>
  )
}

/** «Folio: 36 hojas · Caja: CAJA-INT-0479 · Contenedor: CONT-0479» de un documento físico en Archivo Intermedio. */
function detalleDeArchivo(documento: Documento): string {
  const intermedio = cajasDelDocumento(documento).archivo_intermedio
  const partes = [
    documento.folio?.trim() ? `Folio: ${documento.folio.trim()} hojas` : null,
    intermedio?.caja.trim() ? `Caja: ${intermedio.caja.trim()}` : null,
    intermedio?.contenedor.trim() ? `Contenedor: ${intermedio.contenedor.trim()}` : null,
  ]
  return partes.filter(Boolean).join(' · ') || 'Sin caja anotada'
}

function ayudaEtapaSinCambio(fila: FilaDeOperaciones): string {
  if (fila.etapa === 'recoleccion') return 'Solo quien recogió los documentos (el responsable asignado) o el Supervisor puede pasarla a Ingreso.'
  return 'La etapa no se cambia aquí: avanza sola con el trabajo del flujo.'
}

function PanelLogOperaciones({ fila, alCerrar }: { fila: FilaDeOperaciones | null; alCerrar: () => void }) {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const consulta = useConsulta(async () => {
    if (!fila) return { documentos: [], eventosSolicitud: [], eventosDocumento: [] }
    const [documentos, eventosSolicitud, eventosDocumento] = await Promise.all([
      listarTodo(servicios.documentos, { filtros: { solicitudId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento' } }),
    ])
    const idsDocumentos = new Set(documentos.map((documento) => documento.id))
    return {
      documentos,
      eventosSolicitud,
      eventosDocumento: eventosDocumento.filter((evento) => idsDocumentos.has(evento.entidadId)),
    }
  }, `operaciones-log:${fila?.id ?? 'cerrado'}:${fila?.desde ?? ''}`)
  const documentos = consulta.datos?.documentos ?? []
  const historial = [...(consulta.datos?.eventosSolicitud ?? []), ...(consulta.datos?.eventosDocumento ?? [])].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id),
  )
  const eventoRecoleccion = eventoDeRecoleccion(consulta.datos?.eventosSolicitud ?? [])
  // Lo que se anotó al recoger; en las anteriores, lo que dice el historial.
  const anotada = fila?.solicitud.recoleccion ?? null
  const recoleccion = anotada ? { fecha: anotada.fechaHora, usuarioId: anotada.recolectadoPorId } : eventoRecoleccion
  const nombreUsuario = (id: string) => usuarios.find((usuario) => usuario.id === id)?.nombre ?? id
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
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[390px]">
        {fila && (
          <>
            <div className="border-b px-5 pt-4 pb-3 pr-12">
              <p className="font-mono text-xs font-medium text-primary">{fila.solicitud.codigoGenerico}</p>
              <SheetTitle className="mt-1 text-base leading-5">{fila.documento?.titulo ?? 'Historial de la solicitud'}</SheetTitle>
              <SheetDescription className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5" aria-hidden />
                  {fila.documento?.codigoDocumento ?? fila.documento?.codigoBarras ?? ETIQUETAS_FORMATO_SOLICITUD[fila.solicitud.formato]}
                </span>
                {fila.documento && (
                  <span className="inline-flex items-center gap-1">
                    {ETAPAS.find((etapa) => etapa.id === fila.etapa)?.titulo.slice(4)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-3.5" aria-hidden />
                  {rutaGerencia(fila.solicitud.gerenciaId, gerencias)}
                </span>
              </SheetDescription>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <User className="size-3.5" aria-hidden />
                Responsable actual: {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : 'Pendiente de asignar'}
              </p>
            </div>
            <section className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <EstadoBloque
                consulta={consulta}
                esqueleto={<Skeleton className="mb-4 h-40 w-full rounded-lg" role="status" aria-label="Cargando información de la solicitud" />}
              >
                {() => (
                  <>
                    <dl className="mb-5 divide-y rounded-lg border px-3 text-xs">
                      <DatoLog etiqueta="Solicitud">{descripcionSolicitud}</DatoLog>
                      <DatoLog etiqueta="Gerencia Propietaria">{rutaGerencia(fila.solicitud.gerenciaId, gerencias)}</DatoLog>
                      <DatoLog etiqueta="Solicitante">{fila.solicitud.solicitante}</DatoLog>
                      <DatoLog etiqueta="Responsable Actual">
                        {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : 'Pendiente de asignar'}
                      </DatoLog>
                      {fila.solicitud.formato === 'fisico' && (
                        <>
                          <DatoLog etiqueta="Ubicación / Estación">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3 text-emerald-700" aria-hidden />
                              {fila.solicitud.ubicacionTemporal ?? 'Sin ubicación registrada'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Fecha de Recolección">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="size-3 text-emerald-700" aria-hidden />
                              {recoleccion ? formatearFechaHora(recoleccion.fecha) : 'Pendiente de registrar'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Recolectado por">{recoleccion ? nombreUsuario(recoleccion.usuarioId) : 'Pendiente de registrar'}</DatoLog>
                          {anotada?.observacion && <DatoLog etiqueta="Observación de la recolección">{anotada.observacion}</DatoLog>}
                        </>
                      )}
                      {fila.solicitud.formato === 'digital' && (
                        <DatoLog etiqueta="Fecha de recepción">{formatearFecha(fila.solicitud.fechaRecepcion)}</DatoLog>
                      )}
                    </dl>

                    <h3 className="mb-2 text-sm font-semibold">Documentos vinculados ({documentos.length})</h3>
                    {documentos.length === 0 ? (
                      <p className="mb-5 rounded-lg border border-dashed px-3 py-4 text-xs text-muted-foreground">Todavía no hay documentos vinculados.</p>
                    ) : (
                      <ul className="mb-5 divide-y rounded-lg border">
                        {documentos.map((documento) => (
                          <li key={documento.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                            <div className="min-w-0">
                              <p className="text-xs font-medium">{documento.titulo}</p>
                              <p className="text-[11px] text-muted-foreground">{tipoDeDocumento(documento.tipoDocumentalId)}</p>
                            </div>
                            <span className="shrink-0 pt-0.5 font-mono text-[10px] font-semibold text-primary">
                              {documento.codigoDocumento ?? documento.codigoBarras}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <h3 className="mb-3 text-sm font-semibold">Historial del proceso ({historial.length})</h3>
                    {historial.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Esta solicitud todavía no tiene eventos.</p>
                    ) : (
                      <ol className="space-y-0">
                        {historial.map((evento, indice) => (
                          <li key={evento.id} className="relative pb-4 pl-5 last:pb-0">
                            {indice < historial.length - 1 && <span className="absolute top-2 bottom-0 left-[3px] w-px bg-border" aria-hidden />}
                            <span className={`absolute top-1 left-0 size-2 rounded-full ring-2 ring-background ${indice === historial.length - 1 ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
                            <p className="font-mono text-[10px] text-muted-foreground">{formatearFechaHora(evento.fecha)}</p>
                            <p className="mt-0.5 text-xs font-semibold">{evento.accion}</p>
                            <p className="text-[11px] text-muted-foreground">Por: {nombreUsuario(evento.usuarioId)}</p>
                            {evento.detalle && <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{evento.detalle}</p>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </EstadoBloque>
            </section>
            <div className="border-t p-3">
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
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="shrink-0 text-muted-foreground">{etiqueta}</dt>
      <dd className="max-w-[65%] text-right font-medium">{children}</dd>
    </div>
  )
}
