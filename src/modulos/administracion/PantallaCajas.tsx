import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Boxes, ChevronDown, ChevronRight, Eye, Loader2, Package, Pencil, Plus, ScrollText, Search, Trash2 } from 'lucide-react'
import { Fragment, useMemo, useState, type FormEvent, useEffect } from 'react'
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
import { ETIQUETAS_PROCESO_DE_CAJA, problemasDelNumero, puedeEnCajas, type Actor, type Caja, type EventoHistorial } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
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
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Buscar en Archivo Intermedio" placeholder="Buscar solicitud, documento o caja…" className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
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
    const [cajas, documentos, contenedores, historial] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.contenedores), listarTodo(servicios.historial)])
    return {
      cajas,
      contenido: new Map(cajas.map((c) => [c.id, contenidoDeCaja(c, documentos, contenedores)])),
      historial: historial.filter((e) => e.entidad === 'caja'),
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
                        <tr className={`border-b last:border-0 ${marcadas.has(caja.id) ? 'bg-primary/5' : ''}`}>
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
                          <td className="px-3 py-3 whitespace-nowrap">{ETIQUETAS_ESTADO_CAJA[caja.estado]}</td>
                          <td className="px-3 py-3">{contenido.total}</td>
                          <td className="px-3 py-3">
                            <div className="flex gap-1">
                              <Button type="button" variant="outline" size="icon-sm" title="Ver contenido" aria-label={`Ver contenido de la caja ${caja.numero}`} onClick={() => setAbierta(desplegada ? null : caja.id)}>
                                <Eye aria-hidden />
                              </Button>
                              <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${caja.numero}`} onClick={() => setConLog(caja)}>
                                <ScrollText aria-hidden />
                              </Button>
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
                          <tr className="border-b bg-muted/20">
                            <td colSpan={puedeModificar ? 2 : 1} />
                            <td colSpan={COLUMNAS.length} className="px-3 py-4">
                              <DetalleDeCaja
                                caja={caja}
                                contenido={contenido}
                                eventos={consulta.datos!.historial.filter((e) => e.entidadId === caja.id)}
                                puedeCrear={puedeCrear}
                                actor={actor}
                                alCambiar={consulta.reintentar}
                              />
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

/** Lo que tiene una caja (contenedores y documentos) y su historial. */
function DetalleDeCaja({ caja, contenido, eventos, puedeCrear, actor, alCambiar }: { caja: Caja; contenido: ContenidoDeCaja; eventos: readonly EventoHistorial[]; puedeCrear: boolean; actor: Actor; alCambiar: () => void }) {
  const { usuarios } = useDatosComunes()
  const [vista, setVista] = useState<'contenido' | 'historial'>('contenido')
  const [numero, setNumero] = useState('')
  const [guardando, setGuardando] = useState(false)
  const problema = numero !== '' ? problemasDelNumero(numero, 'el contenedor')[0] : undefined

  async function agregar(evento: FormEvent) {
    evento.preventDefault()
    if (numero.trim() === '' || guardando) return
    setGuardando(true)
    try {
      await servicios.contenedores.crear({ cajaId: caja.id, texto: numero }, actor)
      toast.success(`Contenedor «${numero.trim()}» creado en la caja ${caja.numero}.`)
      setNumero('')
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo crear el contenedor.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={`Detalle de la caja ${caja.numero}`} className="flex gap-1 text-sm">
        {(['contenido', 'historial'] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={vista === v} onClick={() => setVista(v)} className={`rounded-md px-3 py-1 font-medium ${vista === v ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
            {v === 'contenido' ? `Contenido (${contenido.total})` : 'Historial'}
          </button>
        ))}
      </div>

      {vista === 'historial' ? (
        eventos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin movimientos anotados.</p>
        ) : (
          <ul className="max-h-72 divide-y overflow-y-auto rounded-md border bg-background text-xs">
            {[...eventos].reverse().map((e) => (
              <li key={e.id} className="px-3 py-2">
                <span className="font-medium">{e.accion}</span>
                {(e.valorAnterior || e.valorNuevo) && <span> · {e.valorAnterior ?? '—'} → {e.valorNuevo ?? '—'}</span>}
                {e.detalle && <span className="block text-muted-foreground">{e.detalle}</span>}
                <span className="block text-muted-foreground">
                  {usuarios.find((u) => u.id === e.usuarioId)?.nombre ?? e.usuarioId} · {new Date(e.fecha).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <>
          {contenido.contenedores.length === 0 ? (
            <p className="text-sm text-muted-foreground">Esta caja todavía no tiene contenedores ni documentos.</p>
          ) : (
            <ul className="grid max-h-80 gap-2 overflow-y-auto lg:grid-cols-2" aria-label={`Contenedores de la caja ${caja.numero}`}>
              {contenido.contenedores.map((c) => (
                <li key={c.texto} className="rounded-md border bg-background px-3 py-2 text-xs">
                  <p className="flex items-center gap-1.5">
                    <Package className="size-3.5 text-primary" aria-hidden />
                    <span className="font-mono font-semibold">{c.texto || 'Sin contenedor'}</span>
                    <span className="text-muted-foreground">
                      {c.documentos.length} {c.documentos.length === 1 ? 'documento' : 'documentos'}
                    </span>
                  </p>
                  {c.documentos.length > 0 && (
                    <ul className="mt-1.5 space-y-1 border-t pt-1.5">
                      {c.documentos.map((d) => (
                        <li key={d.id}>
                          <span className="font-mono font-medium text-primary">{d.codigoDocumento ?? d.codigoBarras}</span> {d.titulo}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          {puedeCrear && caja.estado !== 'cerrada' && (
            <form onSubmit={agregar} className="flex flex-wrap items-start gap-2">
              <div>
                <Input
                  aria-label={`Número del nuevo contenedor de la caja ${caja.numero}`}
                  placeholder="Número de contenedor (cocido)"
                  maxLength={20}
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  aria-invalid={problema ? true : undefined}
                  className="h-9 w-64 font-mono text-xs"
                />
                {problema && <p className="mt-1 text-xs text-destructive">{problema}</p>}
              </div>
              <Button type="submit" size="sm" variant="outline" disabled={numero.trim() === '' || guardando}>
                <Plus aria-hidden />
                Agregar contenedor
              </Button>
            </form>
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
