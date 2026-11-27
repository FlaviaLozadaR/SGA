import { textoSinResponsable } from '@/modelo'
import { Eye, FileText, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { idsConAncestros, idsConSubareas } from '@/lib/gerencias'
import { gruposVisiblesDeTipos } from '@/lib/tiposDocumentales'
import { ETIQUETAS_PROCESO_DE_CAJA, type Caja, type Documento, type FormatoSolicitud } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { paginarEntrega, rutaDeCodigos } from '../documentos/entrega'
import { ETAPAS, type Etapa } from '../inicio/etapas'
import { cargarVistaDeLaGerencia } from '../inicio/gerenciaDelGestor'
import { buscarEnRepositorio, FILTROS_REPOSITORIO_VACIOS, type FiltrosRepositorio, type ResultadoRepositorio } from './repositorio'

const COLOR_ETAPA: Record<Etapa, string> = {
  recoleccion: 'text-orange-600',
  ingreso: 'text-sky-600',
  procesamiento: 'text-teal-600',
  calidad: 'text-amber-600',
  digitalizacion: 'text-sky-600',
  archivo: 'text-emerald-600',
}

/**
 * «Búsqueda en repositorio» del equipo de archivo y del Gestor. El Gestor ve solo su Gerencia y sus subáreas; «Ver ficha» abre
 * el detalle del documento. Solo se mira: no se cambia nada.
 */
export function PantallaBusquedaRepositorio() {
  const { usuario, rol } = useSesion()
  const esGestor = rol === 'gestor'
  const { gerencias, tiposDocumentales, proveedores, usuarios } = useDatosComunes()
  const [parametros] = useSearchParams()
  const etapaInicial = ETAPAS.find((item) => item.id === parametros.get('etapa'))?.id ?? ''
  const [filtros, setFiltros] = useState<FiltrosRepositorio>(() => ({
    ...FILTROS_REPOSITORIO_VACIOS,
    gerenciaId: esGestor ? '' : 'g-peb',
    etapa: etapaInicial,
  }))
  const [pagina, setPagina] = useState(1)
  const [ficha, setFicha] = useState<ResultadoRepositorio | null>(null)

  useEffect(() => {
    setFiltros((actuales) => ({ ...actuales, gerenciaId: rol === 'gestor' ? '' : 'g-peb' }))
    setPagina(1)
  }, [usuario.id, rol])

  const consulta = useConsulta(async () => {
    const cajas = await listarTodo(servicios.cajas)
    if (esGestor) {
      const vista = await cargarVistaDeLaGerencia(servicios, usuario)
      return { cajas, documentos: vista.documentos, solicitudes: vista.solicitudes, gerenciaId: vista.gerenciaId }
    }
    const [documentos, solicitudes] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    return { cajas, documentos, solicitudes, gerenciaId: null }
  }, `busqueda-repositorio:${esGestor ? usuario.id : rol}`)

  const gerenciaDelGestor = consulta.datos?.gerenciaId ?? null
  const gerenciasPermitidas = useMemo(
    () => (esGestor && gerenciaDelGestor ? idsConSubareas(gerenciaDelGestor, gerencias) : new Set<string>()),
    [esGestor, gerenciaDelGestor, gerencias],
  )
  const gerenciasDelSelector = useMemo(() => {
    if (!esGestor) return gerencias
    if (!gerenciaDelGestor) return []
    const ancestros = idsConAncestros(gerenciaDelGestor, gerencias)
    return gerencias.filter((gerencia) => gerenciasPermitidas.has(gerencia.id) || ancestros.has(gerencia.id))
  }, [esGestor, gerenciaDelGestor, gerencias, gerenciasPermitidas])

  // Los mismos Tipos documentales que se ofrecen al catalogar, en el mismo orden.
  const nombresDeTipos = useMemo(() => gruposVisiblesDeTipos(tiposDocumentales.filter((t) => t.visibleEnSelector !== false)).map((g) => g.grupo), [tiposDocumentales])

  const resultados = useMemo(
    () => (consulta.datos ? buscarEnRepositorio(consulta.datos.documentos, consulta.datos.solicitudes, filtros, { gerencias, tiposDocumentales, proveedores }) : []),
    [consulta.datos, filtros, gerencias, tiposDocumentales, proveedores],
  )
  const { filas, total, pagina: actual, totalPaginas } = paginarEntrega(resultados, pagina)
  const cambiar = (cambio: Partial<typeof filtros>) => {
    setFiltros({ ...filtros, ...cambio })
    setPagina(1)
  }
  const seleccionarOrigen = (origen: FormatoSolicitud) => cambiar({ origen: filtros.origen === origen ? '' : origen })
  const seleccionarEtapa = (etapa: Etapa) => cambiar({ etapa: filtros.etapa === etapa ? '' : etapa })
  const tipoDe = (id: string) => {
    const tipo = tiposDocumentales.find((item) => item.id === id)
    return tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? 'Pendiente de catalogación'
  }
  /** Dónde está el documento: el proceso y la ubicación son los de su caja. */
  const dondeEsta = (documento: Documento) => datosDeUbicacion(documento, consulta.datos?.cajas ?? [])
  const codigoVisible = (r: ResultadoRepositorio) =>
    r.documento.codigoDocumento ?? (r.documento.estado === 'borrador' ? 'En catalogación' : r.documento.codigoBarras)
  const codigoSolicitudVisible = (codigo: string) => codigo.replace(/^SOL-/, '')
  const etiquetaEtapa = (etapa: Etapa) => ETAPAS.find((item) => item.id === etapa)!.titulo.slice(4)
  const responsableDe = (r: ResultadoRepositorio) => {
    const responsableId = r.solicitud?.estado === 'en_calidad' ? r.solicitud.responsableId : (r.solicitud?.responsableId ?? r.documento.gestorId)
    return responsableId ? usuarios.find((usuario) => usuario.id === responsableId)?.nombre ?? responsableId : r.solicitud ? textoSinResponsable(r.solicitud) : 'Pendiente de asignar'
  }

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
          Búsqueda en Repositorio
        </h1>
        <p className="text-sm text-muted-foreground">
          {esGestor
            ? 'Consulta documentos archivados o en proceso de tu Gerencia asignada y sus subáreas.'
            : 'Consulte documentos archivados o en proceso por código de documento, código de solicitud, gerencia o tipo documental.'}
        </p>
      </div>

      {esGestor && consulta.datos && gerenciaDelGestor === null && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Tu usuario todavía no tiene una Gerencia asignada. Pide al administrador que la asigne para consultar el repositorio.
        </p>
      )}

      <div className="grid gap-2 rounded-xl border bg-card p-3 lg:grid-cols-[1fr_16rem_16rem]" role="search">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar documentos"
            placeholder="Buscar por código (2026-0001 / DOC-), título o referencia…"
            className="h-10 pl-9 text-sm"
            value={filtros.texto}
            onChange={(e) => cambiar({ texto: e.target.value })}
          />
        </div>
        <SelectorGerencia
          aria-label="Gerencia propietaria"
          className="h-10 bg-background text-sm"
          gerencias={gerenciasDelSelector}
          textoVacio={
            esGestor
              ? gerenciaDelGestor
                ? `Todas las Gerencias (${rutaDeCodigos(gerenciaDelGestor, gerencias)})`
                : 'Sin gerencia asignada'
              : undefined
          }
          valor={filtros.gerenciaId === (esGestor ? '' : 'g-peb') ? null : filtros.gerenciaId}
          alCambiar={(id) => cambiar({ gerenciaId: id ?? (esGestor ? '' : 'g-peb') })}
          noElegible={(id) => (esGestor && !gerenciasPermitidas.has(id) ? 'Fuera del alcance asignado' : null)}
          deshabilitado={esGestor && !gerenciaDelGestor}
          permiteVaciar
        />
        <SelectorFiltrable
          aria-label="Tipo documental"
          className="h-10 bg-background"
          opciones={nombresDeTipos}
          valor={filtros.tipo}
          alCambiar={(tipo) => cambiar({ tipo })}
          textoTodos="Todos los Tipos"
          placeholderBusqueda="Buscar tipo documental…"
          textoSinResultados="No hay tipos con ese nombre."
        />
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Resultados">
            <p className="flex flex-wrap items-center gap-x-1 px-4 py-2.5 text-xs text-muted-foreground">
              Resultados encontrados: <strong className="text-foreground">{total}</strong>
              <span aria-hidden="true">·</span>
              <span>Haz clic en Origen o Estado para filtrar; puedes combinar ambos.</span>
            </p>
            {(filtros.origen || filtros.etapa) && (
              <div className="flex flex-wrap items-center gap-1.5 border-t px-4 py-2 text-xs" aria-label="Filtros de tabla">
                <span className="mr-1 text-muted-foreground">Filtros activos:</span>
                {filtros.origen && (
                  <Button type="button" variant="outline" size="xs" aria-label="Quitar filtro de origen" onClick={() => cambiar({ origen: '' })}>
                    Origen: {ETIQUETAS_FORMATO_SOLICITUD[filtros.origen]} ×
                  </Button>
                )}
                {filtros.etapa && (
                  <Button type="button" variant="outline" size="xs" aria-label="Quitar filtro de estado" onClick={() => cambiar({ etapa: '' })}>
                    Estado: {etiquetaEtapa(filtros.etapa)} ×
                  </Button>
                )}
                <Button type="button" variant="ghost" size="xs" onClick={() => cambiar({ origen: '', etapa: '' })}>
                  Limpiar filtros
                </Button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm leading-snug">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. Documento', 'Cód. Solicitud', 'Título / Tipo', 'Gerencia Propietaria', 'Origen', 'Estado', 'Ficha'].map((t) => (
                      <th key={t} scope="col" className="whitespace-nowrap px-3 py-2">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.map((r) => {
                    const etapa = ETAPAS.find((e) => e.id === r.etapa)!
                    const Icono = etapa.icono
                    return (
                      <tr key={r.documento.id} className="border-b last:border-0">
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold">{codigoVisible(r)}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-medium text-primary">
                          {r.solicitud ? codigoSolicitudVisible(r.solicitud.codigoGenerico) : '—'}
                        </td>
                        <td className="min-w-56 px-3 py-3">
                          <span className="block font-medium">{r.documento.titulo}</span>
                          <span className="text-xs text-muted-foreground">{tipoDe(r.documento.tipoDocumentalId)}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {dondeEsta(r.documento).map(([etiqueta, valor]) => (
                              <span key={etiqueta} className="mr-3 inline-block">
                                {etiqueta}: <span className="font-mono text-foreground">{valor}</span>
                              </span>
                            ))}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{rutaDeCodigos(r.documento.gerenciaId, gerencias)}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-pressed={filtros.origen === r.documento.formato}
                            aria-label={`Filtrar por origen ${ETIQUETAS_FORMATO_SOLICITUD[r.documento.formato]}`}
                            className={`${r.documento.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'} ${filtros.origen === r.documento.formato ? 'bg-primary/10 font-semibold ring-1 ring-primary/30' : ''}`}
                            onClick={() => seleccionarOrigen(r.documento.formato)}
                          >
                            <FileText className="size-3" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[r.documento.formato]}
                          </Button>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-pressed={filtros.etapa === r.etapa}
                            aria-label={`Filtrar por estado ${etiquetaEtapa(r.etapa)}`}
                            className={`${COLOR_ETAPA[r.etapa]} ${filtros.etapa === r.etapa ? 'bg-primary/10 font-semibold ring-1 ring-primary/30' : 'font-semibold'}`}
                            onClick={() => seleccionarEtapa(r.etapa)}
                          >
                            <Icono className="size-3" aria-hidden />
                            {etiquetaEtapa(r.etapa)}
                          </Button>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setFicha(r)}
                            aria-label={`Ver ficha de ${codigoVisible(r)}`}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <Eye className="size-3" aria-hidden />
                            Ver ficha
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {total === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        Ningún documento coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {totalPaginas > 1 && (
              <div className="flex items-center justify-between border-t px-4 py-2 text-xs">
                <span className="text-muted-foreground">
                  Página {actual} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="xs" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>
                    Anterior
                  </Button>
                  <Button variant="outline" size="xs" disabled={actual >= totalPaginas} onClick={() => setPagina(actual + 1)}>
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </EstadoBloque>

      <Sheet open={ficha !== null} onOpenChange={(abierto) => !abierto && setFicha(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[350px]">
          {ficha && (
            <>
              <div className="border-b px-5 pt-5 pb-4 pr-12">
                <p className="font-mono text-xs font-semibold text-emerald-700">{codigoVisible(ficha)}</p>
                <SheetTitle className="mt-1 text-base leading-6">{ficha.documento.titulo}</SheetTitle>
                <SheetDescription className="mt-1 text-xs">
                  {ficha.solicitud ? `Solicitud ${codigoSolicitudVisible(ficha.solicitud.codigoGenerico)}` : 'Sin solicitud asociada'}
                </SheetDescription>
              </div>

              <dl className="flex-1 divide-y overflow-y-auto px-5 text-xs">
                <DatoFicha etiqueta="Código de Solicitud">
                  {ficha.solicitud ? codigoSolicitudVisible(ficha.solicitud.codigoGenerico) : '—'}
                </DatoFicha>
                <DatoFicha etiqueta="Tipo Documental">{tipoDe(ficha.documento.tipoDocumentalId)}</DatoFicha>
                <DatoFicha etiqueta="Gerencia Propietaria">{rutaDeCodigos(ficha.documento.gerenciaId, gerencias)}</DatoFicha>
                <DatoFicha etiqueta="Etapa Actual">
                  <span className={`font-semibold ${COLOR_ETAPA[ficha.etapa]}`}>{etiquetaEtapa(ficha.etapa)}</span>
                </DatoFicha>
                <DatoFicha etiqueta="Responsable Tratante">{responsableDe(ficha)}</DatoFicha>
                <DatoFicha etiqueta="Solicitante Original">{ficha.solicitud?.solicitante ?? '—'}</DatoFicha>
                {dondeEsta(ficha.documento).map(([etiqueta, valor]) => (
                  <DatoFicha key={etiqueta} etiqueta={etiqueta}>
                    <span className="font-mono">{valor}</span>
                  </DatoFicha>
                ))}
              </dl>

              <div className="mt-auto border-t p-4">
                <Button className="h-9 w-full text-sm" onClick={() => setFicha(null)}>
                  Cerrar Vista Previa
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function datosDeUbicacion(documento: Documento, cajas: readonly Caja[]): [string, string][] {
  const actual = cajaActualDe(documento, cajas)
  return [
    ...(actual
      ? ([
          ['Proceso', ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso]],
          ['Ubicación', actual.caja.ubicacion || '—'],
          ['Caja', actual.caja.numero],
          ['Contenedor', actual.contenedor || '—'],
        ] as [string, string][])
      : []),
    ['Código de barras', documento.codigoBarras],
  ]
}

function DatoFicha({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="max-w-[60%] text-right font-medium">{children}</dd>
    </div>
  )
}
