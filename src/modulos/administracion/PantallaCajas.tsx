import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { paginarEntrega } from '@/modulos/documentos/entrega'
import { Boxes, ChevronDown, ChevronRight, Loader2, Package, Pencil, Plus, ScrollText, Search, Trash2 } from 'lucide-react'
import { Fragment, useMemo, useState, useEffect } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_PROCESO_DE_CAJA, puedeEnCajas, type Actor, type Caja } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { BotonCierre, MarcaCerrada } from '../cajas/BotonCierre'
import { DialogoCaja } from '../cajas/DialogoCaja'
import { ArchivoIntermedioPorCaja } from '../cajas/ArchivoIntermedioPorCaja'
import { CajasEnArchivoExterno } from '../cajas/CajasEnArchivoExterno'
import { OrganizarArchivoIntermedio } from '../cajas/OrganizarArchivoIntermedio'
import { contenidoDeCaja, type ContenidoDeCaja } from '../cajas/contenidoDeCaja'
import { PanelLogCaja } from '../cajas/PanelLogCaja'

const COLUMNAS = ['Código', 'Cód. anterior', 'Gerencia', 'Proceso', 'Ubicación', 'Descripción', 'Precintos', 'Estado', 'Docs.', 'Opciones']

const PESTANAS = [
  { id: 'cajas', titulo: 'Cajas' },
  { id: 'organizar', titulo: 'Organizar cajas' },
  { id: 'externo', titulo: 'Archivo Externo' },
] as const

