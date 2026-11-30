import { paginarEntrega } from '@/modulos/documentos/entrega'
import { Paginacion } from '@/components/comunes/Paginacion'
import { ArrowLeft, ArrowRightLeft, ChevronDown, ChevronRight, Columns2, Package, ScrollText, Search } from 'lucide-react'
import { Fragment, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { esArchivoIntermedio, ETIQUETAS_PROCESO_DE_CAJA, puedeEnCajas, type Caja, type Documento, type Id } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { MarcaCerrada } from './BotonCierre'
import { BotonEnviarAExterno } from './BotonEnviarAExterno'
import { DialogoEnviarAExterno, DialogoMoverACaja } from './DialogosDeArchivoIntermedio'
import { OrganizarArchivoIntermedio } from './OrganizarArchivoIntermedio'
import { PanelLogCaja } from './PanelLogCaja'
import { PanelLogDocumento } from './PanelLogDocumento'
import { analizarEnvio, ubicarDocumentos, type Seleccion, type Ubicado } from './seleccionDeCajas'

const SIN_CAJA = 'sin-caja'
/** Las mismas columnas que la pestaña Cajas. */
const COLUMNAS = ['Código', 'Cód. anterior', 'Gerencia', 'Proceso', 'Ubicación', 'Descripción', 'Precintos', 'Estado', 'Docs.', 'Opciones']

/**
 * Archivo Intermedio visto por caja: cada una con sus cocidos y sus documentos. Aquí se marca para moverlos a otra caja o para
 * enviar cajas y cocidos a Archivo Externo. La solicitud es solo una referencia de cada documento. `texto` filtra la lista.
 */
export function ArchivoIntermedioPorCaja({ texto, alCambiar, soloEnvio = false, seleccionCompartida, lugarDeEnvio }: { lugarDeEnvio?: HTMLElement | null; texto: string; alCambiar: () => void; soloEnvio?: boolean; seleccionCompartida?: Seleccion }) {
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
  // Los cocidos van resumidos: se abren de a uno (o todos). Al buscar salen abiertos y se pueden cerrar.
  const [cocidosAbiertos, setCocidosAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [cocidosCerrados, setCocidosCerrados] = useState<ReadonlySet<string>>(new Set())
  const [paginaEnCocido, setPaginaEnCocido] = useState<Record<string, number>>({})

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

  const queHayMarcado =
    seleccion.length > 0 ? (
      <>
        <strong className={soloEnvio ? '' : 'text-foreground'}>
          {seleccion.length} {seleccion.length === 1 ? 'marcado' : 'marcados'}.
        </strong>{' '}
        {aviso}{' '}
        <button type="button" className={`font-semibold underline ${soloEnvio ? '' : 'text-primary'}`} onClick={() => setMarcados(new Set())}>
          Quitar selección
        </button>
      </>
    ) : soloEnvio ? (
      'Marca cajas, cocidos o documentos para enviarlos a Archivo Externo.'
    ) : (
      'Marca cajas, cocidos o documentos. El buscador de arriba encuentra por solicitud, documento o caja.'
    )
  const botonDeEnviar = puedeEnviar && <BotonEnviarAExterno deshabilitado={envio.motivo !== null} marcados={seleccion.length} alPulsar={() => setEnviando(true)} />

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() => (
        <section className="space-y-3" aria-label="Archivo Intermedio">
          {soloEnvio &&
            lugarDeEnvio &&
            createPortal(
              <>
                <p className="max-w-md text-right text-xs font-medium text-azul-oscuro">{queHayMarcado}</p>
                {botonDeEnviar}
              </>,
              lugarDeEnvio,
            )}
          <div className={soloEnvio ? 'flex' : 'flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3'}>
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
            {!soloEnvio && <p className="min-w-0 flex-1 text-xs text-muted-foreground">{queHayMarcado}</p>}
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
            {!soloEnvio && botonDeEnviar}
          </div>

          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="w-8 px-3 py-2.5" />
                    <th scope="col" className="w-8 px-3 py-2.5" />
                    {COLUMNAS.map((t) => (
                      <th key={t} scope="col" className="px-3 py-2.5 whitespace-nowrap">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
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
              // Los cocidos en orden, de a 15; cada uno pagina sus documentos al abrirlo.
              const susCocidos = [...new Set(encontrados.map((u) => u.cocido))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
              const suPagina = paginarEntrega(susCocidos, paginaEnCada[clave] ?? 1)
              const buscando = palabras.length > 0 || pedidas.length > 0
              const claveDe = (cocido: string) => `${clave}|${cocido}`
              const cocidoAbierto = (cocido: string) => (buscando ? !cocidosCerrados.has(claveDe(cocido)) : cocidosAbiertos.has(claveDe(cocido)))
              const abrirCocidos = (cuales: readonly string[], abrir: boolean) => {
                const claves = cuales.map(claveDe)
                if (buscando) setCocidosCerrados(alternar(cocidosCerrados, claves, !abrir))
                else setCocidosAbiertos(alternar(cocidosAbiertos, claves, abrir))
              }
              const todosAbiertos = suPagina.filas.every(cocidoAbierto)
              const deOtrasEtapas = caja ? (datos?.todos ?? []).filter((u) => u.caja?.id === caja.id && !esArchivoIntermedio(u.documento)).length : 0
              const nombre = caja ? `Caja ${caja.numero}` : 'Sin caja'
              const precintos = caja ? [caja.precinto1, caja.precinto2].filter(Boolean) : []
              const marcadosDeLaCaja = ids.filter((id) => marcados.has(id)).length
              return (
                <Fragment key={clave}>
                  <tr className={`${abierta ? '' : 'border-b last:border-0'} ${marcadosDeLaCaja > 0 ? 'bg-primary/5' : ''}`}>
                    <td className="px-3 py-3">{casilla(ids, `Marcar ${nombre}`)}</td>
                    <td className="px-3 py-3">
                      <button type="button" aria-expanded={abierta} aria-label={`${abierta ? 'Ocultar' : 'Ver'} el contenido de ${nombre}`} onClick={alternarCaja} className="text-muted-foreground hover:text-foreground">
                        {abierta ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                      </button>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-semibold whitespace-nowrap text-primary">
                      {caja?.numero ?? 'Sin caja'}
                      {marcadosDeLaCaja > 0 && <span className="mt-0.5 block font-sans text-[11px]">{marcadosDeLaCaja} marcados</span>}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs">{caja?.codigoAnterior || '—'}</td>
                    <td className="px-3 py-3 font-mono text-xs">{caja ? rutaGerencia(caja.gerenciaId, gerencias) : '—'}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{caja ? ETIQUETAS_PROCESO_DE_CAJA[caja.proceso] : '—'}</td>
                    <td className="px-3 py-3">{caja?.ubicacion || '—'}</td>
                    <td className="min-w-40 px-3 py-3">{caja?.descripcion || '—'}</td>
                    <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">{precintos.length > 0 ? precintos.map((x) => <span key={x} className="block">{x}</span>) : '—'}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{!caja ? '—' : caja.cierre ? <MarcaCerrada caja={caja} /> : ETIQUETAS_ESTADO_CAJA[caja.estado]}</td>
                    <td className="px-3 py-3" title={deOtrasEtapas > 0 ? `Además tiene ${deOtrasEtapas} de otras etapas` : undefined}>
                      {documentos.length}
                    </td>
                    <td className="px-3 py-3">
                      {caja && (
                        <div className="flex gap-1">
                          {puedeMover && caja.estado !== 'cerrada' && (
                            <Button type="button" variant="outline" size="icon-sm" title="Organizar" aria-label={`Organizar la caja ${caja.numero}`} onClick={() => setOrganizando(caja)}>
                              <Columns2 aria-hidden />
                            </Button>
                          )}
                          <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${caja.numero}`} onClick={() => setConLog(caja)}>
                            <ScrollText aria-hidden />
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                  {abierta && (
                    <tr className="border-b">
                      <td colSpan={2} />
                      <td colSpan={COLUMNAS.length} className="px-3 pt-0 pb-3">
                        <div className="mb-1 flex flex-wrap items-center gap-3">
                          <div className="relative w-full max-w-sm">
                            <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" aria-hidden />
                            <Input
                              type="search"
                              aria-label={`Buscar en ${nombre}`}
                              placeholder="Buscar código, descripción, solicitud o cocido…"
                              className="h-8 pl-8 text-xs"
                              value={buscado}
                              onChange={(e) => {
                                setEnCada((actuales) => ({ ...actuales, [clave]: e.target.value }))
                                setPaginaEnCada((actuales) => ({ ...actuales, [clave]: 1 }))
                                setPaginaEnCocido({})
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
                        {encontrados.length === 0 && <p className="py-1 text-xs text-muted-foreground">Ningún documento de esta caja coincide.</p>}
                        {/* Como un árbol que baja del código de la caja: una rama por cocido. */}
                        <ul className="ml-2" aria-label={`Cocidos de ${nombre}`}>
                          {suPagina.filas.map((cocido, indice) => {
                            const suyos = encontrados.filter((u) => u.cocido === cocido)
                            const susIds = suyos.map((u) => u.documento.id)
                            const total = documentos.filter((u) => u.cocido === cocido).length
                            const marcadosAqui = susIds.filter((id) => marcados.has(id)).length
                            const desplegado = cocidoAbierto(cocido)
                            const susDocumentos = paginarEntrega(suyos, paginaEnCocido[claveDe(cocido)] ?? 1)
                            const ultimo = indice === suPagina.filas.length - 1
                            return (
                              <li key={cocido} className="relative pl-5">
                                <span className={`absolute top-0 left-0 border-l border-primary/30 ${ultimo ? 'h-3.5' : 'h-full'}`} aria-hidden />
                                <span className="absolute top-3.5 left-0 w-4 border-t border-primary/30" aria-hidden />
                                <div className="flex h-7 items-center gap-2 text-xs">
                                  {casilla(susIds, `Marcar ${cocido || 'sin cocido'} de ${nombre}`)}
                                  <button type="button" aria-expanded={desplegado} onClick={() => abrirCocidos([cocido], !desplegado)} className="flex items-center gap-1.5 rounded-md pr-2 hover:bg-primary/5">
                                    {desplegado ? <ChevronDown className="size-3.5 text-primary" aria-hidden /> : <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
                                    <Package className="size-3.5 text-primary" aria-hidden />
                                    <span className="font-medium">{cocido ? <>Cocido <span className="font-mono">{cocido}</span></> : 'Sin cocido'}</span>
                                    <span className="text-muted-foreground tabular-nums">
                                      · {pedidas.length > 0 || palabras.length > 0 ? `${suyos.length} de ` : ''}
                                      {total} {total === 1 ? 'documento' : 'documentos'}
                                    </span>
                                    {marcadosAqui > 0 && <span className="rounded-full bg-primary px-2 text-[11px] font-semibold text-primary-foreground">{marcadosAqui} marcados</span>}
                                  </button>
                                </div>
                                {desplegado && (
                                  <div className="mb-1 pl-6">
                                    <ul className="text-xs text-azul-oscuro">
                                      {susDocumentos.filas.map((u) => (
                                        <li key={u.documento.id} className="flex items-center gap-3 py-0.5">
                                          {casilla([u.documento.id], `Marcar ${u.documento.codigoDocumento ?? u.documento.codigoBarras}`)}
                                          <Link
                                            to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: u.documento.solicitudId, documento: u.documento.id, desde: 'operaciones', pestana: 'archivo' } })}
                                            className="w-28 shrink-0 font-mono font-semibold underline-offset-2 hover:underline"
                                          >
                                            {u.documento.codigoDocumento ?? u.documento.codigoBarras}
                                          </Link>
                                          <span className="min-w-0 flex-1 truncate" title={u.documento.titulo}>
                                            {u.documento.titulo}
                                          </span>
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
                                    <Paginacion pagina={susDocumentos.pagina} totalPaginas={susDocumentos.totalPaginas} total={susDocumentos.total} irA={(n) => setPaginaEnCocido((actuales) => ({ ...actuales, [claveDe(cocido)]: n }))} />
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                        <Paginacion pagina={suPagina.pagina} totalPaginas={suPagina.totalPaginas} total={suPagina.total} irA={(n) => setPaginaEnCada((actuales) => ({ ...actuales, [clave]: n }))} />
                        {suPagina.filas.length > 1 && (
                          <button type="button" className="ml-7 text-[11px] font-medium text-primary underline-offset-2 hover:underline" onClick={() => abrirCocidos(suPagina.filas, !todosAbiertos)}>
                            {todosAbiertos ? 'Cerrar todos' : 'Abrir todos'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
                  })}
                </tbody>
              </table>
            </div>
            <Paginacion pagina={deCajas.pagina} totalPaginas={deCajas.totalPaginas} total={deCajas.total} irA={setPaginaDeCajas} />
          </div>
          {grupos.length === 0 && <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">No hay documentos en Archivo Intermedio con ese filtro.</p>}
          {(datos?.digitales.length ?? 0) > 0 && <p className="text-xs text-muted-foreground">Además hay {datos!.digitales.length} documentos digitales en Archivo Intermedio: no van en cajas.</p>}

          {moviendo && (
            <DialogoMoverACaja
              ids={seleccion.map((u) => u.documento.id)}
              cajas={(datos?.cajas ?? []).filter((c) => c.estado !== 'cerrada' && !c.cierre && c.proceso !== 'CE' && c.gerenciaId === gerenciasMarcadas[0])}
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
