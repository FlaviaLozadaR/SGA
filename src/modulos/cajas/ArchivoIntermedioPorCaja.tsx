import { paginarEntrega } from '@/modulos/documentos/entrega'
import { Paginacion } from '@/components/comunes/Paginacion'
import { ArrowLeft, ArrowRightLeft, ChevronDown, ChevronRight, Columns2, Package, ScrollText, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { esArchivoIntermedio, puedeEnCajas, type Caja, type Documento, type Id } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { BotonEnviarAExterno } from './BotonEnviarAExterno'
import { DialogoEnviarAExterno, DialogoMoverACaja } from './DialogosDeArchivoIntermedio'
import { OrganizarArchivoIntermedio } from './OrganizarArchivoIntermedio'
import { PanelLogCaja } from './PanelLogCaja'
import { PanelLogDocumento } from './PanelLogDocumento'
import { analizarEnvio, ubicarDocumentos, type Seleccion, type Ubicado } from './seleccionDeCajas'

const SIN_CAJA = 'sin-caja'

/**
 * Archivo Intermedio visto por caja: cada una con sus cocidos y sus documentos. Aquí se marca para moverlos a otra caja o para
 * enviar cajas y cocidos a Archivo Externo. La solicitud es solo una referencia de cada documento. `texto` filtra la lista.
 */
export function ArchivoIntermedioPorCaja({ texto, alCambiar, soloEnvio = false, seleccionCompartida }: { texto: string; alCambiar: () => void; soloEnvio?: boolean; seleccionCompartida?: Seleccion }) {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  // Con `soloEnvio` (en Operaciones) no se mueve ni se organiza: solo se envía a Archivo Externo.
  const puedeMover = !soloEnvio && puedeEnCajas('modificar', actor.rol)
  const puedeEnviar = actor.rol === 'colaborador' || actor.rol === 'auxiliar' || actor.rol === 'administrador'
  const [gerenciaId, setGerencia] = useState('')
  const [propios, setPropios] = useState<ReadonlySet<string>>(new Set())
  const marcados = seleccionCompartida?.marcados ?? propios
  const setMarcados = seleccionCompartida?.alMarcar ?? setPropios
  const [cerradas, setCerradas] = useState<ReadonlySet<string>>(new Set())
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set())
  const [moviendo, setMoviendo] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [conLog, setConLog] = useState<Caja | null>(null)
  const [rastro, setRastro] = useState<{ documento: Documento; solicitud: string } | null>(null)
  const [organizando, setOrganizando] = useState<Caja | 'marcados' | null>(null)
  // El buscador propio de cada caja abierta.
  const [enCada, setEnCada] = useState<Record<string, string>>({})
  // La página de la lista de cajas y la de los documentos de cada caja abierta.
  const [paginaDeCajas, setPaginaDeCajas] = useState(1)
  const [paginaEnCada, setPaginaEnCada] = useState<Record<string, number>>({})

  const consulta = useConsulta(async () => {
    const [cajas, documentos, solicitudes] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    const solicitudDe = new Map(solicitudes.map((s) => [s.id, s]))
    const todos = ubicarDocumentos(documentos, cajas, solicitudes)
    const digitales = documentos.filter((d) => esArchivoIntermedio(d) && solicitudDe.get(d.solicitudId)?.formato === 'digital')
    return { cajas, todos, digitales, solicitudDe }
  }, 'archivo-intermedio-por-caja')

  const terminar = () => {
    setMarcados(new Set())
    consulta.reintentar()
    alCambiar()
  }

  if (organizando) {
    return (
      <div className="space-y-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOrganizando(null)
            terminar()
          }}
        >
          <ArrowLeft aria-hidden />
          Volver a las cajas
        </Button>
        <OrganizarArchivoIntermedio {...(organizando === 'marcados' ? {} : { gerenciaInicial: organizando.gerenciaId, cajaInicial: organizando.id })} traidos={[...marcados]} />
      </div>
    )
  }

  const datos = consulta.datos
  const codigoDeSolicitud = (u: Ubicado) => datos?.solicitudDe.get(u.documento.solicitudId)?.codigoGenerico.replace(/^SOL-/, '') ?? '—'
  const enIntermedio = (datos?.todos ?? []).filter((u) => esArchivoIntermedio(u.documento))
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  const visibles = enIntermedio.filter(
    (u) =>
      (gerenciaId === '' || u.documento.gerenciaId === gerenciaId || u.caja?.gerenciaId === gerenciaId) &&
      palabras.every((p) => normalizarTexto(`${u.documento.codigoDocumento ?? ''} ${u.documento.codigoBarras} ${u.documento.titulo} ${codigoDeSolicitud(u)} ${u.caja?.numero ?? ''} ${u.cocido}`).includes(p)),
  )
  const grupos = [...new Set(visibles.map((u) => u.caja?.id ?? SIN_CAJA))]
    .map((clave) => ({ clave, caja: visibles.find((u) => (u.caja?.id ?? SIN_CAJA) === clave)!.caja, documentos: visibles.filter((u) => (u.caja?.id ?? SIN_CAJA) === clave) }))
    .sort((a, b) => Number(!a.caja) - Number(!b.caja) || (a.caja?.numero ?? '').localeCompare(b.caja?.numero ?? '', undefined, { numeric: true }))
  const deCajas = paginarEntrega(grupos, paginaDeCajas)
  // La de cada documento y la de su caja, que es la que se lee en la lista.
  const gerenciasConDocumentos = [...new Set(enIntermedio.flatMap((u) => [u.documento.gerenciaId, ...(u.caja ? [u.caja.gerenciaId] : [])]))]

  // Cuenta todo lo marcado, también lo que un filtro deje fuera de la vista.
  const seleccion = enIntermedio.filter((u) => marcados.has(u.documento.id))
  const envio = analizarEnvio(new Set(seleccion.map((u) => u.documento.id)), datos?.todos ?? [])
  const gerenciasMarcadas = [...new Set(seleccion.map((u) => u.documento.gerenciaId))]
  const motivoNoMover = seleccion.length === 0 ? 'Marca documentos.' : gerenciasMarcadas.length > 1 ? 'Marca documentos de una sola gerencia.' : null
  // Hay algo marcado: se explica por qué un botón no se puede usar.
  const aviso = seleccion.length === 0 ? null : (envio.motivo ?? (puedeMover && gerenciasMarcadas.length > 1 ? 'Para cambiar de caja o cocido, marca documentos de una sola gerencia.' : null))

  const alternar = (conjunto: ReadonlySet<string>, ids: readonly Id[], marcar: boolean) => {
    const siguiente = new Set(conjunto)
    for (const id of ids) {
      if (marcar) siguiente.add(id)
      else siguiente.delete(id)
    }
    return siguiente
  }
  const casilla = (ids: Id[], etiqueta: string) =>
    (puedeMover || puedeEnviar) && (
      <input type="checkbox" aria-label={etiqueta} checked={ids.length > 0 && ids.every((id) => marcados.has(id))} onChange={(e) => setMarcados(alternar(marcados, ids, e.target.checked))} />
    )

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() => (
        <section className="space-y-3" aria-label="Archivo Intermedio">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="w-64">
              <SelectorFiltrable
                aria-label="Gerencia"
                className="bg-background"
                opciones={gerenciasConDocumentos.map((id) => rutaGerencia(id, gerencias))}
                valor={gerenciaId ? rutaGerencia(gerenciaId, gerencias) : ''}
                alCambiar={(ruta) => setGerencia(gerenciasConDocumentos.find((id) => rutaGerencia(id, gerencias) === ruta) ?? '')}
                textoTodos="Todas las gerencias"
                placeholderBusqueda="Buscar gerencia…"
                textoSinResultados="No hay gerencias con ese nombre."
              />
            </div>
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">{seleccion.length > 0 ? (
                <>
                  <strong className="text-foreground">
                    {seleccion.length} {seleccion.length === 1 ? 'marcado' : 'marcados'}.
                  </strong>{' '}
                  {aviso}{' '}
                  <button type="button" className="font-medium text-primary underline" onClick={() => setMarcados(new Set())}>
                    Quitar selección
                  </button>
                </>
              ) : (
                soloEnvio ? 'Marca cajas, cocidos o documentos para enviarlos a Archivo Externo.' : 'Marca cajas, cocidos o documentos. El buscador de arriba encuentra por solicitud, documento o caja.'
              )}</p>
            {puedeMover && (
              <Button type="button" variant="outline" disabled={motivoNoMover !== null} onClick={() => setMoviendo(true)}>
                <ArrowRightLeft aria-hidden />
                Cambiar de caja o cocido
              </Button>
            )}
            {puedeMover && seleccion.length > 0 && (
              <Button type="button" variant="outline" onClick={() => setOrganizando('marcados')}>
                <Columns2 aria-hidden />
                Organizar lo marcado
              </Button>
            )}
            {puedeEnviar && (
              <BotonEnviarAExterno deshabilitado={envio.motivo !== null} marcados={seleccion.length} alPulsar={() => setEnviando(true)} />
            )}
          </div>

          <ul className="space-y-2">
            {deCajas.filas.map(({ clave, caja, documentos }) => {
              // Al buscar, todo se muestra abierto.
              const abierta = palabras.length > 0 ? !cerradas.has(clave) : abiertas.has(clave)
              const alternarCaja = () => {
                if (palabras.length > 0) setCerradas(alternar(cerradas, [clave], abierta))
                else setAbiertas(alternar(abiertas, [clave], !abierta))
              }
              const ids = documentos.map((u) => u.documento.id)
              // Dentro de la caja: por código, descripción, solicitud o cocido. Lo marcado se conserva aunque se deje de ver.
              const buscado = enCada[clave] ?? ''
              const pedidas = normalizarTexto(buscado).split(/\s+/).filter(Boolean)
              const encontrados = documentos.filter((u) => pedidas.every((p) => normalizarTexto(`${u.documento.codigoDocumento ?? ''} ${u.documento.codigoBarras} ${u.documento.titulo} ${codigoDeSolicitud(u)} ${u.cocido}`).includes(p)))
              // De a 15, en el orden de sus cocidos.
              const enOrden = [...encontrados].sort((a, b) => a.cocido.localeCompare(b.cocido, 'es', { numeric: true }))
              const suPagina = paginarEntrega(enOrden, paginaEnCada[clave] ?? 1)
              const cocidos = [...new Set(suPagina.filas.map((u) => u.cocido))]
              const deOtrasEtapas = caja ? (datos?.todos ?? []).filter((u) => u.caja?.id === caja.id && !esArchivoIntermedio(u.documento)).length : 0
              const nombre = caja ? `Caja ${caja.numero}` : 'Sin caja'
              return (
                <li key={clave} className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    {casilla(ids, `Marcar ${nombre}`)}
                    <button type="button" aria-expanded={abierta} onClick={alternarCaja} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                      {abierta ? <ChevronDown className="size-4 shrink-0" aria-hidden /> : <ChevronRight className="size-4 shrink-0" aria-hidden />}
                      <span className="text-sm font-semibold">
                        {caja ? (
                          <>
                            Caja <span className="font-mono text-primary">{caja.numero}</span>
                          </>
                        ) : (
                          'Sin caja'
                        )}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {caja ? `${rutaGerencia(caja.gerenciaId, gerencias)}${caja.ubicacion ? ` · ${caja.ubicacion}` : ''} · ` : ''}
                        {documentos.length} {documentos.length === 1 ? 'documento' : 'documentos'}
                        {deOtrasEtapas > 0 ? ` · además ${deOtrasEtapas} de otras etapas` : ''}
                      </span>
                      {ids.some((id) => marcados.has(id)) && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-primary">{ids.filter((id) => marcados.has(id)).length} marcados</span>
                      )}
                    </button>
                    {caja && (
                      <>
                        {puedeMover && caja.estado !== 'cerrada' && (
                          <Button type="button" variant="outline" size="sm" onClick={() => setOrganizando(caja)}>
                            <Columns2 aria-hidden />
                            Organizar
                          </Button>
                        )}
                        <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${caja.numero}`} onClick={() => setConLog(caja)}>
                          <ScrollText aria-hidden />
                        </Button>
                      </>
                    )}
                  </div>
                  {abierta && (
                    <div className="flex flex-wrap items-center gap-3 border-t px-4 py-2">
                      <div className="relative w-full max-w-md">
                        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                        <Input
                          type="search"
                          aria-label={`Buscar en ${nombre}`}
                          placeholder="Buscar código, descripción, solicitud o cocido…"
                          className="h-9 pl-8 text-sm"
                          value={buscado}
                          onChange={(e) => {
                            setEnCada((actuales) => ({ ...actuales, [clave]: e.target.value }))
                            setPaginaEnCada((actuales) => ({ ...actuales, [clave]: 1 }))
                          }}
                        />
                      </div>
                      {pedidas.length > 0 && (
                        <>
                          <span className="text-xs text-muted-foreground">
                            {encontrados.length} de {documentos.length}
                          </span>
                          {encontrados.length > 0 && (puedeMover || puedeEnviar) && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setMarcados(alternar(marcados, encontrados.map((u) => u.documento.id), true))}>
                              Marcar los encontrados
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {abierta && encontrados.length === 0 && <p className="border-t px-4 py-3 text-xs text-muted-foreground">Ningún documento de esta caja coincide.</p>}
                  {abierta &&
                    cocidos.map((cocido) => {
                      const suyos = encontrados.filter((u) => u.cocido === cocido)
                      const aLaVista = suPagina.filas.filter((u) => u.cocido === cocido)
                      return (
                        <div key={cocido} className="border-t">
                          <label className="flex items-center gap-2 bg-muted/40 py-1.5 pr-4 pl-10 text-xs">
                            {casilla(
                              suyos.map((u) => u.documento.id),
                              `Marcar ${cocido || 'sin cocido'} de ${nombre}`,
                            )}
                            <Package className="size-3.5 text-primary" aria-hidden />
                            <span className="font-mono font-semibold">{cocido || 'Sin cocido'}</span>
                            <span className="text-muted-foreground">
                              {pedidas.length > 0 ? `${suyos.length} de ` : ''}
                              {documentos.filter((u) => u.cocido === cocido).length} {documentos.filter((u) => u.cocido === cocido).length === 1 ? 'documento' : 'documentos'}
                            </span>
                          </label>
                          <ul className="divide-y">
                            {aLaVista.map((u) => (
                              <li key={u.documento.id} className="flex items-center gap-3 py-1.5 pr-4 pl-16 text-xs">
                                {casilla([u.documento.id], `Marcar ${u.documento.codigoDocumento ?? u.documento.codigoBarras}`)}
                                <Link
                                  to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: u.documento.solicitudId, documento: u.documento.id, desde: 'operaciones', pestana: 'archivo' } })}
                                  className="font-mono font-semibold text-primary underline-offset-2 hover:underline"
                                >
                                  {u.documento.codigoDocumento ?? u.documento.codigoBarras}
                                </Link>
                                <span className="min-w-0 flex-1 truncate">{u.documento.titulo}</span>
                                <span className="whitespace-nowrap text-muted-foreground">Solicitud {codigoDeSolicitud(u)}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  title="Ver log del documento"
                                  aria-label={`Ver log de ${u.documento.codigoDocumento ?? u.documento.codigoBarras}`}
                                  onClick={() => setRastro({ documento: u.documento, solicitud: codigoDeSolicitud(u) })}
                                >
                                  <ScrollText aria-hidden />
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )
                    })}
                  {abierta && <Paginacion pagina={suPagina.pagina} totalPaginas={suPagina.totalPaginas} total={suPagina.total} irA={(n) => setPaginaEnCada((actuales) => ({ ...actuales, [clave]: n }))} />}
                </li>
              )
            })}
          </ul>
          <Paginacion pagina={deCajas.pagina} totalPaginas={deCajas.totalPaginas} total={deCajas.total} irA={setPaginaDeCajas} className="rounded-xl border bg-card px-4 py-2.5" />
          {grupos.length === 0 && <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No hay documentos en Archivo Intermedio con ese filtro.</p>}
          {(datos?.digitales.length ?? 0) > 0 && <p className="text-xs text-muted-foreground">Además hay {datos!.digitales.length} documentos digitales en Archivo Intermedio: no van en cajas.</p>}

          {moviendo && (
            <DialogoMoverACaja
              ids={seleccion.map((u) => u.documento.id)}
              cajas={(datos?.cajas ?? []).filter((c) => c.estado !== 'cerrada' && c.proceso !== 'CE' && c.gerenciaId === gerenciasMarcadas[0])}
              actualId={new Set(seleccion.map((u) => u.caja?.id)).size === 1 ? seleccion[0]?.caja?.id : undefined}
              actor={actor}
              alCerrar={() => setMoviendo(false)}
              alTerminar={terminar}
            />
          )}
          {enviando && <DialogoEnviarAExterno envio={envio} todos={datos!.todos} cajas={datos!.cajas} actor={actor} alCerrar={() => setEnviando(false)} alTerminar={terminar} />}
          <PanelLogCaja caja={conLog} alCerrar={() => setConLog(null)} />
          <PanelLogDocumento documento={rastro?.documento ?? null} solicitud={rastro?.solicitud ?? ''} alCerrar={() => setRastro(null)} />
        </section>
      )}
    </EstadoBloque>
  )
}