/** «Cajas»: administrarlas, organizarlas (mover documentos y enviar a Archivo Externo) y consultar las que ya están allá. */
export function PantallaCajas() {
  const [parametros, setParametros] = useSearchParams()
  const pestana = PESTANAS.find((p) => p.id === parametros.get('pestana'))?.id ?? 'cajas'

  return (
    <div className="space-y-5">
      <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        Cajas
      </h1>
      <div role="tablist" aria-label="Secciones de Cajas" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 text-sm sm:w-fit">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setParametros(p.id === 'cajas' ? {} : { pestana: p.id }, { replace: true })}
            className={`rounded-md px-4 py-1.5 font-medium ${pestana === p.id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {p.titulo}
          </button>
        ))}
      </div>
      {pestana === 'organizar' ? <OrganizarCajas /> : pestana === 'externo' ? <CajasEnArchivoExterno /> : <AdministrarCajas />}
    </div>
  )
}

/** Las cajas de Archivo Intermedio con lo que tienen: aquí se mueven documentos, se arman cocidos y se envía a Archivo Externo. */
function OrganizarCajas() {
  const [texto, setTexto] = useState('')
  // Lo que se marcó en Operaciones llega para organizarlo directamente.
  const lugar = useLocation()
  const navegar = useNavigate()
  const llegada = lugar.state as { marcados?: string[] } | null
  const [traidos, setTraidos] = useState<readonly string[]>(() => llegada?.marcados ?? [])
  // Vale para esta visita: se borra de la navegación para que no reaparezca al recargar o al volver.
  useEffect(() => {
    if (llegada?.marcados?.length) navegar({ pathname: lugar.pathname, search: lugar.search }, { replace: true, state: null })
  }, [llegada, lugar.pathname, lugar.search, navegar])
  if (traidos.length > 0) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => setTraidos([])}>
          <ChevronRight className="rotate-180" aria-hidden />
          Ver todas las cajas
        </Button>
        <OrganizarArchivoIntermedio traidos={traidos} />
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="relative rounded-xl border bg-card p-3">
        <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Buscar en Archivo Intermedio" placeholder="Buscar solicitud, documento o caja…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>
      <ArchivoIntermedioPorCaja texto={texto} alCambiar={() => {}} />
    </div>
  )
}

/**
 * El Supervisor las crea, las edita y elimina las vacías; el administrador las consulta. El proceso y la ubicación se definen
 * aquí, una sola vez: los documentos los muestran según la caja en la que estén.
 */
function AdministrarCajas() {
  const actor = useActor()
  const { gerencias, configuracion } = useDatosComunes()
  const puedeCrear = puedeEnCajas('crear', actor.rol)
  const puedeModificar = puedeEnCajas('modificar', actor.rol)
  const [texto, setTexto] = useState('')
  const [formulario, setFormulario] = useState<'nueva' | Caja | null>(null)
  const [eliminando, setEliminando] = useState<Caja[] | null>(null)
  const [conLog, setConLog] = useState<Caja | null>(null)
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set())
  const [abierta, setAbierta] = useState<string | null>(null)

  const consulta = useConsulta(async () => {
    const [cajas, documentos, contenedores] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.contenedores)])
    return {
      cajas,
      contenido: new Map(cajas.map((c) => [c.id, contenidoDeCaja(c, documentos, contenedores)])),
    }
  }, 'cajas')

  const cajas = useMemo(() => {
    const buscado = normalizarTexto(texto)
    return (
      (consulta.datos?.cajas ?? [])
        .filter(
          (c) =>
            buscado === '' ||
            normalizarTexto(`${c.numero} ${c.codigoAnterior ?? ''} ${c.ubicacion} ${c.descripcion} ${c.precinto1 ?? ''} ${c.precinto2 ?? ''} ${ETIQUETAS_PROCESO_DE_CAJA[c.proceso]} ${rutaGerencia(c.gerenciaId, gerencias)}`).includes(buscado),
        )
        // Las más nuevas arriba (se agregan al final de los datos); las cerradas, al fondo.
        .reverse()
        .sort((a, b) => Number(a.estado === 'cerrada') - Number(b.estado === 'cerrada'))
    )
  }, [consulta.datos, texto, gerencias])

  const paginas = usePaginas(cajas, texto)
  const visibles = paginas.filas
  const seleccionadas = (consulta.datos?.cajas ?? []).filter((c) => marcadas.has(c.id))
  const todasLasVisibles = visibles.length > 0 && visibles.every((c) => marcadas.has(c.id))
  function marcar(ids: readonly string[], marcada: boolean) {
    setMarcadas((actuales) => {
      const siguientes = new Set(actuales)
      for (const id of ids) {
        if (marcada) siguientes.add(id)
        else siguientes.delete(id)
      }
      return siguientes
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {puedeCrear ? 'El proceso y la ubicación se definen en la caja: sus documentos los muestran solos.' : 'Consulta de las cajas y su contenido. Las crean y modifican el Supervisor y el Auxiliar.'}
          </p>
        </div>
        {puedeCrear && (
          <Button onClick={() => setFormulario('nueva')}>
            <Plus aria-hidden />
            Nueva caja
          </Button>
        )}
      </div>

      <div className="relative rounded-xl border bg-card p-3">
        <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Buscar cajas" placeholder="Buscar por código, ubicación, proceso, precinto, descripción o gerencia…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>

      {seleccionadas.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm" role="status">
          <span className="font-medium">
            {seleccionadas.length} {seleccionadas.length === 1 ? 'caja seleccionada' : 'cajas seleccionadas'}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setMarcadas(new Set())}>
            Quitar selección
          </Button>
          <Button type="button" variant="destructive" size="sm" className="ml-auto" onClick={() => setEliminando(seleccionadas)}>
            <Trash2 aria-hidden />
            Eliminar seleccionadas
          </Button>
        </div>
      )}

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Cajas">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {puedeModificar && (
                      <th scope="col" className="w-8 px-3 py-2.5">
                        <input type="checkbox" aria-label="Seleccionar todas las cajas de la lista" checked={todasLasVisibles} onChange={(e) => marcar(visibles.map((c) => c.id), e.target.checked)} />
                      </th>
                    )}
                    <th scope="col" className="w-8 px-3 py-2.5" />
                    {COLUMNAS.map((t) => (
                      <th key={t} scope="col" className="px-3 py-2.5 whitespace-nowrap">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((caja) => {
                    const contenido = consulta.datos!.contenido.get(caja.id)!
                    const desplegada = abierta === caja.id
                    const precintos = [caja.precinto1, caja.precinto2].filter(Boolean)
                    const editable = caja.estado !== 'cerrada'
                    return (
                      <Fragment key={caja.id}>
                        <tr className={`${desplegada ? '' : 'border-b last:border-0'} ${marcadas.has(caja.id) ? 'bg-primary/5' : ''}`}>
                          {puedeModificar && (
                            <td className="px-3 py-3">
                              <input type="checkbox" aria-label={`Seleccionar la caja ${caja.numero}`} checked={marcadas.has(caja.id)} onChange={(e) => marcar([caja.id], e.target.checked)} />
                            </td>
                          )}
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              aria-expanded={desplegada}
                              aria-label={`${desplegada ? 'Ocultar' : 'Ver'} el contenido de la caja ${caja.numero}`}
                              onClick={() => setAbierta(desplegada ? null : caja.id)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              {desplegada ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                            </button>
                          </td>
                          <td className="px-3 py-3 font-mono text-xs font-semibold text-primary">{caja.numero}</td>
                          <td className="px-3 py-3 font-mono text-xs">{caja.codigoAnterior || '—'}</td>
                          <td className="px-3 py-3 font-mono text-xs">{rutaGerencia(caja.gerenciaId, gerencias)}</td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {ETIQUETAS_PROCESO_DE_CAJA[caja.proceso]}
                            {caja.procesoAnterior && <span className="block text-xs text-muted-foreground">antes: {ETIQUETAS_PROCESO_DE_CAJA[caja.procesoAnterior]}</span>}
                          </td>
                          <td className="px-3 py-3">{caja.ubicacion || '—'}</td>
                          <td className="min-w-40 px-3 py-3">{caja.descripcion || '—'}</td>
                          <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">{precintos.length > 0 ? precintos.map((p) => <span key={p} className="block">{p}</span>) : '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{caja.cierre ? <MarcaCerrada caja={caja} /> : ETIQUETAS_ESTADO_CAJA[caja.estado]}</td>
                          <td className="px-3 py-3">{contenido.total}</td>
                          <td className="px-3 py-3">
                            <div className="flex gap-1">
                              <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${caja.numero}`} onClick={() => setConLog(caja)}>
                                <ScrollText aria-hidden />
                              </Button>
                              <BotonCierre caja={caja} alCambiar={consulta.reintentar} tamano="icon-sm" />
                              {puedeModificar && (
                                <>
                                  <Button type="button" variant="outline" size="icon-sm" title={editable ? 'Editar' : 'Una caja cerrada no se modifica'} aria-label={`Editar la caja ${caja.numero}`} disabled={!editable} onClick={() => setFormulario(caja)}>
                                    <Pencil aria-hidden />
                                  </Button>
                                  <Button type="button" variant="outline" size="icon-sm" title="Eliminar" aria-label={`Eliminar la caja ${caja.numero}`} className="text-destructive" onClick={() => setEliminando([caja])}>
                                    <Trash2 aria-hidden />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        {desplegada && (
                          <tr className="border-b">
                            <td colSpan={puedeModificar ? 2 : 1} />
                            <td colSpan={COLUMNAS.length} className="px-3 pt-0 pb-3">
                              <DetalleDeCaja caja={caja} contenido={contenido} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                  {cajas.length === 0 && (
                    <tr>
                      <td colSpan={COLUMNAS.length + 2} className="px-4 py-12 text-center text-muted-foreground">
                        <Boxes className="mx-auto mb-2 size-6" aria-hidden />
                        {(consulta.datos?.cajas.length ?? 0) === 0 ? 'Todavía no hay cajas.' : 'Ninguna caja coincide con lo que buscas.'}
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

      <PanelLogCaja caja={conLog} alCerrar={() => setConLog(null)} />
      {formulario && (
        <DialogoCaja
          caja={formulario === 'nueva' ? null : formulario}
          conDocumentos={formulario !== 'nueva' && (consulta.datos?.contenido.get(formulario.id)?.total ?? 0) > 0}
          actor={actor}
          hoy={configuracion.fechaReferencia}
          alCerrar={() => setFormulario(null)}
          alTerminar={consulta.reintentar}
        />
      )}
      {eliminando && (
        <DialogoEliminarCajas
          cajas={eliminando}
          documentosDe={(id) => consulta.datos?.contenido.get(id)?.total ?? 0}
          actor={actor}
          alCerrar={() => setEliminando(null)}
          alTerminar={(eliminadas) => {
            // Tras eliminar varias, la selección queda limpia (también las que no se podían).
            if (eliminando.length > 1) setMarcadas(new Set())
            else marcar(eliminadas, false)
            consulta.reintentar()
          }}
        />
      )}
    </div>
  )
}

/** Lo que tiene una caja: sus contenedores y documentos. */
function DetalleDeCaja({ caja, contenido }: { caja: Caja; contenido: ContenidoDeCaja }) {
  // Los cocidos van uno debajo del otro, cerrados: se abre el que se quiera ver.
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  const [paginaDeCocidos, setPaginaDeCocidos] = useState(1)
  const [paginaEnCocido, setPaginaEnCocido] = useState<Record<string, number>>({})
  const cocidos = paginarEntrega(contenido.contenedores, paginaDeCocidos)
  const todosAbiertos = cocidos.filas.every((c) => abiertos.has(c.texto))

  return (
    <div className="space-y-3">
      {contenido.contenedores.length === 0 ? (
        <p className="py-1 text-xs text-muted-foreground">Esta caja todavía no tiene contenedores ni documentos.</p>
      ) : (
        <>
          {/* Como un árbol que baja del código de la caja: una rama por cocido. */}
          <ul className="ml-2" aria-label={`Contenedores de la caja ${caja.numero}`}>
            {cocidos.filas.map((c, indice) => {
              const desplegado = abiertos.has(c.texto)
              const suPagina = paginarEntrega(c.documentos, paginaEnCocido[c.texto] ?? 1)
              const ultimo = indice === cocidos.filas.length - 1
              return (
                <li key={c.texto} className="relative pl-5">
                  <span className={`absolute top-0 left-0 border-l border-primary/30 ${ultimo ? 'h-3.5' : 'h-full'}`} aria-hidden />
                  <span className="absolute top-3.5 left-0 w-4 border-t border-primary/30" aria-hidden />
                  <button
                    type="button"
                    aria-expanded={desplegado}
                    onClick={() => {
                      const siguiente = new Set(abiertos)
                      if (!siguiente.delete(c.texto)) siguiente.add(c.texto)
                      setAbiertos(siguiente)
                    }}
                    className="flex h-7 items-center gap-1.5 rounded-md pr-2 pl-1 text-xs hover:bg-primary/5"
                  >
                    {desplegado ? <ChevronDown className="size-3.5 text-primary" aria-hidden /> : <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
                    <Package className="size-3.5 text-primary" aria-hidden />
                    <span className="font-medium">{c.texto ? <>Cocido <span className="font-mono">{c.texto}</span></> : 'Sin cocido'}</span>
                    <span className="text-muted-foreground tabular-nums">
                      · {c.documentos.length} {c.documentos.length === 1 ? 'documento' : 'documentos'}
                    </span>
                  </button>
                  {desplegado && (
                    <div className="mb-1 pl-6">
                      {c.documentos.length === 0 ? (
                        <p className="py-1 text-xs text-muted-foreground">Este cocido está vacío.</p>
                      ) : (
                        <ul className="text-xs text-azul-oscuro">
                          {suPagina.filas.map((d) => (
                            <li key={d.id} className="flex items-baseline gap-3 py-1">
                              <span className="w-28 shrink-0 font-mono font-semibold">{d.codigoDocumento ?? d.codigoBarras}</span>
                              <span className="min-w-0">{d.titulo}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <Paginacion pagina={suPagina.pagina} totalPaginas={suPagina.totalPaginas} total={suPagina.total} irA={(n) => setPaginaEnCocido((actuales) => ({ ...actuales, [c.texto]: n }))} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <Paginacion pagina={cocidos.pagina} totalPaginas={cocidos.totalPaginas} total={cocidos.total} irA={setPaginaDeCocidos} />
          {cocidos.filas.length > 1 && (
            <button type="button" className="ml-7 text-[11px] font-medium text-primary underline-offset-2 hover:underline" onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(cocidos.filas.map((c) => c.texto)))}>
              {todosAbiertos ? 'Cerrar todos' : 'Abrir todos'}
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** Siempre se pregunta antes de eliminar; una caja con documentos no se elimina, porque se perdería dónde están. */
function DialogoEliminarCajas({
  cajas,
  documentosDe,
  actor,
  alCerrar,
  alTerminar,
}: {
  cajas: readonly Caja[]
  documentosDe: (id: string) => number
  actor: Actor
  alCerrar: () => void
  alTerminar: (eliminadas: string[]) => void
}) {
  // Se fija al abrir: mientras se eliminan, la lista de atrás cambia y la ventana no debe cambiar de texto.
  const [{ vacias, conDocumentos }] = useState(() => ({
    vacias: cajas.filter((c) => documentosDe(c.id) === 0),
    conDocumentos: cajas.filter((c) => documentosDe(c.id) > 0).map((c) => ({ numero: c.numero, documentos: documentosDe(c.id) })),
  }))
  const [hechas, setHechas] = useState<number | null>(null)
  const eliminando = hechas !== null
  const una = cajas.length === 1

  async function eliminar() {
    const eliminadas: Caja[] = []
    const fallos: string[] = []
    setHechas(0)
    for (const [posicion, caja] of vacias.entries()) {
      try {
        await servicios.cajas.eliminar(caja.id, actor)
        eliminadas.push(caja)
      } catch (e) {
        fallos.push(e instanceof Error ? e.message : `No se pudo eliminar la caja ${caja.numero}.`)
      }
      setHechas(posicion + 1)
    }
    if (eliminadas.length > 0) toast.success(eliminadas.length === 1 ? `Caja ${eliminadas[0]!.numero} eliminada.` : `${eliminadas.length} cajas eliminadas.`)
    for (const fallo of fallos) toast.error(fallo)
    alTerminar(eliminadas.map((c) => c.id))
    alCerrar()
  }

  const titulo =
    vacias.length === 0
      ? una
        ? `La caja ${cajas[0]!.numero} no se puede eliminar`
        : 'Ninguna de las cajas se puede eliminar'
      : vacias.length === 1
        ? `¿Seguro que quieres eliminar la caja ${vacias[0]!.numero}?`
        : `¿Seguro que quieres eliminar ${vacias.length} cajas?`

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {vacias.length > 0
              ? 'Se eliminan también sus contenedores. Esta acción no se puede deshacer.'
              : una
                ? `Tiene ${conDocumentos[0]!.documentos} ${conDocumentos[0]!.documentos === 1 ? 'documento' : 'documentos'}. Primero hay que pasarlos a otra caja.`
                : 'Todas tienen documentos. Primero hay que pasarlos a otra caja.'}
          </DialogDescription>
        </DialogHeader>
        {vacias.length > 1 && <p className="max-h-32 overflow-y-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{vacias.map((c) => c.numero).join(' · ')}</p>}
        {!una && conDocumentos.length > 0 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">No se eliminan, porque tienen documentos:</p>
            <ul className="mt-1 max-h-32 overflow-y-auto">
              {conDocumentos.map((c) => (
                <li key={c.numero}>
                  <span className="font-mono">{c.numero}</span> · {c.documentos} {c.documentos === 1 ? 'documento' : 'documentos'}
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={alCerrar} disabled={eliminando}>
            {vacias.length === 0 ? 'Cerrar' : 'Cancelar'}
          </Button>
          {vacias.length > 0 && (
            <Button type="button" variant="destructive" onClick={() => void eliminar()} disabled={eliminando}>
              {eliminando && <Loader2 className="animate-spin" aria-hidden />}
              {eliminando ? (vacias.length > 1 ? `Eliminando ${hechas} de ${vacias.length}…` : 'Eliminando…') : 'Sí, eliminar'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
