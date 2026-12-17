import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { ArrowDownToLine, ArrowLeft, ArrowRight, Building2, ChevronDown, ChevronsUpDown, ChevronUp, Files, Loader2, Package, Plus, ScrollText, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { claveDeCocido, esArchivoIntermedio, ETIQUETAS_PROCESO_DE_CAJA, problemasDelNumero, puedeEnCajas, type Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { cajaActualDe, contenidoDeCaja } from './contenidoDeCaja'
import { MarcaCerrada } from './BotonCierre'
import { DialogoCaja } from './DialogoCaja'
import { PanelLogCaja } from './PanelLogCaja'
import { PanelLogDocumento } from './PanelLogDocumento'


/**
 * Archivo Intermedio: aquí se arma cada caja. A la izquierda, los documentos de la gerencia; a la derecha, la caja elegida con sus
 * cosidos. La solicitud es solo una referencia: un cosido puede juntar documentos de varias, siempre de la misma gerencia.
 */
export function OrganizarArchivoIntermedio({ gerenciaInicial = '', cajaInicial = '', traidos = [] }: { gerenciaInicial?: string; cajaInicial?: string; traidos?: readonly string[] } = {}) {
  const actor = useActor()
  const { gerencias, configuracion } = useDatosComunes()
  const puedeMover = puedeEnCajas('modificar', actor.rol, actor.esReemplazo)
  const puedeCrear = puedeEnCajas('crear', actor.rol, actor.esReemplazo)
  // `null`: todavía no se eligió; vacío: todas las gerencias.
  const [gerenciaElegida, setGerencia] = useState<string | null>(gerenciaInicial || null)
  const [creando, setCreando] = useState(false)
  const [cajaElegida, setCaja] = useState(cajaInicial)
  const [buscado, setBuscado] = useState('')
  const [izquierda, setIzquierda] = useState<ReadonlySet<string>>(new Set())
  const [derecha, setDerecha] = useState<ReadonlySet<string>>(new Set())
  const [cocido, setCocido] = useState('')
  const [moviendo, setMoviendo] = useState(false)
  const [quitando, setQuitando] = useState<{ texto: string; documentos: number } | null>(null)
  const [verLog, setVerLog] = useState(false)
  const [rastro, setRastro] = useState<Documento | null>(null)
  const [buscadoEnCaja, setBuscadoEnCaja] = useState('')
  // Lo que se fue sacando de las cajas en esta visita, lo último primero: así queda arriba en la lista de la izquierda.
  const [sacados, setSacados] = useState<readonly string[]>([])
  const yaMarcados = useRef(false)
  // Los cosidos plegados: solo se ve su número y cuántos documentos tienen.
  const [plegados, setPlegados] = useState<ReadonlySet<string>>(new Set())
  // Las cajas que se marcaron enteras antes de entrar. Se calcula al llegar y vale solo mientras se está aquí.
  const [cajasTraidas, setCajasTraidas] = useState<ReadonlySet<string>>(new Set())

  const consulta = useConsulta(async () => {
    const [cajas, documentos, solicitudes, contenedores] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.solicitudes), listarTodo(servicios.contenedores)])
    return { cajas, documentos, solicitudes, contenedores }
  }, 'organizar-archivo-intermedio')

  const datos = consulta.datos
  const solicitudDe = useMemo(() => new Map((datos?.solicitudes ?? []).map((s) => [s.id, s])), [datos])
  // Solo lo físico va en cajas.
  const enIntermedio = useMemo(() => (datos?.documentos ?? []).filter((d) => esArchivoIntermedio(d) && solicitudDe.get(d.solicitudId)?.formato !== 'digital'), [datos, solicitudDe])
  const conCajaAbierta = (datos?.cajas ?? []).filter((c) => c.estado !== 'cerrada' && c.proceso !== 'CE')
  const gerenciasConAlgo = [...new Set([...enIntermedio.map((d) => d.gerenciaId), ...conCajaAbierta.map((c) => c.gerenciaId)])]
    .map((id) => ({ id, ruta: rutaGerencia(id, gerencias), documentos: enIntermedio.filter((d) => d.gerenciaId === id).length }))
    .sort((a, b) => b.documentos - a.documentos || a.ruta.localeCompare(b.ruta))
  // Lo que se marcó antes de entrar, para organizarlo aquí.
  const marcadosAntes = new Set(traidos)
  const deLosTraidos = enIntermedio.filter((d) => marcadosAntes.has(d.id))
  const gerenciasTraidas = [...new Set(deLosTraidos.map((d) => d.gerenciaId))]
  // Si se trajeron de varias gerencias no se filtra por ninguna.
  const gerenciaId = gerenciaElegida ?? (gerenciasTraidas.length > 1 ? '' : (gerenciasTraidas[0] ?? gerenciasConAlgo[0]?.id ?? ''))
  /** Al filtrar por una gerencia, lo traído de ella queda tickeado. Con «Todas» no: no pueden pasar juntas a una misma caja. */
  const marcarTraidos = (gerencia: string) => new Set(deLosTraidos.filter((d) => d.gerenciaId === gerencia).map((d) => d.id))
  useEffect(() => {
    if (yaMarcados.current || deLosTraidos.length === 0) return
    yaMarcados.current = true
    setIzquierda(marcarTraidos(gerenciaId))
    setDerecha(marcarTraidos(gerenciaId))
    const porCaja = new Map<string, string[]>()
    for (const d of enIntermedio) {
      const id = cajaActualDe(d, datos?.cajas ?? [])?.caja.id
      if (id) porCaja.set(id, [...(porCaja.get(id) ?? []), d.id])
    }
    setCajasTraidas(new Set([...porCaja].filter(([, ids]) => ids.every((id) => marcadosAntes.has(id))).map(([id]) => id)))
  })
  const cajas = conCajaAbierta.filter((c) => gerenciaId === '' || c.gerenciaId === gerenciaId).sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
  const caja = cajas.find((c) => c.id === cajaElegida) ?? cajas.find((c) => cajasTraidas.has(c.id)) ?? cajas.find((c) => gerenciasTraidas.includes(c.gerenciaId)) ?? cajas[0]
  const textoDeCaja = (c: (typeof cajas)[number]) => `${c.numero} · ${gerenciaId === '' ? rutaGerencia(c.gerenciaId, gerencias) : ETIQUETAS_PROCESO_DE_CAJA[c.proceso]}${c.ubicacion ? ` · ${c.ubicacion}` : ''}`

  const contenido = caja && datos ? contenidoDeCaja(caja, datos.documentos, datos.contenedores) : undefined
  const idsDeIntermedio = new Set(enIntermedio.map((d) => d.id))
  const grupos = (contenido?.contenedores ?? []).map((c) => ({ texto: c.texto, documentos: c.documentos.filter((d) => idsDeIntermedio.has(d.id)) }))
  const enLaCaja = grupos.flatMap((g) => g.documentos)
  const idsEnLaCaja = new Set(enLaCaja.map((d) => d.id))
  const deOtrasEtapas = (contenido?.total ?? 0) - enLaCaja.length

  const dondeEsta = (d: Documento) => {
    const actual = cajaActualDe(d, datos?.cajas ?? [])
    return actual ? `Caja ${actual.caja.numero}${actual.contenedor ? ` · ${actual.contenedor}` : ''}` : 'Sin caja'
  }
  const codigoDeSolicitud = (d: Documento) => solicitudDe.get(d.solicitudId)?.codigoGenerico.replace(/^SOL-/, '') ?? '—'
  const palabras = normalizarTexto(buscado).split(/\s+/).filter(Boolean)
  const coincide = (texto: string, buscadas: readonly string[]) => buscadas.every((p) => normalizarTexto(texto).includes(p))
  const textoDe = (d: Documento) => `${d.codigoDocumento ?? ''} ${d.codigoBarras} ${d.titulo} ${codigoDeSolicitud(d)} ${dondeEsta(d)}`
  // A la izquierda: los de la gerencia elegida (o todos); primero lo recién sacado de una caja, después lo que se trajo marcado y lo que está fuera de caja.
  const puestoDeSacado = (id: string) => {
    const i = sacados.indexOf(id)
    return i < 0 ? sacados.length : i
  }
  const estaSuelto = (d: Documento) => !cajaActualDe(d, datos?.cajas ?? [])
  const candidatos = enIntermedio
    .filter((d) => (gerenciaId === '' || d.gerenciaId === gerenciaId) && !idsEnLaCaja.has(d.id))
    .sort((a, b) => puestoDeSacado(a.id) - puestoDeSacado(b.id) || Number(marcadosAntes.has(b.id)) - Number(marcadosAntes.has(a.id)) || Number(estaSuelto(b)) - Number(estaSuelto(a)))
  const disponibles = candidatos.filter((d) => coincide(textoDe(d), palabras))
  const paginas = usePaginas(disponibles, `${gerenciaId}|${buscado}|${sacados.join()}`)
  // Lo marcado cuenta aunque el buscador (o la página) lo deje fuera de la vista.
  const marcadosIzquierda = candidatos.filter((d) => izquierda.has(d.id)).map((d) => d.id)
  const enCajaBuscadas = normalizarTexto(buscadoEnCaja).split(/\s+/).filter(Boolean)
  const gruposVisibles =
    enCajaBuscadas.length === 0
      ? grupos
      : grupos.map((g) => ({ ...g, documentos: g.documentos.filter((d) => coincide(`${textoDe(d)} ${g.texto}`, enCajaBuscadas)) })).filter((g) => g.documentos.length > 0)
  const marcadosDerecha = enLaCaja.filter((d) => derecha.has(d.id)).map((d) => d.id)

  // El cosido de destino se escribe libre.
  const cocidos = grupos.map((g) => g.texto).filter(Boolean)
  const destino = cocido.trim()
  const problema = cocido !== '' ? problemasDelNumero(cocido, 'el cosido')[0] : undefined

  const alternar = (conjunto: ReadonlySet<string>, ids: readonly string[], marcar: boolean) => {
    const siguiente = new Set(conjunto)
    for (const id of ids) {
      if (marcar) siguiente.add(id)
      else siguiente.delete(id)
    }
    return siguiente
  }
  async function quitarCocido(texto: string) {
    if (!caja || moviendo) return
    setMoviendo(true)
    try {
      await servicios.contenedores.eliminar(caja.id, texto, actor)
      toast.success(`Cosido «${texto}» quitado de la caja ${caja.numero}.`)
      setQuitando(null)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo quitar el cosido.')
    } finally {
      setMoviendo(false)
    }
  }
  function cambiarDeCaja() {
    setDerecha(new Set())
    setCocido('')
  }

  async function mover(ids: readonly string[], aDonde: { cajaId: string; contenedor: string } | null) {
    if (moviendo || ids.length === 0) return
    if (aDonde && caja) {
      const ajenos = enIntermedio.filter((d) => ids.includes(d.id) && d.gerenciaId !== caja.gerenciaId)
      if (ajenos.length > 0) {
        const nombrados = ajenos.slice(0, 3).map((d) => `${d.codigoDocumento ?? d.codigoBarras} es de ${rutaGerencia(d.gerenciaId, gerencias)}`)
        if (ajenos.length > 3) nombrados.push(`otros ${ajenos.length - 3} tampoco son de esa gerencia`)
        toast.error(`No se puede: ${nombrados.join(', ')}, y la caja ${caja.numero} es de ${rutaGerencia(caja.gerenciaId, gerencias)}.`)
        return
      }
    }
    setMoviendo(true)
    try {
      await servicios.documentos.moverEnArchivoIntermedio(ids, aDonde, actor)
      // Si ya quedó creado el que se había escrito, el campo se vacía.
      if (aDonde && aDonde.contenedor === destino) setCocido('')
      // Lo que sale pasa arriba; lo que vuelve a entrar en una caja deja de contar.
      setSacados((antes) => [...(aDonde ? [] : ids), ...antes.filter((id) => !ids.includes(id))])
      const cuantos = `${ids.length} ${ids.length === 1 ? 'documento' : 'documentos'}`
      toast.success(aDonde && caja ? `${cuantos} en la caja ${caja.numero}, ${aDonde.contenedor}.` : `${cuantos} fuera de la caja.`)
      setIzquierda(new Set())
      setDerecha(new Set())
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron mover los documentos.')
    } finally {
      setMoviendo(false)
    }
  }

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-96 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() =>
        gerenciasConAlgo.length === 0 ? (
          <p className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">Todavía no hay documentos ni cajas para organizar.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <section aria-label="Documentos disponibles" className="overflow-hidden rounded-xl border border-primary/30 bg-card">
                <div className="space-y-1.5 border-b border-primary/20 bg-primary/10 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <Building2 className="size-3.5" aria-hidden />
                    Gerencia
                  </p>
                  <SelectorFiltrable
                    aria-label="Gerencia"
                    className="h-10 bg-white"
                    opciones={[...gerenciasConAlgo.map((g) => g.ruta), ...gerencias.filter((g) => !gerenciasConAlgo.some((x) => x.id === g.id)).map((g) => rutaGerencia(g.id, gerencias)).sort((a, b) => a.localeCompare(b, 'es'))]}
                    valor={gerenciaId ? rutaGerencia(gerenciaId, gerencias) : ''}
                    alCambiar={(ruta) => {
                      const id = gerencias.find((g) => rutaGerencia(g.id, gerencias) === ruta)?.id ?? ''
                      setGerencia(id)
                      setCaja('')
                      cambiarDeCaja()
                      setIzquierda(marcarTraidos(id))
                      setDerecha(marcarTraidos(id))
                    }}
                    textoTodos="Todas las gerencias"
                    placeholderBusqueda="Buscar gerencia…"
                    textoSinResultados="No hay gerencias con ese nombre."
                    destacadas={gerenciasTraidas.map((id) => rutaGerencia(id, gerencias))}
                    textoDestacadas="Gerencias de lo que marcaste"
                  />
                </div>
                <div className="space-y-2.5 border-b p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold">
                      <Files className="size-4 text-primary" aria-hidden />
                      Documentos en Archivo Intermedio
                    </h2>
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">{disponibles.length}</span>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                    <Input type="search" aria-label="Buscar documentos disponibles" placeholder="Buscar código, descripción, solicitud o caja…" className="h-9 pl-8" value={buscado} onChange={(e) => setBuscado(e.target.value)} />
                  </div>
                  {puedeMover && disponibles.length > 0 && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="size-4 accent-primary" checked={disponibles.filter((d) => gerenciaId === '' || d.gerenciaId === gerenciaId).every((d) => izquierda.has(d.id))} onChange={(e) => setIzquierda(alternar(izquierda, disponibles.filter((d) => gerenciaId === '' || d.gerenciaId === gerenciaId).map((d) => d.id), e.target.checked))} />
                        Marcar todos los de la lista
                      </label>
                      {marcadosIzquierda.length > 0 && (
                        <span className="font-semibold text-primary">
                          {marcadosIzquierda.length} {marcadosIzquierda.length === 1 ? 'marcado' : 'marcados'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <ul key={sacados.join()} className="max-h-[28rem] space-y-2 overflow-y-auto bg-muted/30 p-2.5">
                  {paginas.filas.map((d) => (
                    <TarjetaDeDocumento key={d.id} documento={d} solicitud={codigoDeSolicitud(d)} detalle={dondeEsta(d)} gerencia={gerenciaId !== '' && d.gerenciaId === gerenciaId ? undefined : rutaGerencia(d.gerenciaId, gerencias)} noEntra={Boolean(caja) && d.gerenciaId !== caja!.gerenciaId} traido={marcadosAntes.has(d.id)} recienSacado={sacados.includes(d.id)} puedeMarcar={puedeMover} marcado={izquierda.has(d.id)} alMarcar={(m) => setIzquierda(alternar(izquierda, [d.id], m))} alVerLog={() => setRastro(d)} />
                  ))}
                  {disponibles.length === 0 && <li className="p-4 text-xs text-muted-foreground">No hay otros documentos de esta gerencia en Archivo Intermedio.</li>}
                </ul>
                <Paginacion {...paginas} className="border-t px-3 py-2" />
              </section>

              {puedeMover && (
                <div className="flex justify-center gap-2 self-center lg:flex-col">
                  <Button type="button" size="icon" title="Meter en la caja" aria-label="Meter en la caja" onClick={() => void mover(marcadosIzquierda, { cajaId: caja!.id, contenedor: destino })} disabled={moviendo || !caja || Boolean(caja.cierre) || marcadosIzquierda.length === 0 || destino === '' || Boolean(problema)}>
                    {moviendo ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
                  </Button>
                  <Button type="button" size="icon" variant="outline" title="Sacar de la caja" aria-label="Sacar de la caja" onClick={() => void mover(marcadosDerecha, null)} disabled={moviendo || marcadosDerecha.length === 0}>
                    <ArrowLeft aria-hidden />
                  </Button>
                </div>
              )}

              <section aria-label="Contenido de la caja" className="overflow-hidden rounded-xl border border-azul-oscuro/30 bg-card">
                <div className="space-y-1.5 border-b border-azul-oscuro/20 bg-azul-oscuro/10 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-azul-oscuro">
                    <Package className="size-3.5" aria-hidden />
                    Caja que se está armando
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="min-w-48 flex-1">
                      <SelectorFiltrable
                        aria-label="Caja que se está armando"
                        className="h-10 bg-white font-mono"
                        opciones={cajas.map(textoDeCaja)}
                        valor={caja ? textoDeCaja(caja) : ''}
                        alCambiar={(texto) => {
                          setCaja(cajas.find((c) => textoDeCaja(c) === texto)?.id ?? '')
                          cambiarDeCaja()
                        }}
                        textoTodos={cajas.length === 0 ? 'No hay cajas de esta gerencia' : 'Elige la caja…'}
                        placeholderBusqueda="Buscar caja…"
                        textoSinResultados="No hay cajas con ese número."
                        destacadas={cajas.filter((c) => cajasTraidas.has(c.id)).map(textoDeCaja)}
                        textoDestacadas="Cajas que marcaste"
                        sinTodos
                      />
                    </div>
                    {puedeCrear && (
                      <Button type="button" variant={cajas.length === 0 ? 'default' : 'outline'} className={cajas.length === 0 ? '' : 'bg-white'} onClick={() => setCreando(true)}>
                        <Plus aria-hidden />
                        Nueva caja
                      </Button>
                    )}
                  </div>
                </div>
                <div className="space-y-2 border-b p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">{caja ? <>Caja <span className="font-mono text-primary">{caja.numero}</span></> : 'Sin caja'}</h2>
                    {caja && <span className="ml-auto"><MarcaCerrada caja={caja} /></span>}
                    {caja && (
                      <Button type="button" variant="outline" size="icon-sm" title="Ver log" aria-label={`Ver log de la caja ${caja.numero}`} onClick={() => setVerLog(true)}>
                        <ScrollText aria-hidden />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {caja
                      ? `Cosidos: ${cocidos.length} · Documentos: ${enLaCaja.length}${deOtrasEtapas > 0 ? ` · Además tiene ${deOtrasEtapas} de otras etapas` : ''}`
                      : puedeCrear ? 'Crea una caja de esta gerencia con «Nueva caja».' : 'Todavía no hay una caja de esta gerencia.'}
                  </p>
                  {caja && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
                      <Input type="search" aria-label="Buscar en la caja" placeholder="Buscar en la caja: código, descripción, solicitud o cosido…" className="h-9 pl-8" value={buscadoEnCaja} onChange={(e) => setBuscadoEnCaja(e.target.value)} />
                    </div>
                  )}
                  {caja?.cierre && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Está cerrada: no se le puede meter nada. Se reabre desde Cajas, o sola si sacas documentos.</p>}
                  {puedeMover && caja && !caja.cierre && (
                    <div className="flex flex-wrap items-start gap-2">
                      <div>
                        <label className="flex items-center gap-2 text-xs font-medium">
                          Cosido nuevo
                          <Input placeholder="Número de cosido" maxLength={20} autoComplete="off" className="h-9 w-44 font-mono text-xs" value={cocido} onChange={(e) => setCocido(e.target.value)} />
                        </label>
                        {problema && <p className="mt-1 text-xs text-destructive">{problema}</p>}
                      </div>
                      {marcadosDerecha.length > 0 && (
                        <Button type="button" size="sm" variant="outline" disabled={moviendo || destino === '' || Boolean(problema)} onClick={() => void mover(marcadosDerecha, { cajaId: caja.id, contenedor: destino })}>
                          Cambiar de cosido
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <div className="max-h-[28rem] space-y-2.5 overflow-y-auto p-2.5">
                  {grupos.length > 1 && enCajaBuscadas.length === 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs font-medium text-azul-oscuro hover:underline"
                        onClick={() => setPlegados(grupos.every((g) => plegados.has(`${caja!.id}:${g.texto}`)) ? new Set() : new Set(grupos.map((g) => `${caja!.id}:${g.texto}`)))}
                      >
                        <ChevronsUpDown className="size-3.5" aria-hidden />
                        {grupos.every((g) => plegados.has(`${caja!.id}:${g.texto}`)) ? 'Ver todos los documentos' : 'Ver solo los cosidos'}
                      </button>
                    </div>
                  )}
                  {enCajaBuscadas.length > 0 && gruposVisibles.length === 0 && <p className="text-xs text-muted-foreground">Nada en esta caja coincide.</p>}
                  {gruposVisibles.map((g) => {
                    const ids = g.documentos.map((d) => d.id)
                    // Los de Archivo Intermedio del cosido, aunque el buscador muestre solo algunos.
                    const delCocido = grupos.find((x) => x.texto === g.texto)?.documentos ?? []
                    // Con todas las etapas: un cosido con algo todavía en proceso no está vacío.
                    const total = contenido?.contenedores.find((c) => c.texto === g.texto)?.documentos.length ?? 0
                    // Lo marcado a la izquierda y lo marcado de otros cosidos de esta caja.
                    const paraAqui = [...marcadosIzquierda, ...marcadosDerecha.filter((id) => !delCocido.some((d) => d.id === id))]
                    const clave = `${caja!.id}:${g.texto}`
                    // Al buscar se muestran abiertos, para ver lo encontrado.
                    const plegado = plegados.has(clave) && enCajaBuscadas.length === 0
                    const marcadosAqui = delCocido.filter((d) => derecha.has(d.id)).length
                    return (
                      <div key={claveDeCocido(caja!.id, g.texto || 'sin')} className="overflow-hidden rounded-lg border border-azul-oscuro/25 bg-white">
                        <div className="flex items-center gap-2 border-b border-azul-oscuro/15 bg-azul-oscuro/10 pr-1.5 text-xs">
                        <button
                          type="button"
                          aria-expanded={!plegado}
                          aria-label={`${plegado ? 'Ver' : 'Ocultar'} los documentos del cosido ${g.texto || 'sin número'}`}
                          disabled={enCajaBuscadas.length > 0}
                          onClick={() => setPlegados(alternar(plegados, [clave], !plegado))}
                          className="ml-1.5 grid size-6 shrink-0 place-items-center rounded text-azul-oscuro hover:bg-azul-oscuro/15 disabled:opacity-40"
                        >
                          {plegado ? <ChevronDown className="size-4" aria-hidden /> : <ChevronUp className="size-4" aria-hidden />}
                        </button>
                        <label className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-3 pl-1">
                          {puedeMover && <input type="checkbox" disabled={ids.length === 0} checked={ids.length > 0 && ids.every((id) => derecha.has(id))} onChange={(e) => setDerecha(alternar(derecha, ids, e.target.checked))} />}
                          <Package className="size-4 text-azul-oscuro" aria-hidden />
                          <span className="font-mono text-[13px] font-semibold text-azul-oscuro">{g.texto || 'Sin cosido'}</span>
                          <span className="text-muted-foreground">
                            {ids.length < delCocido.length ? `${ids.length} de ` : ''}
                            {delCocido.length} {delCocido.length === 1 ? 'documento' : 'documentos'}
                            {total > delCocido.length ? ` · ${total - delCocido.length} de otras etapas` : ''}
                            {plegado && marcadosAqui > 0 ? ` · ${marcadosAqui} ${marcadosAqui === 1 ? 'marcado' : 'marcados'}` : ''}
                          </span>
                        </label>
                          {puedeMover && !caja!.cierre && g.texto && paraAqui.length > 0 && (
                            <button
                              type="button"
                              disabled={moviendo}
                              onClick={() => void mover(paraAqui, { cajaId: caja!.id, contenedor: g.texto })}
                              className="inline-flex items-center gap-1.5 rounded-full border border-azul-oscuro/40 bg-background py-1 pr-1.5 pl-3 text-xs font-semibold whitespace-nowrap text-azul-oscuro shadow-xs transition-colors hover:bg-azul-oscuro hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                            >
                              <ArrowDownToLine className="size-3.5" aria-hidden />
                              Poner aquí
                              <span className="min-w-5 rounded-full bg-azul-oscuro/15 px-1.5 text-center text-[11px] tabular-nums">{paraAqui.length}</span>
                            </button>
                          )}
                          {puedeMover && !caja!.cierre && g.texto && (
                            <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" title="Quitar el cosido" aria-label={`Quitar el cosido ${g.texto}`} onClick={() => setQuitando({ texto: g.texto, documentos: total })}>
                              <Trash2 aria-hidden />
                            </Button>
                          )}
                        </div>
                        <ul className="divide-y pl-3" hidden={plegado}>
                          {g.documentos.map((d) => (
                            <FilaDeDocumento key={d.id} documento={d} solicitud={codigoDeSolicitud(d)} puedeMarcar={puedeMover} marcado={derecha.has(d.id)} alMarcar={(m) => setDerecha(alternar(derecha, [d.id], m))} alVerLog={() => setRastro(d)} traido={marcadosAntes.has(d.id)} />
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                  {caja && grupos.length === 0 && <p className="p-4 text-xs text-muted-foreground">La caja está vacía. Marca documentos de la izquierda, escribe un cosido nuevo y pulsa la flecha →.</p>}
                </div>
              </section>
            </div>
            {quitando && (
              <Dialog open onOpenChange={(abierto) => !abierto && !moviendo && setQuitando(null)}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle>{quitando.documentos > 0 ? `El cosido «${quitando.texto}» no se puede quitar` : `¿Seguro que quieres quitar el cosido «${quitando.texto}»?`}</DialogTitle>
                    <DialogDescription>
                      {quitando.documentos > 0
                        ? `Tiene ${quitando.documentos} ${quitando.documentos === 1 ? 'documento' : 'documentos'}. Primero hay que pasarlos a otro cosido o sacarlos de la caja.`
                        : 'Está vacío. Se quita de la caja.'}
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button type="button" variant="outline" disabled={moviendo} onClick={() => setQuitando(null)}>
                      {quitando.documentos > 0 ? 'Cerrar' : 'Cancelar'}
                    </Button>
                    {quitando.documentos === 0 && (
                      <Button type="button" variant="destructive" disabled={moviendo} onClick={() => void quitarCocido(quitando.texto)}>
                        {moviendo && <Loader2 className="animate-spin" aria-hidden />}
                        Sí, quitar
                      </Button>
                    )}
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            {creando && (
              <DialogoCaja
                caja={null}
                conDocumentos={false}
                actor={actor}
                hoy={configuracion.fechaReferencia}
                gerenciaInicial={gerenciaId || gerenciasTraidas.find((g) => !conCajaAbierta.some((c) => c.gerenciaId === g)) || caja?.gerenciaId || null}
                alCerrar={() => setCreando(false)}
                alTerminar={(creada) => {
                  // La nueva queda elegida; si es de otra gerencia que la del filtro, el filtro pasa a la suya.
                  if (creada) {
                    if (gerenciaId !== '' && creada.gerenciaId !== gerenciaId) setGerencia(creada.gerenciaId)
                    setCaja(creada.id)
                    cambiarDeCaja()
                  }
                  consulta.reintentar()
                }}
              />
            )}
            <PanelLogCaja caja={verLog ? (caja ?? null) : null} alCerrar={() => setVerLog(false)} />
            <PanelLogDocumento documento={rastro} solicitud={rastro ? codigoDeSolicitud(rastro) : ''} alCerrar={() => setRastro(null)} />
          </div>
        )
      }
    </EstadoBloque>
  )
}

interface PropsDeDocumento {
  documento: Documento
  solicitud: string
  puedeMarcar: boolean
  marcado: boolean
  alMarcar: (marcado: boolean) => void
  alVerLog: () => void
  /** Venía marcado al entrar: se distingue por el borde mientras se está en esta pantalla. */
  traido: boolean
}

/** Un documento que se puede meter en la caja: su tarjeta, con la solicitud y dónde está ahora. */
function TarjetaDeDocumento({ documento, solicitud, detalle, gerencia, noEntra, traido, puedeMarcar, marcado, alMarcar, alVerLog, recienSacado }: PropsDeDocumento & { detalle: string; gerencia?: string | undefined; noEntra: boolean; recienSacado: boolean }) {
  const sinCaja = detalle === 'Sin caja'
  return (
    <li className={`flex items-start rounded-lg bg-card transition-colors ${traido ? 'border-2 border-amarillo' : marcado ? 'border border-primary ring-1 ring-primary/30' : 'border hover:border-primary/40'} ${marcado ? 'bg-primary/5' : ''}`}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 p-2.5 text-xs">
        {puedeMarcar && <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={marcado} onChange={(e) => alMarcar(e.target.checked)} />}
        <span className="min-w-0 space-y-1.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-primary">{documento.codigoDocumento ?? documento.codigoBarras}</span>
            {recienSacado && <span className="rounded-full bg-amarillo/40 px-2 py-0.5 text-[11px] font-semibold text-neutral-900">Recién sacado</span>}
          </span>
          <span className="block text-[13px] leading-snug font-medium">{documento.titulo}</span>
          <span className="flex flex-wrap gap-1.5">
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Solicitud {solicitud}</span>
            <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] ${sinCaja ? 'bg-amber-100 text-amber-900' : 'bg-azul-oscuro/10 text-azul-oscuro'}`}>
              <Package className="size-3" aria-hidden />
              {detalle}
            </span>
            {gerencia && (
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${noEntra ? 'bg-amber-100 text-amber-900' : 'bg-primary/10 text-primary'}`}>
                {noEntra ? 'Otra gerencia: ' : ''}
                {gerencia}
              </span>
            )}
          </span>
        </span>
      </label>
      <Button type="button" variant="ghost" size="icon-sm" className="m-1.5" title="Ver log del documento" aria-label={`Ver log de ${documento.codigoDocumento ?? documento.codigoBarras}`} onClick={alVerLog}>
        <ScrollText aria-hidden />
      </Button>
    </li>
  )
}

function FilaDeDocumento({ documento, solicitud, traido, puedeMarcar, marcado, alMarcar, alVerLog }: PropsDeDocumento) {
  return (
    <li className={`flex items-start ${traido ? 'border-l-4 border-l-amarillo' : ''}`}>
      <label className={`flex min-w-0 flex-1 items-start gap-2 px-3 py-2 text-xs ${marcado ? 'bg-primary/10' : 'hover:bg-muted/30'}`}>
        {puedeMarcar && <input type="checkbox" className="mt-0.5" checked={marcado} onChange={(e) => alMarcar(e.target.checked)} />}
        <span className="min-w-0">
          <span className="font-mono font-semibold text-primary">{documento.codigoDocumento ?? documento.codigoBarras}</span> {documento.titulo}
          <span className="block text-muted-foreground">Solicitud {solicitud}</span>
        </span>
      </label>
      <Button type="button" variant="ghost" size="icon-sm" className="m-1" title="Ver log del documento" aria-label={`Ver log de ${documento.codigoDocumento ?? documento.codigoBarras}`} onClick={alVerLog}>
        <ScrollText aria-hidden />
      </Button>
    </li>
  )
}
