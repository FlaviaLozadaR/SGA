import { Download, Eye, FileSearch, Image as ImageIcon, ImageOff, FileText, ShoppingBag, History, MapPin, Search, SlidersHorizontal, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { rutaDe } from '@/navegacion/destinos'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { idsConAncestros, idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { grupoDe, gruposVisiblesDeTipos, subtipoDe } from '@/lib/tiposDocumentales'
import { exigePdf, documentosEntregadosA, ETIQUETAS_PROCESO_DE_CAJA, motivoNoSePuedePedir, type Caja, type Documento, type Id } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { PanelLogDocumento } from '../cajas/PanelLogDocumento'
import { COLOR_ETAPA, ETAPAS, type Etapa } from '../inicio/etapas'
import { contenidosVisibles, gerenciasConVerImagen, gerenciasVisibles, veTodo } from '@/modelo/reglas/visualizacion'
import { anioDeGestion } from './busqueda'
import { buscar, delMismoContrato, empresaDe, fechaDe, numeroDeContrato, palabrasBuscadas, relacionados, SIN_FILTROS, type FiltrosDelBuscador } from './motorDeBusqueda'
import { descargarDoc } from './descargarDocumento'
import { DetalleDelDocumento } from './DetalleDelDocumento'
import { BarraDePrestamo } from './BarraDePrestamo'
import { PrestamoDelDocumento } from './PrestamoDelDocumento'
import { Resaltado } from './Resaltado'
import { etapaDelDocumento } from '../administracion/repositorio'
import { VistaCompleta, type PestanaDeVista } from './VistaCompleta'

const nombreDeEtapa = (etapa: Etapa) => ETAPAS.find((e) => e.id === etapa)!.titulo.slice(4)
const ORIGENES: { id: FiltrosDelBuscador['origen']; etiqueta: string }[] = [
  { id: '', etiqueta: 'Todos' },
  { id: 'fisico', etiqueta: 'Físico' },
  { id: 'digital', etiqueta: 'Digital' },
]
const CLASE_SELECT = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm'

/**
 * La pantalla de búsqueda: se ven todos los documentos y, al escribir o elegir un filtro, la lista se acomoda sola (sin botón
 * «Aplicar»). El equipo de archivo ve todos los documentos; el Gestor y el Usuario, solo los de sus gerencias (el Usuario, además, solo los publicados).
 */
export function Buscador({ soloPublicados = false }: { soloPublicados?: boolean }) {
  const { usuario, rol } = useSesion()
  const navegar = useNavigate()
  const esGestor = rol === 'gestor' && !soloPublicados
  const limitado = !veTodo(rol)
  const { gerencias, tiposDocumentales, proveedores, usuarios } = useDatosComunes()
  const [parametros] = useSearchParams()
  const etapaPedida = ETAPAS.find((e) => e.id === parametros.get('etapa'))?.id ?? ''
  const [filtros, setFiltros] = useState<FiltrosDelBuscador>(() => ({ ...SIN_FILTROS, etapa: etapaPedida }))
  const [masFiltros, setMasFiltros] = useState(() => etapaPedida !== '')
  const [ficha, setFicha] = useState<Id | null>(null)
  // La hoja con lupa abre la vista completa (todos los documentos de la solicitud); el título, solo el panel del detalle.
  const [completa, setCompleta] = useState<PestanaDeVista | null>(null)
  // El ojo muestra el log del documento.
  const [rastro, setRastro] = useState<Documento | null>(null)
  // Los documentos marcados para pedirlos prestados juntos, en un solo pedido.
  const [cestaAbierta, setCestaAbierta] = useState(false)
  const [marcados, setMarcados] = useState<ReadonlySet<Id>>(new Set())
  // Buscar también en lo que dice cada documento por dentro (el texto leído de su PDF).
  const [conContenido, setConContenido] = useState(true)

  const consulta = useConsulta(async () => {
    const [cajas, contenidos] = await Promise.all([listarTodo(servicios.cajas), servicios.documentos.contenidos()])
    // «Ver imagen» es un permiso por gerencia (y sus subáreas) que se da en Configuración. El administrador siempre puede.
    const permisos = rol === 'administrador' ? null : await listarTodo(servicios.permisos, { filtros: { usuarioId: usuario.id } })
    // Usuario y Gestor ven la imagen solo de lo que les prestaron (o les aprobaron): el permiso «Ver imagen» ya no abre nada para ellos.
    const verImagen = permisos ? (rol === 'usuario' || rol === 'gestor' ? new Set<Id>() : gerenciasConVerImagen(permisos, gerencias)) : null
    const visibles = gerenciasVisibles(rol, permisos ?? [], gerencias)
    const [todos, solicitudes, prestamos] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes), listarTodo(servicios.prestamos)])
    const documentos = todos.filter((d) => (!soloPublicados || d.estado === 'publicado') && (!visibles || visibles.has(d.gerenciaId)))
    const gerenciaId = permisos?.find((p) => p.principal)?.gerenciaId ?? null
    return { cajas, contenidos: contenidosVisibles(contenidos, documentos, verImagen), documentos, solicitudes, prestamos, gerenciaId, visibles, verImagen }
  }, `buscador:${soloPublicados ? 'publicados' : esGestor ? 'gestor' : rol}:${usuario.id}`)

  const datos = consulta.datos
  const gerenciaPropia = datos?.gerenciaId ?? null
  const permitidas = datos?.visibles ?? null
  const conAncestros = permitidas ? new Set([...permitidas].flatMap((id) => [...idsConAncestros(id, gerencias)])) : null
  const gerenciasDelSelector = !permitidas ? gerencias : gerencias.filter((g) => permitidas.has(g.id) || conAncestros?.has(g.id))
  const sinGerencia = limitado && permitidas?.size === 0
  const propias = gerenciaPropia ? idsConSubareas(gerenciaPropia, gerencias) : null
  const conAdicionales = permitidas !== null && [...permitidas].some((id) => !propias?.has(id))
  const todasLasMias = !limitado ? undefined : sinGerencia ? 'Sin gerencia asignada' : conAdicionales ? 'Mis gerencias' : gerenciaPropia ? `Mi gerencia (${rutaGerencia(gerenciaPropia, gerencias)})` : undefined
  const nombresDeTipos = gruposVisiblesDeTipos(tiposDocumentales.filter((t) => t.visibleEnSelector !== false)).map((g) => g.grupo)
  // Los subtipos son los del Tipo documental elegido.
  const subtipos = filtros.tipo ? tiposDocumentales.filter((t) => t.visibleEnSelector !== false && grupoDe(t) === filtros.tipo).sort((a, b) => subtipoDe(a).localeCompare(subtipoDe(b), 'es')) : []
  const anios = [...new Set((datos?.documentos ?? []).map(anioDeGestion))].sort((a, b) => b.localeCompare(a))

  const activos = (Object.keys(SIN_FILTROS) as (keyof FiltrosDelBuscador)[]).filter((k) => k !== 'texto' && filtros[k] !== '')
  // Los que están a la vista en la fila de arriba no se repiten como etiqueta.
  const enMasFiltros = activos.filter((k) => k !== 'gerenciaId' && k !== 'tipo' && k !== 'origen')
  const hayAlgo = filtros.texto.trim() !== '' || activos.length > 0
  const hallazgos = datos ? buscar(filtros, { ...datos, gerencias, tiposDocumentales, proveedores, usuarios }, 'relevancia', { conContenido }) : []
  const alternarMarca = (id: Id) =>
    setMarcados((antes) => {
      const nuevo = new Set(antes)
      if (nuevo.has(id)) nuevo.delete(id)
      else nuevo.add(id)
      return nuevo
    })
  const paginas = usePaginas(hallazgos, JSON.stringify({ ...filtros, conContenido }))
  // Solo se puede buscar por dentro en los documentos de los que se leyó el texto.
  const conTexto = (datos?.documentos ?? []).filter((d) => datos?.contenidos[d.id]).length
  const palabras = palabrasBuscadas(filtros.texto)
  const cambiar = (cambio: Partial<FiltrosDelBuscador>) => setFiltros((f) => ({ ...f, ...cambio }))
  const limpiar = () => setFiltros(SIN_FILTROS)

  const tipoDe = (id: Id) => {
    const tipo = tiposDocumentales.find((t) => t.id === id)
    return tipo?.grupo && tipo.subtipo && tipo.grupo !== tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : (tipo?.nombre ?? 'Pendiente de catalogación')
  }
  const codigoDe = (d: Documento) => d.codigoDocumento ?? d.codigoBarras
  // Con el permiso «Ver imagen», o mientras la persona tiene el documento prestado.
  const entregados = documentosEntregadosA(usuario.id, datos?.prestamos ?? [])
  const puedeVer = (d: Documento) => d.estado === 'publicado' && (!datos?.verImagen || datos.verImagen.has(d.gerenciaId) || entregados.has(d.id))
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
      <div className="flex items-start justify-between gap-3">
       <div>
        <h1 tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
          {'Búsqueda Corporativa en Repositorio'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {esGestor
            ? `Consulta documentos archivados o en proceso de tu Gerencia asignada y sus subáreas${conAdicionales ? ', y de las gerencias adicionales que te dieron' : ''}.`
            : ''}
        </p>
       </div>
        <div className="flex shrink-0 gap-2">
        {(rol === 'usuario' || rol === 'gestor') && (
          <Button type="button" variant="outline" className="gap-2" onClick={() => navegar('/mis-prestamos')}>
            <History aria-hidden />
            Histórico
          </Button>
        )}
        <Button type="button" variant="outline" className="gap-2" onClick={() => setCestaAbierta(true)}>
          <ShoppingBag className="text-primary" aria-hidden />
          Cesta de Préstamo
          <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">{marcados.size}</span>
        </Button>
        </div>
      </div>

      {datos && sinGerencia && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Tu usuario todavía no tiene una Gerencia asignada. Pide al administrador que la asigne para consultar el repositorio.
        </p>
      )}

      <section className="rounded-xl border bg-card p-3" role="search" aria-label="Buscar documentos">
        <div className="grid items-center gap-2 lg:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Buscar documentos"
              autoComplete="off"
              placeholder="Escriba palabras clave, código de documento, título o descripción…"
              className="h-12 pl-9 text-sm focus-visible:border-primary focus-visible:ring-primary/30"
              value={filtros.texto}
              onChange={(e) => cambiar({ texto: e.target.value })}
            />
          </div>
          <Button type="button" variant={masFiltros ? 'secondary' : 'outline'} className="h-12 px-5" aria-expanded={masFiltros} onClick={() => setMasFiltros(!masFiltros)}>
            <SlidersHorizontal aria-hidden />
            Búsqueda Avanzada
            {enMasFiltros.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">{enMasFiltros.length}</span>}
          </Button>
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs">
          <Checkbox aria-label="Incluir búsqueda en contenido OCR" checked={conContenido} onCheckedChange={(valor) => setConContenido(valor === true)} />
          <Search className="size-4 text-primary" aria-hidden />
          <span className="font-medium">Incluir búsqueda en contenido OCR</span>
          {datos && (
            <span className="text-muted-foreground">
              · {conTexto} de {datos.documentos.length} documentos con texto leído
            </span>
          )}
        </label>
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
            <Filtro titulo="Gerencia">
          <SelectorGerencia
            aria-label="Gerencia"
            className="h-10 w-full bg-background text-sm"
            gerencias={gerenciasDelSelector}
            textoVacio={todasLasMias}
            valor={filtros.gerenciaId || null}
            alCambiar={(id) => cambiar({ gerenciaId: id ?? '' })}
            noElegible={(id) => (permitidas && !permitidas.has(id) ? 'Fuera del alcance asignado' : null)}
            deshabilitado={sinGerencia}
            permiteVaciar
          />            </Filtro>
            <Filtro titulo="Tipo documental">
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
            </Filtro>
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
            {marcados.size > 0 && !cestaAbierta && (
              <div role="status" className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-xl border bg-card px-5 py-3 shadow-lg">
                <span className="text-sm font-medium">
                  {marcados.size} {marcados.size === 1 ? 'documento seleccionado' : 'documentos seleccionados'}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setMarcados(new Set())}>
                  Vaciar
                </Button>
                <Button type="button" size="sm" onClick={() => setCestaAbierta(true)}>
                  Revisar y enviar
                </Button>
              </div>
            )}
            <BarraDePrestamo
              documentos={(datos?.documentos ?? []).filter((d) => marcados.has(d.id) && motivoNoSePuedePedir(d, datos?.prestamos ?? [], usuario.id) === null)}
              codigo={codigoDe}
              ubicacion={(d) => ubicacionDe(d, datos?.cajas ?? [])}
              candidatos={(datos?.documentos ?? []).filter((d) => motivoNoSePuedePedir(d, datos?.prestamos ?? [], usuario.id) === null)}
              alAgregar={alternarMarca}
              abierto={cestaAbierta}
              alCambiarAbierto={setCestaAbierta}
              alQuitar={alternarMarca}
              alVaciar={() => setMarcados(new Set())}
              alEnviar={() => {
                setMarcados(new Set())
                consulta.reintentar()
              }}
            />
            {hallazgos.length === 0 ? (
              <div className="border-t px-4 py-10 text-center">
                <p className="text-sm font-medium">No encontramos documentos con eso.</p>
                <p className="text-sm text-muted-foreground">Prueba con menos palabras o quita algún filtro.</p>
              </div>
            ) : (
              <ul className="divide-y border-t">
                {paginas.filas.map((h) => {
                  const d = h.documento
                  const codigo = codigoDe(d)
                  const verDocumento = puedeVer(d)
                  const empresa = empresaDe(d, proveedores)
                  const contrato = numeroDeContrato(d)
                  const gestor = limitado ? '' : (usuarios.find((u) => u.id === d.gestorId)?.nombre ?? '')
                  return (
                    <li key={d.id} className="px-4 py-3 hover:bg-muted/30">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                          <button type="button" onClick={() => (limitado ? navegar(rutaDe({ pantallaId: 'detalle-documento-entrega', parametros: { documentoId: d.id }, filtros: { desde: 'busqueda' } })) : (setCompleta(null), setFicha(d.id)))} className="text-left text-[15px] font-semibold text-sky-700 hover:underline">
                            <Resaltado texto={d.titulo} palabras={palabras} />
                          </button>
                          <span className={`inline-flex items-center gap-1 text-xs font-semibold ${d.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'}`}>
                            <FileText className="size-3" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[d.formato]}
                          </span>
                          {exigePdf(tiposDocumentales.find((t) => t.id === d.tipoDocumentalId), d.formato) ? (
                            <ImageIcon className="size-4 text-primary" aria-label="Requiere digitalización" role="img">
                              <title>Requiere digitalización</title>
                            </ImageIcon>
                          ) : (
                            <ImageOff className="size-4 text-muted-foreground" aria-label="No requiere digitalización" role="img">
                              <title>No requiere digitalización</title>
                            </ImageOff>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <PrestamoDelDocumento compacto documento={d} prestamos={datos?.prestamos ?? []} alCambiar={consulta.reintentar} codigo={codigo} marcado={marcados.has(d.id)} alAlternar={() => alternarMarca(d.id)} yaPuedeVer={puedeVer(d)} />
                          {!limitado && (
                            <Button type="button" variant="ghost" size="icon-sm" title="Log del documento" aria-label={`Ver log de ${codigo}`} className="text-primary hover:text-primary" onClick={() => setRastro(d)}>
                              <Eye aria-hidden />
                            </Button>
                          )}
                          {verDocumento && (
                            <>
                              <Button type="button" variant="ghost" size="icon-sm" title="Ver documento" aria-label={`Ver documento ${codigo}`} onClick={() => { setCompleta('imagen'); setFicha(d.id) }}>
                                <FileSearch aria-hidden />
                              </Button>
                              {!limitado && (
                                <Button type="button" variant="ghost" size="icon-sm" title="Descargar" aria-label={`Descargar ${codigo}`} onClick={() => void descargarDoc(d, tiposDocumentales)}>
                                  <Download aria-hidden />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <p className="mt-0.5 text-sm">
                        <Dato etiqueta="Fecha">{formatearFecha(fechaDe(d))}</Dato>
                        <span className="mx-2 text-muted-foreground/50" aria-hidden>
                          ·
                        </span>
                        <Dato etiqueta="Tema">{tipoDe(d.tipoDocumentalId)}</Dato>
                      </p>

                      <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                        <Dato etiqueta="Estado">
                          <span className={`font-semibold ${COLOR_ETAPA[h.etapa]}`}>{nombreDeEtapa(h.etapa)}</span>
                        </Dato>
                        <Dato etiqueta="Cód. documento">
                          <span className="font-mono font-semibold">
                            <Resaltado texto={d.codigoDocumento ?? (d.estado === 'borrador' ? 'En catalogación' : d.codigoBarras)} palabras={palabras} />
                          </span>
                        </Dato>
                        <Dato etiqueta="Cód. solicitud">
                          <span className="font-mono font-medium text-primary">{h.solicitud ? h.solicitud.codigoGenerico.replace(/^SOL-/, '') : '—'}</span>
                        </Dato>
                        <Dato etiqueta="Gerencia">
                          <span className="font-mono">{rutaGerencia(d.gerenciaId, gerencias)}</span>
                        </Dato>
                        <Dato etiqueta="Ubicación">
                          <span className="inline-flex items-start gap-1">
                            <MapPin className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden />
                            {ubicacionDe(d, datos?.cajas ?? [])}
                          </span>
                        </Dato>
                        {empresa && (
                          <Dato etiqueta="Empresa">
                            <Resaltado texto={empresa} palabras={palabras} />
                          </Dato>
                        )}
                        {contrato && (
                          <Dato etiqueta="Contrato">
                            <Resaltado texto={contrato} palabras={palabras} />
                          </Dato>
                        )}
                        {gestor && <Dato etiqueta="Gestor">{gestor}</Dato>}
                      </div>

                      {h.coincideEn.length > 0 && (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          Coincide en: <span className="font-medium text-foreground">{h.coincideEn.join(', ')}</span>
                        </p>
                      )}
                      {h.fragmento && (
                        <p className="mt-1.5 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs leading-relaxed">
                          <span className="font-semibold">En el contenido: </span>
                          <Resaltado texto={h.fragmento} palabras={palabras} />
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <Paginacion {...paginas} />
          </section>
        )}
      </EstadoBloque>

      <Sheet open={elegido !== undefined} onOpenChange={(abierto) => !abierto && setFicha(null)}>
        <SheetContent side="right" className={`flex w-full flex-col gap-0 overflow-hidden bg-white p-0 ${completa ? 'sm:max-w-5xl' : 'sm:max-w-md'}`}>
          {elegido && datos && (() => {
            const detalle = (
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
              alVerDocumento={puedeVer(elegido) ? () => setCompleta('imagen') : undefined}
              prestamos={datos.prestamos}
              alCambiarPrestamos={consulta.reintentar}
              marcadoParaPrestamo={marcados.has(elegido.id)}
              alAlternarPrestamo={() => alternarMarca(elegido.id)}
              alCerrar={() => setFicha(null)}
            />
            )
            if (!completa) return detalle
            return (
              <VistaCompleta
                documentos={datos.documentos.filter((x) => x.solicitudId === elegido.solicitudId && x.estado !== 'anulado')}
                activo={elegido}
                pestana={completa}
                codigo={codigoDe}
                puedeVerImagen={puedeVer(elegido)}
                alElegir={setFicha}
                alCambiarPestana={setCompleta}
              >
                {detalle}
              </VistaCompleta>
            )
          })()}
        </SheetContent>
      </Sheet>

      <PanelLogDocumento documento={rastro} solicitud={datos?.solicitudes.find((x) => x.id === rastro?.solicitudId)?.codigoGenerico ?? ''} alCerrar={() => setRastro(null)} />
    </div>
  )
}

/** Dónde está: la caja con su cosido y su lugar o, si no tiene caja, lo que corresponda a su origen. */
function ubicacionDe(documento: Documento, cajas: readonly Caja[]): string {
  const actual = cajaActualDe(documento, cajas)
  if (!actual) return documento.formato === 'digital' ? 'Repositorio digital' : 'Sin caja todavía'
  return [ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso], `Caja ${actual.caja.numero}`, actual.contenedor, actual.caja.ubicacion].filter(Boolean).join(' · ')
}

/** «Etiqueta: valor»: la etiqueta en gris y el dato en el color normal. */
function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <span>
      <span className="text-muted-foreground">{etiqueta}: </span>
      {children}
    </span>
  )
}

function Filtro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-xs font-semibold">{titulo}</span>
      {children}
    </div>
  )
}
