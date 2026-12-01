import { Download, Eye, FileSearch, FileText, Funnel, MapPin, Search, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { idsConAncestros, idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { grupoDe, gruposVisiblesDeTipos, subtipoDe } from '@/lib/tiposDocumentales'
import { ETIQUETAS_PROCESO_DE_CAJA, type Caja, type Documento, type Id } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { ETAPAS, type Etapa } from '../inicio/etapas'
import { cargarVistaDeLaGerencia } from '../inicio/gerenciaDelGestor'
import { anioDeGestion } from './busqueda'
import { buscar, delMismoContrato, empresaDe, numeroDeContrato, palabrasBuscadas, relacionados, SIN_FILTROS, type FiltrosDelBuscador } from './motorDeBusqueda'
import { descargarDoc } from './descargarDocumento'
import { DetalleDelDocumento } from './DetalleDelDocumento'
import { Resaltado } from './Resaltado'
import { etapaDelDocumento } from '../administracion/repositorio'
import { VisorImagenesDelDocumento } from './VisorImagenesDelDocumento'

const COLOR_ETAPA: Record<Etapa, string> = {
  recoleccion: 'bg-orange-50 text-orange-700',
  ingreso: 'bg-sky-50 text-sky-700',
  procesamiento: 'bg-teal-50 text-teal-700',
  calidad: 'bg-amber-50 text-amber-700',
  digitalizacion: 'bg-sky-50 text-sky-700',
  archivo: 'bg-emerald-50 text-emerald-700',
}
const nombreDeEtapa = (etapa: Etapa) => ETAPAS.find((e) => e.id === etapa)!.titulo.slice(4)
const ORIGENES: { id: FiltrosDelBuscador['origen']; etiqueta: string }[] = [
  { id: '', etiqueta: 'Todos' },
  { id: 'fisico', etiqueta: 'Físico' },
  { id: 'digital', etiqueta: 'Digital' },
]
const CLASE_SELECT = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm'

/**
 * La pantalla de búsqueda: se ven todos los documentos y, al escribir o elegir un filtro, la lista se acomoda sola (sin botón
 * «Aplicar»). El equipo de archivo ve todos los documentos, el Gestor los de su Gerencia y el Usuario solo los publicados.
 */
export function Buscador({ soloPublicados = false }: { soloPublicados?: boolean }) {
  const { usuario, rol } = useSesion()
  const esGestor = rol === 'gestor' && !soloPublicados
  const { gerencias, tiposDocumentales, proveedores, usuarios } = useDatosComunes()
  const [parametros] = useSearchParams()
  const etapaPedida = ETAPAS.find((e) => e.id === parametros.get('etapa'))?.id ?? ''
  const [filtros, setFiltros] = useState<FiltrosDelBuscador>(() => ({ ...SIN_FILTROS, etapa: etapaPedida }))
  const [masFiltros, setMasFiltros] = useState(() => etapaPedida !== '')
  const [ficha, setFicha] = useState<Id | null>(null)
  const [imagenDe, setImagenDe] = useState<Documento | null>(null)

  const consulta = useConsulta(async () => {
    const [cajas, contenidos] = await Promise.all([listarTodo(servicios.cajas), servicios.documentos.contenidos()])
    // «Ver imagen» es un permiso por gerencia (y sus subáreas) que se da en Configuración. El administrador siempre puede.
    const permisos = rol === 'administrador' ? null : await listarTodo(servicios.permisos, { filtros: { usuarioId: usuario.id } })
    const verImagen = permisos ? new Set(permisos.filter((p) => p.verImagen).flatMap((p) => [...idsConSubareas(p.gerenciaId, gerencias)])) : null
    if (esGestor) {
      const vista = await cargarVistaDeLaGerencia(servicios, usuario)
      return { cajas, contenidos, documentos: vista.documentos, solicitudes: vista.solicitudes, gerenciaId: vista.gerenciaId, verImagen }
    }
    const [documentos, solicitudes] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    return { cajas, contenidos, documentos: soloPublicados ? documentos.filter((d) => d.estado === 'publicado') : documentos, solicitudes, gerenciaId: null, verImagen }
  }, `buscador:${soloPublicados ? 'publicados' : esGestor ? 'gestor' : rol}:${usuario.id}`)

  const datos = consulta.datos
  const gerenciaDelGestor = datos?.gerenciaId ?? null
  const permitidas = esGestor && gerenciaDelGestor ? idsConSubareas(gerenciaDelGestor, gerencias) : null
  const conAncestros = permitidas && gerenciaDelGestor ? idsConAncestros(gerenciaDelGestor, gerencias) : null
  const gerenciasDelSelector = !esGestor ? gerencias : gerencias.filter((g) => permitidas?.has(g.id) || conAncestros?.has(g.id))
  const nombresDeTipos = gruposVisiblesDeTipos(tiposDocumentales.filter((t) => t.visibleEnSelector !== false)).map((g) => g.grupo)
  // Los subtipos son los del Tipo documental elegido.
  const subtipos = filtros.tipo ? tiposDocumentales.filter((t) => t.visibleEnSelector !== false && grupoDe(t) === filtros.tipo).sort((a, b) => subtipoDe(a).localeCompare(subtipoDe(b), 'es')) : []
  const anios = [...new Set((datos?.documentos ?? []).map(anioDeGestion))].sort((a, b) => b.localeCompare(a))

  const activos = (Object.keys(SIN_FILTROS) as (keyof FiltrosDelBuscador)[]).filter((k) => k !== 'texto' && filtros[k] !== '')
  // Los que están a la vista en la fila de arriba no se repiten como etiqueta.
  const enMasFiltros = activos.filter((k) => k !== 'gerenciaId' && k !== 'tipo' && k !== 'origen')
  const hayAlgo = filtros.texto.trim() !== '' || activos.length > 0
  const hallazgos = datos ? buscar(filtros, { ...datos, gerencias, tiposDocumentales, proveedores, usuarios }) : []
  const paginas = usePaginas(hallazgos, JSON.stringify(filtros))
  const palabras = palabrasBuscadas(filtros.texto)
  const cambiar = (cambio: Partial<FiltrosDelBuscador>) => setFiltros((f) => ({ ...f, ...cambio }))
  const limpiar = () => setFiltros(SIN_FILTROS)

  const tipoDe = (id: Id) => {
    const tipo = tiposDocumentales.find((t) => t.id === id)
    return tipo?.grupo && tipo.subtipo && tipo.grupo !== tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : (tipo?.nombre ?? 'Pendiente de catalogación')
  }
  const codigoDe = (d: Documento) => d.codigoDocumento ?? d.codigoBarras
  const puedeVer = (d: Documento) => d.estado === 'publicado' && (!datos?.verImagen || datos.verImagen.has(d.gerenciaId))
  const etiquetaDeFiltro: Partial<Record<keyof FiltrosDelBuscador, (v: string) => string>> = {
    gerenciaId: (v) => `Gerencia: ${rutaGerencia(v, gerencias)}`,
    tipo: (v) => `Tipo: ${v}`,
    anio: (v) => `Año: ${v}`,
    desde: (v) => `Desde: ${formatearFecha(v)}`,
    hasta: (v) => `Hasta: ${formatearFecha(v)}`,
    etapa: (v) => `Estado: ${nombreDeEtapa(v as Etapa)}`,
    origen: (v) => `Origen: ${ETIQUETAS_FORMATO_SOLICITUD[v as 'fisico' | 'digital']}`,
    subtipo: (v) => `Subtipo: ${subtipoDe(tiposDocumentales.find((t) => t.id === v) ?? { nombre: v })}`,
  }

  const elegido = datos?.documentos.find((d) => d.id === ficha)

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
          {soloPublicados ? 'Búsqueda' : 'Búsqueda en Repositorio'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {esGestor
            ? 'Consulta documentos archivados o en proceso de tu Gerencia asignada y sus subáreas.'
            : 'Escribe lo que recuerdes: un código, el título, el estado (por ejemplo «calidad»), una fecha («01/12/2026» o «noviembre»), la empresa, la caja, el responsable o algo que diga el documento. La lista se ajusta mientras escribes.'}
        </p>
      </div>

      {esGestor && datos && gerenciaDelGestor === null && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Tu usuario todavía no tiene una Gerencia asignada. Pide al administrador que la asigne para consultar el repositorio.
        </p>
      )}

      <section className="rounded-xl border bg-card p-3" role="search" aria-label="Buscar documentos">
        <div className="grid items-center gap-2 lg:grid-cols-[1fr_15rem_15rem_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar documentos"
              autoComplete="off"
              placeholder="Buscar por código, título, estado, fecha, empresa, caja, responsable o contenido…"
              className="h-10 pl-9 text-sm"
              value={filtros.texto}
              onChange={(e) => cambiar({ texto: e.target.value })}
            />
          </div>
          <SelectorGerencia
            aria-label="Gerencia"
            className="h-10 bg-background text-sm"
            gerencias={gerenciasDelSelector}
            textoVacio={esGestor ? (gerenciaDelGestor ? `Todas las Gerencias (${rutaGerencia(gerenciaDelGestor, gerencias)})` : 'Sin gerencia asignada') : undefined}
            valor={filtros.gerenciaId || null}
            alCambiar={(id) => cambiar({ gerenciaId: id ?? '' })}
            noElegible={(id) => (permitidas && !permitidas.has(id) ? 'Fuera del alcance asignado' : null)}
            deshabilitado={esGestor && !gerenciaDelGestor}
            permiteVaciar
          />
          <SelectorFiltrable
            aria-label="Tipo documental"
            className="h-10 bg-background"
            opciones={nombresDeTipos}
            valor={filtros.tipo}
            alCambiar={(tipo) => cambiar({ tipo, subtipo: '' })}
            textoTodos="Todos los Tipos"
            placeholderBusqueda="Buscar tipo documental…"
            textoSinResultados="No hay tipos con ese nombre."
          />
          <Button type="button" variant={masFiltros ? 'secondary' : 'outline'} className="h-10" aria-expanded={masFiltros} onClick={() => setMasFiltros(!masFiltros)}>
            <Funnel aria-hidden />
            Más filtros
            {enMasFiltros.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">{enMasFiltros.length}</span>}
          </Button>
          <button
            type="button"
            onClick={limpiar}
            disabled={!hayAlgo}
            className="px-2 text-sm font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-40 disabled:no-underline"
          >
            Limpiar
          </button>
        </div>

        {masFiltros && (
          <div className="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <Filtro titulo="Fecha documental desde">
              <CampoFecha id="buscar-desde" valor={filtros.desde} alCambiar={(iso) => cambiar({ desde: iso || '' })} className="h-10 w-full text-sm" />
            </Filtro>
            <Filtro titulo="Fecha documental hasta">
              <CampoFecha id="buscar-hasta" valor={filtros.hasta} alCambiar={(iso) => cambiar({ hasta: iso || '' })} className="h-10 w-full text-sm" />
            </Filtro>
            <Filtro titulo="Año">
              <select aria-label="Año" className={CLASE_SELECT} value={filtros.anio} onChange={(e) => cambiar({ anio: e.target.value })}>
                <option value="">Todos</option>
                {anios.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Filtro>
            {!soloPublicados && (
              <Filtro titulo="Estado">
                <select aria-label="Estado" className={CLASE_SELECT} value={filtros.etapa} onChange={(e) => cambiar({ etapa: e.target.value as Etapa | '' })}>
                  <option value="">Todos</option>
                  {ETAPAS.map((e) => (
                    <option key={e.id} value={e.id}>
                      {nombreDeEtapa(e.id)}
                    </option>
                  ))}
                </select>
              </Filtro>
            )}
            <Filtro titulo="Subtipo">
              <select
                aria-label="Subtipo"
                className={`${CLASE_SELECT} disabled:cursor-not-allowed disabled:opacity-60`}
                value={filtros.subtipo}
                disabled={subtipos.length === 0}
                title={filtros.tipo ? undefined : 'Elige primero un tipo documental.'}
                onChange={(e) => cambiar({ subtipo: e.target.value })}
              >
                <option value="">{filtros.tipo ? 'Todos los subtipos' : 'Elige primero un tipo'}</option>
                {subtipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {subtipoDe(t)}
                  </option>
                ))}
              </select>
            </Filtro>
          </div>
        )}
      </section>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />} esVacio={() => false}>
        {() => (
          <section className="overflow-hidden rounded-xl border bg-card" aria-label="Resultados">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-2.5 text-xs text-muted-foreground">
              <span aria-live="polite">
                Resultados encontrados: <strong className="text-foreground">{hallazgos.length}</strong>
              </span>
              {enMasFiltros.map((k) => (
                <Button key={k} type="button" variant="outline" size="xs" aria-label={`Quitar filtro ${etiquetaDeFiltro[k]?.(filtros[k])}`} onClick={() => cambiar({ [k]: '' })}>
                  {etiquetaDeFiltro[k]?.(filtros[k])}
                  <X aria-hidden />
                </Button>
              ))}
              <div role="tablist" aria-label="Origen" className="ml-auto flex gap-1 rounded-lg bg-muted p-1 text-sm">
                {ORIGENES.map(({ id, etiqueta }) => (
                  <button
                    key={etiqueta}
                    type="button"
                    role="tab"
                    aria-selected={filtros.origen === id}
                    onClick={() => cambiar({ origen: id })}
                    className={`rounded-md px-3 py-1 font-medium ${filtros.origen === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm leading-snug">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. Documento', 'Cód. Solicitud', 'Título / Tipo', 'Gerencia Propietaria', 'Origen', 'Estado', 'Detalle'].map((t) => (
                      <th key={t} scope="col" className="px-3 py-2 whitespace-nowrap">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginas.filas.map((h) => {
                    const d = h.documento
                    const codigo = codigoDe(d)
                    const verDocumento = puedeVer(d)
                    return (
                      <tr key={d.id} className="border-b align-top last:border-0 hover:bg-muted/30">
                        <td className="px-3 py-3 font-mono font-semibold whitespace-nowrap">
                          <Resaltado texto={d.codigoDocumento ?? (d.estado === 'borrador' ? 'En catalogación' : d.codigoBarras)} palabras={palabras} />
                        </td>
                        <td className="px-3 py-3 font-mono font-medium whitespace-nowrap text-primary">{h.solicitud ? h.solicitud.codigoGenerico.replace(/^SOL-/, '') : '—'}</td>
                        <td className="min-w-72 px-3 py-3">
                          <button type="button" onClick={() => setFicha(d.id)} className="block text-left font-medium hover:text-primary hover:underline">
                            <Resaltado texto={d.titulo} palabras={palabras} />
                          </button>
                          <span className="block text-xs text-muted-foreground">{tipoDe(d.tipoDocumentalId)}</span>
                          <span className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                            <MapPin className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden />
                            {ubicacionDe(d, datos?.cajas ?? [])}
                          </span>
                          {(empresaDe(d, proveedores) || numeroDeContrato(d)) && (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {empresaDe(d, proveedores) && (
                                <>
                                  Empresa: <Resaltado texto={empresaDe(d, proveedores)} palabras={palabras} />
                                </>
                              )}
                              {empresaDe(d, proveedores) && numeroDeContrato(d) && ' · '}
                              {numeroDeContrato(d) && (
                                <>
                                  Contrato: <Resaltado texto={numeroDeContrato(d)} palabras={palabras} />
                                </>
                              )}
                            </span>
                          )}
                          {h.coincideEn.length > 0 && (
                            <span className="mt-1 block text-xs text-muted-foreground">
                              Coincide en: <span className="font-medium text-foreground">{h.coincideEn.join(', ')}</span>
                            </span>
                          )}
                          {h.fragmento && (
                            <span className="mt-1.5 block rounded-md bg-muted/60 px-2.5 py-1.5 text-xs leading-relaxed">
                              <span className="font-semibold">En el contenido: </span>
                              <Resaltado texto={h.fragmento} palabras={palabras} />
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">{rutaGerencia(d.gerenciaId, gerencias)}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${d.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'}`}>
                            <FileText className="size-3" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[d.formato]}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${COLOR_ETAPA[h.etapa]}`}>{nombreDeEtapa(h.etapa)}</span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Button type="button" variant="ghost" size="icon-sm" title="Ver detalle" aria-label={`Ver detalle de ${codigo}`} className="text-primary hover:text-primary" onClick={() => setFicha(d.id)}>
                              <Eye aria-hidden />
                            </Button>
                            {verDocumento && (
                              <>
                                <Button type="button" variant="ghost" size="icon-sm" title="Ver documento" aria-label={`Ver documento ${codigo}`} onClick={() => setImagenDe(d)}>
                                  <FileSearch aria-hidden />
                                </Button>
                                <Button type="button" variant="ghost" size="icon-sm" title="Descargar" aria-label={`Descargar ${codigo}`} onClick={() => void descargarDoc(d, tiposDocumentales)}>
                                  <Download aria-hidden />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {hallazgos.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center">
                        <p className="text-sm font-medium">No encontramos documentos con eso.</p>
                        <p className="text-sm text-muted-foreground">Prueba con menos palabras o quita algún filtro.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Paginacion {...paginas} />
          </section>
        )}
      </EstadoBloque>

      <Sheet open={elegido !== undefined} onOpenChange={(abierto) => !abierto && setFicha(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          {elegido && datos && (
            <DetalleDelDocumento
              key={elegido.id}
              documento={elegido}
              solicitud={datos.solicitudes.find((x) => x.id === elegido.solicitudId)}
              etapa={etapaDelDocumento(elegido, datos.solicitudes.find((x) => x.id === elegido.solicitudId)) ?? 'archivo'}
              cajas={datos.cajas}
              contenido={datos.contenidos[elegido.id]}
              relacionados={relacionados(elegido, datos.documentos)}
              palabras={palabras}
              tipo={tipoDe}
              codigo={codigoDe}
              alAbrirRelacionado={setFicha}
              delContrato={delMismoContrato(elegido, datos.documentos)}
              alVerContrato={(numero) => {
                cambiar({ texto: numero })
                setFicha(null)
              }}
              alVerDocumento={puedeVer(elegido) ? () => setImagenDe(elegido) : undefined}
              alCerrar={() => setFicha(null)}
            />
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={imagenDe !== null} onOpenChange={(abierto) => !abierto && setImagenDe(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Imagen del documento</DialogTitle>
            {imagenDe && <DialogDescription>{imagenDe.titulo}</DialogDescription>}
          </DialogHeader>
          {imagenDe && <VisorImagenesDelDocumento documento={imagenDe} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Dónde está: la caja con su cosido y su lugar o, si no tiene caja, lo que corresponda a su origen. */
function ubicacionDe(documento: Documento, cajas: readonly Caja[]): string {
  const actual = cajaActualDe(documento, cajas)
  if (!actual) return documento.formato === 'digital' ? 'Repositorio digital' : 'Sin caja todavía'
  return [ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso], `Caja ${actual.caja.numero}`, actual.contenedor, actual.caja.ubicacion].filter(Boolean).join(' · ')
}

function Filtro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-xs font-semibold">{titulo}</span>
      {children}
    </div>
  )
}
