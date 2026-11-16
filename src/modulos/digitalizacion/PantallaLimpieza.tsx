import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Crop,
  Eraser,
  FilePlus,
  History,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_LIMPIEZA } from '@/lib/etiquetas'
import { TONO_LIMPIEZA_PAGINA } from '@/lib/tonos'
import { cn } from '@/lib/utils'
import {
  compararConteo,
  devolucionDeCalidad,
  estadoDeCola,
  motivoNoPuedeCorregir,
  paginasActivas,
  puedeEnviarseACalidad,
  puedeOperarDigitalizacion,
  type Documento,
  type Id,
  type Pagina,
} from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios, type OperacionCorreccion } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { ComparadorPagina, type HerramientaActiva, type PuntoMancha, type Zona } from './ComparadorPagina'
import { InsigniaLimpieza } from './InsigniaLimpieza'

const RADIOS = [
  { id: 'pequena', etiqueta: 'Pequeña', radio: 0.012 },
  { id: 'mediana', etiqueta: 'Mediana', radio: 0.03 },
  { id: 'grande', etiqueta: 'Grande', radio: 0.06 },
] as const

const PASO_ZOOM = 0.25
const ZOOM_MINIMO = 0.5
const ZOOM_MAXIMO = 3

export function PantallaLimpieza() {
  const [parametros] = useSearchParams()
  const documentoId = parametros.get('documento')
  return documentoId ? <Revision documentoId={documentoId} paginaInicial={Number(parametros.get('pagina')) || 1} /> : <Elegir soloDudosas={parametros.get('estadoLimpieza') === 'dudosa'} />
}

// ---------------------------------------------------------------- sin documento: elegir cuál abrir

type FiltroEstado = 'todos' | 'limpio_con_avisos' | 'con_error' | 'limpio' | 'corregido_a_mano'

const FILTROS: { id: FiltroEstado; etiqueta: string }[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'limpio_con_avisos', etiqueta: 'Limpio con avisos' },
  { id: 'con_error', etiqueta: 'Con error' },
  { id: 'limpio', etiqueta: 'Limpio' },
  { id: 'corregido_a_mano', etiqueta: 'Corregido a mano' },
]

function prioridadEstado(estado: ReturnType<typeof estadoDeCola>): number {
  if (estado === 'limpio_con_avisos') return 0
  if (estado === 'con_error') return 1
  return 2
}

function Elegir({ soloDudosas }: { soloDudosas: boolean }) {
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos')
  const [busqueda, setBusqueda] = useState('')

  const consulta = useConsulta(async () => {
    const [documentos, paginas, cajas] = await Promise.all([
      listarTodo(servicios.documentos),
      listarTodo(servicios.paginas),
      listarTodo(servicios.cajas),
    ])
    return { documentos, paginas, cajas }
  }, 'limpieza-elegir')

  // Documentos con limpieza terminada (no limpiando) y con páginas escaneadas.
  const conEscaneo = useMemo(() => {
    if (!consulta.datos) return []
    const conPaginas = new Set(consulta.datos.paginas.map((p) => p.documentoId))
    return consulta.datos.documentos
      .filter((d) => d.limpieza && d.limpieza !== 'limpiando' && conPaginas.has(d.id))
      .slice()
      .sort((a, b) => prioridadEstado(estadoDeCola(a)) - prioridadEstado(estadoDeCola(b)))
  }, [consulta.datos])

  const cajaMap = useMemo(() => {
    const m = new Map<Id, string>()
    for (const c of consulta.datos?.cajas ?? []) m.set(c.id, c.numero)
    return m
  }, [consulta.datos])

  // Páginas dudosas activas agrupadas por documentoId.
  const dudosasPorDoc = useMemo(() => {
    const m = new Map<Id, number>()
    for (const p of consulta.datos?.paginas ?? []) {
      if (p.estadoLimpieza === 'dudosa' && !p.eliminada) m.set(p.documentoId, (m.get(p.documentoId) ?? 0) + 1)
    }
    return m
  }, [consulta.datos])

  // Para la vista soloDudosas.
  const dudosas = useMemo(
    () => (consulta.datos?.paginas ?? []).filter((p) => p.estadoLimpieza === 'dudosa' && !p.eliminada),
    [consulta.datos],
  )
  const documentoDe = (id: Id) => consulta.datos?.documentos.find((d) => d.id === id)

  // Contadores por estado (sobre todos los docs con escaneo, antes de filtros de búsqueda).
  const contadores = useMemo(() => {
    const m = new Map<FiltroEstado, number>()
    m.set('todos', conEscaneo.length)
    for (const f of FILTROS.filter((f) => f.id !== 'todos')) {
      m.set(f.id, conEscaneo.filter((d) => estadoDeCola(d) === f.id).length)
    }
    return m
  }, [conEscaneo])

  // Lista filtrada y buscada.
  const listaMostrada = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return conEscaneo.filter((d) => {
      if (filtroEstado !== 'todos' && estadoDeCola(d) !== filtroEstado) return false
      if (!q) return true
      const numeroCaja = d.cajaId ? (cajaMap.get(d.cajaId) ?? '') : ''
      return (
        d.codigoBarras.toLowerCase().includes(q) ||
        d.titulo.toLowerCase().includes(q) ||
        numeroCaja.toLowerCase().includes(q)
      )
    })
  }, [conEscaneo, filtroEstado, busqueda, cajaMap])

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Limpieza y revisión"
        descripcion={
          soloDudosas
            ? 'Páginas que el sistema marcó como dudosas. La limpieza ya siguió su camino: esto es solo por si quieres mirarlas.'
            : 'Revisión de documentos limpiados. Abre uno si una página quedó mal y necesita corrección a mano.'
        }
        acciones={
          <Button asChild variant="outline">
            <Link to={rutaDe({ pantallaId: 'cola-digitalizacion' })}>
              <ArrowLeft aria-hidden />
              Cola de digitalización
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent>
          {consulta.error ? (
            <MensajeError error={consulta.error} />
          ) : !consulta.datos ? (
            <Skeleton className="h-32 w-full" />
          ) : soloDudosas ? (
            dudosas.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay páginas dudosas pendientes.</p>
            ) : (
              <ul className="divide-y text-sm">
                {dudosas.map((p) => {
                  const d = documentoDe(p.documentoId)
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0">
                        <span className="font-medium tabular-nums">{d?.codigoBarras ?? p.documentoId}</span> · página {p.numero}
                        <span className="block truncate text-xs text-muted-foreground">{p.motivoDuda ?? d?.titulo}</span>
                      </span>
                      <Button asChild size="sm" variant="outline">
                        <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: p.documentoId, pagina: String(p.numero) } })}>Abrir</Link>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )
          ) : conEscaneo.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay documentos con escaneo terminado. Súbelos desde la cola de digitalización.</p>
          ) : (
            <div className="space-y-4">
              {/* Filtros por estado */}
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
                {FILTROS.map((f) => {
                  const cuenta = contadores.get(f.id) ?? 0
                  if (f.id !== 'todos' && cuenta === 0) return null
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="radio"
                      aria-checked={filtroEstado === f.id}
                      onClick={() => setFiltroEstado(f.id)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        filtroEstado === f.id
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border hover:bg-muted',
                      )}
                    >
                      {f.etiqueta} <span className="opacity-70">({cuenta})</span>
                    </button>
                  )
                })}
              </div>

              {/* Buscador */}
              <div className="relative max-w-xs">
                <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="search"
                  placeholder="Código, título o n.° de caja…"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="h-8 pl-8 text-sm"
                  aria-label="Buscar documentos"
                />
              </div>

              {/* Lista */}
              {listaMostrada.length === 0 ? (
                <p className="text-sm text-muted-foreground">Ningún documento coincide con la búsqueda.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {listaMostrada.map((d) => {
                    const estado = estadoDeCola(d)
                    const nDudosas = dudosasPorDoc.get(d.id) ?? 0
                    return (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium tabular-nums">{d.codigoBarras}</span>
                          {' · '}
                          <span className="text-muted-foreground">{d.titulo}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          {estado && (
                            <span className="flex items-center gap-1.5">
                              <InsigniaLimpieza estado={estado} />
                              {nDudosas > 0 && (
                                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">
                                  {nDudosas} {nDudosas === 1 ? 'pág. dudosa' : 'págs. dudosas'}
                                </span>
                              )}
                            </span>
                          )}
                          <Button asChild size="sm" variant="outline">
                            <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: d.id } })}>Abrir</Link>
                          </Button>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- un documento: antes y después, y correcciones

/** Docs ya abiertos en esta sesión de navegación: no se vuelven a ofrecer como "Siguiente con avisos". */
const docYaRevisados = new Set<Id>()

interface EntradaDeshacer {
  operacion: OperacionCorreccion
  descripcion: string
  /** La página donde se hizo: deshacer y rehacer vuelven a ella. */
  paginaId: Id
  indice: number
}

interface SobreescrituraPagina {
  hashCorregida?: string | null
  hashOriginal?: string | null
  estadoLimpieza: Pagina['estadoLimpieza']
}

function Revision({ documentoId, paginaInicial }: { documentoId: Id; paginaInicial: number }) {
  const actor = useActor()
  const navigate = useNavigate()
  const [version, setVersion] = useState(0)
  const consulta = useConsulta(async () => {
    const [documento, paginas, observaciones] = await Promise.all([
      servicios.documentos.obtener(documentoId),
      listarTodo(servicios.paginas, { filtros: { documentoId } }),
      listarTodo(servicios.observaciones, { filtros: { documentoId, estado: 'abierta' } }),
    ])
    return { documento, paginas, observaciones }
  }, `revision:${documentoId}:${version}`)
  const [paginaId, setPaginaId] = useState<Id | null>(null)
  const [zoom, setZoom] = useState(1)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState<'original' | 'eliminar' | null>(null)
  const [dialogoReescaneo, setDialogoReescaneo] = useState(false)
  const [motivoReescaneo, setMotivoReescaneo] = useState('')
  const [dialogoReemplazar, setDialogoReemplazar] = useState(false)
  const [motivoReemplazar, setMotivoReemplazar] = useState('')
  const [archivoReemplazar, setArchivoReemplazar] = useState<File | null>(null)
  const [errorArchivoReemplazar, setErrorArchivoReemplazar] = useState<string | null>(null)
  const [dialogoInsertar, setDialogoInsertar] = useState(false)
  const [archivoInsertar, setArchivoInsertar] = useState<File | null>(null)
  const [posicionInsertar, setPosicionInsertar] = useState('1')
  const [errorArchivoInsertar, setErrorArchivoInsertar] = useState<string | null>(null)
  // Páginas reemplazadas en esta sesión (por id): guarda el hash del original anterior para mostrar "Restaurar".
  const [paginasReemplazadas, setPaginasReemplazadas] = useState(new Map<Id, string>())
  const [recorte, setRecorte] = useState<Zona | null>(null)
  const [mancha, setMancha] = useState<PuntoMancha | null>(null)
  const [modo, setModo] = useState<'recortar' | 'mancha' | null>(null)
  const [radioId, setRadioId] = useState<(typeof RADIOS)[number]['id']>('mediana')
  const [grados, setGrados] = useState('1')

  // Pila de deshacer/rehacer: solo correcciones de esta sesión en la página actual.
  const [pilaDeshacer, setPilaDeshacer] = useState<EntradaDeshacer[]>([])
  const [pilaRehacer, setPilaRehacer] = useState<EntradaDeshacer[]>([])

  // Sobreescrituras locales que evitan un re-query completo al corregir.
  const [sobreescrituras, setSobreescrituras] = useState(new Map<Id, SobreescrituraPagina>())
  // Si la imagen nueva todavía está cargando, mostramos el indicador "Aplicando…".
  const [cargandoImagen, setCargandoImagen] = useState(false)

  // Estado original de la página antes de la primera corrección de esta sesión.
  const estadosOriginalesRef = useRef(new Map<Id, Pagina['estadoLimpieza']>())

  // Consulta ligera para "siguiente documento": solo documentos, sin páginas.
  const consultaCola = useConsulta(() => listarTodo(servicios.documentos), `cola-nav:${documentoId}`)

  // Marcar el documento actual como ya revisado en esta sesión.
  useEffect(() => {
    docYaRevisados.add(documentoId)
  }, [documentoId])

  const documento = consulta.datos?.documento
  const todas = consulta.datos?.paginas ?? []
  const activas = useMemo(() => paginasActivas(todas), [todas])
  const eliminadas = useMemo(() => todas.filter((p) => p.eliminada), [todas])

  const puedeOperar = puedeOperarDigitalizacion(actor)

  // Docs con "Limpio con avisos" que todavía no se han revisado en esta sesión.
  const conAvisosPendientes = useMemo(() => {
    if (!consultaCola.datos) return []
    return consultaCola.datos.filter((d) => {
      if (d.id === documentoId) return false
      if (docYaRevisados.has(d.id)) return false
      return estadoDeCola(d) === 'limpio_con_avisos'
    })
  }, [consultaCola.datos, documentoId])

  const siguienteDoc = conAvisosPendientes[0] ?? null

  // Banner informativo sobre la etapa del documento.
  const devolucion = useMemo(() => (documento ? devolucionDeCalidad(consulta.datos?.observaciones ?? [], documento.id) : null), [documento, consulta.datos])
  const banner = useMemo((): { texto: string; detalle: string; tono: 'exito' | 'info' | 'aviso' } | null => {
    if (!documento) return null
    if (documento.estado === 'en_calidad') {
      return documento.limpieza === 'corregido_a_mano'
        ? { texto: 'En Calidad con tus correcciones.', detalle: 'Calidad verá la versión que guardaste aquí.', tono: 'exito' }
        : { texto: 'Este documento ya está en Calidad.', detalle: 'Puedes seguir corrigiendo; Calidad siempre verá la versión más reciente.', tono: 'info' }
    }
    if (documento.estado === 'observado_imagen') {
      return { texto: 'Calidad devolvió este documento por la imagen.', detalle: 'Revisa las páginas, corrígelas si hace falta, y envíalo de nuevo.', tono: 'aviso' }
    }
    if (puedeEnviarseACalidad(documento)) {
      return { texto: 'Corregido a mano, listo para Calidad.', detalle: 'Envíalo cuando hayas terminado con todas las páginas que necesitaban corrección.', tono: 'info' }
    }
    return null
  }, [documento])

  const actualBase: Pagina | undefined =
    activas.find((p) => p.id === paginaId) ?? activas[Math.min(Math.max(paginaInicial, 1), Math.max(activas.length, 1)) - 1]
  const sobreescritura = actualBase ? sobreescrituras.get(actualBase.id) : undefined
  const actual: Pagina | undefined = sobreescritura ? ({ ...actualBase!, ...sobreescritura } as Pagina) : actualBase

  const posicion = actual ? activas.indexOf(actualBase!) : -1

  const impedimento = documento ? motivoNoPuedeCorregir(documento, actor) : null
  const puedeCorregir = Boolean(documento) && impedimento === null && !ocupado
  const conteo = documento && activas.length > 0 ? compararConteo(documento.cantidadPaginas, activas.length) : null
  const radio = RADIOS.find((r) => r.id === radioId)?.radio ?? 0.03

  const irA = useCallback(
    (nueva: number) => {
      if (activas.length === 0) return
      const destino = activas[Math.min(Math.max(nueva, 0), activas.length - 1)]
      if (destino) setPaginaId(destino.id)
      setModo(null)
      setRecorte(null)
      setMancha(null)
      setConfirmando(null)
      setPilaDeshacer([])
      setPilaRehacer([])
    },
    [activas],
  )

  // Navegación básica con las flechas: izquierda y derecha cambian de página.
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const objetivo = e.target as HTMLElement | null
      if (objetivo && (objetivo.closest('input, textarea, select, [role=combobox]') || objetivo.isContentEditable)) return
      if (e.key === 'ArrowLeft') irA(posicion - 1)
      if (e.key === 'ArrowRight') irA(posicion + 1)
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [irA, posicion])

  const recargar = () => setVersion((v) => v + 1)

  /** Lleva la vista a una página por su id, cerrando lo que estuviera abierto (recorte, mancha…). */
  function irAPagina(id: Id) {
    setPaginaId(id)
    setModo(null)
    setRecorte(null)
    setMancha(null)
    setConfirmando(null)
  }

  /** Aplica una corrección y actualiza el estado local sin recargar toda la pantalla. */
  async function corregir(operacion: OperacionCorreccion, descripcion: string) {
    if (!documento || !actual) return
    const paginaActual = actual
    const idx = paginaActual.indice ?? paginaActual.numero
    setOcupado(true)
    try {
      const pagina = await servicios.limpieza.corregir(documento.id, idx, operacion)
      await servicios.digitalizacion.registrarCorreccion(
        documento.id,
        { indice: idx, descripcion, hashCorregida: pagina.hashCorregida },
        actor,
      )
      // Registrar el estado original antes de la primera corrección de esta sesión.
      if (!estadosOriginalesRef.current.has(paginaActual.id)) {
        estadosOriginalesRef.current.set(paginaActual.id, paginaActual.estadoLimpieza)
      }
      // Actualizar estado local sin re-query para evitar parpadeo.
      setCargandoImagen(true)
      setSobreescrituras((prev) => new Map(prev).set(paginaActual.id, { hashCorregida: pagina.hashCorregida, estadoLimpieza: 'corregida' }))
      setPilaDeshacer((prev) => [...prev, { operacion, descripcion, paginaId: paginaActual.id, indice: idx }])
      setPilaRehacer([])
      setModo(null)
      setRecorte(null)
      setMancha(null)
      setConfirmando(null)
      toast.success(`Página ${paginaActual.numero}: ${descripcion.charAt(0).toLowerCase()}${descripcion.slice(1)}.`)
    } catch (error) {
      setCargandoImagen(false)
      toast.error(error instanceof Error ? error.message : 'No se pudo aplicar la corrección.')
    } finally {
      setOcupado(false)
    }
  }

  /** Deshace la última corrección aplicada en esta sesión. */
  async function deshacer() {
    if (!documento || !actual || pilaDeshacer.length === 0 || ocupado) return
    const ultimaOp = pilaDeshacer[pilaDeshacer.length - 1]!
    const restantes = pilaDeshacer.slice(0, -1)
    // Se deshace lo último que se hizo, esté en la página que esté: se va a esa página y se trabaja ahí.
    const paginaActual = { id: ultimaOp.paginaId }
    const idx = ultimaOp.indice
    if (ultimaOp.paginaId !== actual.id) irAPagina(ultimaOp.paginaId)

    setOcupado(true)
    try {
      // Volver a la imagen limpia y re-aplicar las correcciones restantes.
      const limpia = await servicios.limpieza.corregir(documento.id, idx, { operacion: 'volver_a_la_limpia' })
      let hashFinal = limpia.hashCorregida
      let estadoFinal: Pagina['estadoLimpieza'] = estadosOriginalesRef.current.get(paginaActual.id) ?? 'limpia'

      for (const { operacion } of restantes.filter((e) => e.paginaId === ultimaOp.paginaId)) {
        const resultado = await servicios.limpieza.corregir(documento.id, idx, operacion)
        hashFinal = resultado.hashCorregida
        estadoFinal = 'corregida'
      }

      const descripcionDeshacer = `Deshizo: ${ultimaOp.descripcion.charAt(0).toLowerCase()}${ultimaOp.descripcion.slice(1)}`
      await servicios.digitalizacion.registrarCorreccion(
        documento.id,
        { indice: idx, descripcion: descripcionDeshacer, hashCorregida: hashFinal },
        actor,
      )

      setCargandoImagen(true)
      setSobreescrituras((prev) => new Map(prev).set(paginaActual.id, { hashCorregida: hashFinal, estadoLimpieza: estadoFinal }))
      setPilaDeshacer(restantes)
      setPilaRehacer((prev) => [ultimaOp, ...prev])
      toast.success(`Deshecho: ${ultimaOp.descripcion.charAt(0).toLowerCase()}${ultimaOp.descripcion.slice(1)}.`)
    } catch (error) {
      setCargandoImagen(false)
      toast.error(error instanceof Error ? error.message : 'No se pudo deshacer.')
    } finally {
      setOcupado(false)
    }
  }

  /** Vuelve a aplicar la corrección más reciente que se deshizo. */
  async function rehacer() {
    if (!documento || !actual || pilaRehacer.length === 0 || ocupado) return
    const proximaOp = pilaRehacer[0]!
    const pilaConProxima = [...pilaDeshacer, proximaOp]
    const paginaActual = { id: proximaOp.paginaId }
    const idx = proximaOp.indice
    if (proximaOp.paginaId !== actual.id) irAPagina(proximaOp.paginaId)

    setOcupado(true)
    try {
      await servicios.limpieza.corregir(documento.id, idx, { operacion: 'volver_a_la_limpia' })
      let hashFinal = null
      for (const { operacion } of pilaConProxima.filter((e) => e.paginaId === proximaOp.paginaId)) {
        const resultado = await servicios.limpieza.corregir(documento.id, idx, operacion)
        hashFinal = resultado.hashCorregida
      }

      const descripcionRehacer = `Rehízo: ${proximaOp.descripcion.charAt(0).toLowerCase()}${proximaOp.descripcion.slice(1)}`
      await servicios.digitalizacion.registrarCorreccion(
        documento.id,
        { indice: idx, descripcion: descripcionRehacer, hashCorregida: hashFinal },
        actor,
      )

      setCargandoImagen(true)
      setSobreescrituras((prev) => new Map(prev).set(paginaActual.id, { hashCorregida: hashFinal, estadoLimpieza: 'corregida' }))
      setPilaDeshacer(pilaConProxima)
      setPilaRehacer((prev) => prev.slice(1))
      toast.success(`Rehecho: ${proximaOp.descripcion.charAt(0).toLowerCase()}${proximaOp.descripcion.slice(1)}.`)
    } catch (error) {
      setCargandoImagen(false)
      toast.error(error instanceof Error ? error.message : 'No se pudo rehacer.')
    } finally {
      setOcupado(false)
    }
  }

  /** Vuelve al escaneo original, descartando limpieza y correcciones. */
  async function volverAlOriginalTotal() {
    if (!documento || !actual || ocupado) return
    const paginaActual = actual
    const idx = paginaActual.indice ?? paginaActual.numero
    setOcupado(true)
    try {
      const pagina = await servicios.limpieza.corregir(documento.id, idx, { operacion: 'volver_al_original' })
      await servicios.digitalizacion.registrarCorreccion(
        documento.id,
        { indice: idx, descripcion: 'Volvió al original, sin limpieza automática', hashCorregida: pagina.hashCorregida },
        actor,
      )
      setSobreescrituras((prev) => new Map(prev).set(paginaActual.id, { hashCorregida: pagina.hashCorregida, estadoLimpieza: 'pendiente' }))
      setPilaDeshacer([])
      setPilaRehacer([])
      setConfirmando(null)
      toast.success('Volvió al original sin limpieza automática.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo volver al original.')
    } finally {
      setOcupado(false)
    }
  }

  /** Cada corrección ya se guardó al hacerla: terminar es solo salir, avisando que no se pierde nada. */
  function terminar() {
    toast.success(`Documento ${documento?.codigoBarras ?? ''}: los cambios están guardados.`)
    navigate(rutaDe({ pantallaId: 'cola-digitalizacion' }))
  }

  async function sobreElDocumento(accion: () => Promise<Documento>, aviso: string) {
    setOcupado(true)
    try {
      await accion()
      toast.success(aviso)
      setConfirmando(null)
      recargar()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo hacer el cambio.')
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarReescaneo() {
    if (!documento) return
    setOcupado(true)
    try {
      await servicios.digitalizacion.marcarReescanear(documento.id, actor, motivoReescaneo || null)
      toast.success('Documento marcado para reescanear. Volvió a la cola.')
      setDialogoReescaneo(false)
      setMotivoReescaneo('')
      navigate(rutaDe({ pantallaId: 'cola-digitalizacion' }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo marcar para reescanear.')
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarReemplazar() {
    if (!documento || !actual || !archivoReemplazar) return
    const idx = actual.indice ?? actual.numero
    setOcupado(true)
    try {
      const paginaOcr = await servicios.limpieza.reemplazarPagina(documento.id, idx, archivoReemplazar)
      const resultado = { indice: idx, estado: paginaOcr.dudosa ? 'dudosa' as const : 'limpia' as const, confianza: paginaOcr.confianza, razones: paginaOcr.razones, hashOriginal: paginaOcr.hashOriginal, hashLimpia: paginaOcr.hashLimpia }
      await servicios.digitalizacion.reemplazarPagina(documento.id, actual.id, resultado, actor, motivoReemplazar || null)
      setPaginasReemplazadas((prev) => new Map(prev).set(actual.id, actual.hashOriginal ?? ''))
      setCargandoImagen(true)
      setSobreescrituras((prev) => new Map(prev).set(actual.id, { hashCorregida: paginaOcr.hashLimpia, hashOriginal: paginaOcr.hashOriginal, estadoLimpieza: paginaOcr.dudosa ? 'dudosa' : 'limpia' }))
      setPilaDeshacer([])
      setPilaRehacer([])
      setDialogoReemplazar(false)
      setArchivoReemplazar(null)
      setMotivoReemplazar('')
      toast.success(`Página ${actual.numero} reemplazada y limpiada.`)
      recargar()
    } catch (error) {
      setCargandoImagen(false)
      toast.error(error instanceof Error ? error.message : 'No se pudo reemplazar la página.')
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarRestaurar() {
    if (!documento || !actual) return
    const idx = actual.indice ?? actual.numero
    setOcupado(true)
    try {
      const paginaOcr = await servicios.limpieza.restaurarPaginaAnterior(documento.id, idx)
      const resultado = { indice: idx, estado: paginaOcr.dudosa ? 'dudosa' as const : 'limpia' as const, confianza: paginaOcr.confianza, razones: paginaOcr.razones, hashOriginal: paginaOcr.hashOriginal, hashLimpia: paginaOcr.hashLimpia }
      await servicios.digitalizacion.restaurarPaginaAnterior(documento.id, actual.id, resultado, actor)
      setPaginasReemplazadas((prev) => { const m = new Map(prev); m.delete(actual.id); return m })
      setCargandoImagen(true)
      setSobreescrituras((prev) => new Map(prev).set(actual.id, { hashCorregida: paginaOcr.hashLimpia, hashOriginal: paginaOcr.hashOriginal, estadoLimpieza: paginaOcr.dudosa ? 'dudosa' : 'limpia' }))
      setPilaDeshacer([])
      setPilaRehacer([])
      toast.success(`Página ${actual.numero} restaurada al escaneo anterior.`)
      recargar()
    } catch (error) {
      setCargandoImagen(false)
      toast.error(error instanceof Error ? error.message : 'No se pudo restaurar la versión anterior.')
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarInsertar() {
    if (!documento || !archivoInsertar) return
    const posNum = Number(posicionInsertar)
    if (!Number.isInteger(posNum) || posNum < 1) return
    setOcupado(true)
    try {
      const paginaOcr = await servicios.limpieza.insertarPagina(documento.id, posNum, archivoInsertar)
      const resultado = { indice: paginaOcr.indiceNuevo, estado: paginaOcr.dudosa ? 'dudosa' as const : 'limpia' as const, confianza: paginaOcr.confianza, razones: paginaOcr.razones, hashOriginal: paginaOcr.hashOriginal, hashLimpia: paginaOcr.hashLimpia }
      await servicios.digitalizacion.insertarPagina(documento.id, posNum, resultado, actor)
      setDialogoInsertar(false)
      setArchivoInsertar(null)
      setPosicionInsertar('1')
      toast.success(`Página insertada en la posición ${posNum}.`)
      recargar()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo insertar la página.')
    } finally {
      setOcupado(false)
    }
  }

  if (consulta.error) {
    return (
      <div className="space-y-4">
        <MensajeError error={consulta.error} />
        <Button asChild variant="outline">
          <Link to={rutaDe({ pantallaId: 'cola-digitalizacion' })}>Volver a la cola</Link>
        </Button>
      </div>
    )
  }
  if (!documento) {
    return (
      <div className="space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-[34rem] w-full" />
      </div>
    )
  }

  const estado = estadoDeCola(documento)
  const hashAntes = actual?.hashOriginal ?? null
  const hashDespues = actual ? (actual.hashCorregida ?? actual.hashLimpia ?? null) : null
  const hayImagenLimpia = Boolean(actual && (actual.estadoLimpieza === 'limpia' || actual.estadoLimpieza === 'dudosa' || actual.estadoLimpieza === 'corregida'))
  const indice = actual ? (actual.indice ?? actual.numero) : 0
  const herramienta: HerramientaActiva =
    modo === 'recortar' ? { tipo: 'recortar', zona: recorte, alCambiar: setRecorte } : modo === 'mancha' ? { tipo: 'mancha', punto: mancha, radio, alCambiar: setMancha } : null
  const sinImagenes = activas.length === 0
  const aplicando = ocupado || cargandoImagen

  return (
    <div className="space-y-5">
      <BotonVolver a={rutaDe({ pantallaId: 'cola-digitalizacion' })}>Volver a la cola</BotonVolver>
      <EncabezadoPagina
        titulo={`Documento ${documento.codigoBarras}`}
        descripcion={documento.titulo}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            {estado && <InsigniaLimpieza estado={estado} dudosas={activas.filter((p) => p.estadoLimpieza === 'dudosa').map((p) => p.numero)} />}
            {puedeOperar && puedeEnviarseACalidad(documento) && (
              <Button size="sm" disabled={ocupado} onClick={() => void sobreElDocumento(() => servicios.digitalizacion.enviarACalidad(documento.id, actor), 'Enviado a Calidad.')}>
                Reenviar a Calidad
              </Button>
            )}
            {puedeOperar && (documento.estado === 'en_digitalizacion' || documento.estado === 'observado_imagen' || documento.estado === 'en_calidad') && (
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setDialogoReescaneo(true)}>
                <ScanLine className="size-3.5" aria-hidden />
                Reescanear
              </Button>
            )}
            <Button size="sm" variant={siguienteDoc ? 'outline' : 'default'} disabled={ocupado} onClick={terminar}>
              <Check className="size-3.5" aria-hidden />
              Listo, volver a la cola
            </Button>
            {siguienteDoc && (
              <Button asChild size="sm">
                <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: siguienteDoc.id } })}>
                  Siguiente con avisos ({conAvisosPendientes.length})
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Diálogo: marcar para reescanear */}
      <Dialog open={dialogoReescaneo} onOpenChange={setDialogoReescaneo}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar para reescanear</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p>El documento volverá a <strong>Por digitalizar</strong>. El escaneo anterior y todos sus originales quedan guardados.</p>
            <div className="space-y-1.5">
              <Label htmlFor="motivo-reescaneo">Motivo (opcional)</Label>
              <Textarea
                id="motivo-reescaneo"
                placeholder="Ej: página 2, contenido cortado en el borde derecho"
                value={motivoReescaneo}
                onChange={(e) => setMotivoReescaneo(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoReescaneo(false)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button onClick={() => void confirmarReescaneo()} disabled={ocupado}>
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo: reemplazar página */}
      <Dialog open={dialogoReemplazar} onOpenChange={(v) => { setDialogoReemplazar(v); if (!v) { setArchivoReemplazar(null); setErrorArchivoReemplazar(null); setMotivoReemplazar('') } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reemplazar página {actual?.numero}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p>Sube una imagen o PDF de <strong>una sola hoja</strong>. Se limpiará automáticamente y ocupará el mismo lugar. El escaneo anterior queda guardado y se puede restaurar.</p>
            <div className="space-y-1.5">
              <Label htmlFor="archivo-reemplazar">Archivo (PNG, JPG o PDF de una página)</Label>
              <Input
                id="archivo-reemplazar"
                type="file"
                accept="image/png,image/jpeg,image/tiff,.pdf"
                className="cursor-pointer"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  setArchivoReemplazar(f)
                  setErrorArchivoReemplazar(null)
                }}
              />
              {errorArchivoReemplazar && <p className="text-xs text-destructive">{errorArchivoReemplazar}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="motivo-reemplazar">Motivo (opcional)</Label>
              <Textarea
                id="motivo-reemplazar"
                placeholder="Ej: página borrosa, contenido cortado…"
                value={motivoReemplazar}
                onChange={(e) => setMotivoReemplazar(e.target.value)}
                rows={2}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoReemplazar(false)} disabled={ocupado}>Cancelar</Button>
            <Button onClick={() => void confirmarReemplazar()} disabled={ocupado || !archivoReemplazar}>Reemplazar y limpiar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo: insertar página */}
      <Dialog open={dialogoInsertar} onOpenChange={(v) => { setDialogoInsertar(v); if (!v) { setArchivoInsertar(null); setErrorArchivoInsertar(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Agregar página faltante</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p>Sube una imagen o PDF de <strong>una sola hoja</strong>. Se limpiará automáticamente y se insertará en la posición elegida.</p>
            <div className="space-y-1.5">
              <Label htmlFor="archivo-insertar">Archivo (PNG, JPG o PDF de una página)</Label>
              <Input
                id="archivo-insertar"
                type="file"
                accept="image/png,image/jpeg,image/tiff,.pdf"
                className="cursor-pointer"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  setArchivoInsertar(f)
                  setErrorArchivoInsertar(null)
                }}
              />
              {errorArchivoInsertar && <p className="text-xs text-destructive">{errorArchivoInsertar}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="posicion-insertar">Posición (1 = antes de todas)</Label>
              <Input
                id="posicion-insertar"
                type="number"
                min={1}
                max={activas.length + 1}
                value={posicionInsertar}
                onChange={(e) => setPosicionInsertar(e.target.value)}
                className="h-8 w-24"
              />
              <p className="text-xs text-muted-foreground">El documento tiene {activas.length} página{activas.length !== 1 ? 's' : ''}. La nueva puede ir en 1–{activas.length + 1}.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoInsertar(false)} disabled={ocupado}>Cancelar</Button>
            <Button
              onClick={() => void confirmarInsertar()}
              disabled={ocupado || !archivoInsertar || !Number.isInteger(Number(posicionInsertar)) || Number(posicionInsertar) < 1 || Number(posicionInsertar) > activas.length + 1}
            >
              Insertar y limpiar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Banner de etapa */}
      {banner && (
        <div
          role="status"
          className={cn(
            'rounded-lg border px-4 py-3 text-sm',
            banner.tono === 'exito' && 'border-green-200 bg-green-50 text-green-950',
            banner.tono === 'info' && 'border-sky-200 bg-sky-50 text-sky-950',
            banner.tono === 'aviso' && 'border-amber-300 bg-amber-50 text-amber-950',
          )}
        >
          <span className="font-medium">{banner.texto}</span>{' '}
          <span className="opacity-80">{banner.detalle}</span>
          {documento.estado === 'observado_imagen' && devolucion && (
            <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1 rounded-md bg-white/70 px-3 py-2">
              <p className="min-w-0 flex-1">
                <span className="font-medium">Motivo de Calidad:</span> «{devolucion.motivo}»
                {devolucion.paginaNumero !== null && <span className="font-medium"> · Página señalada: {devolucion.paginaNumero}</span>}
              </p>
              {devolucion.paginaNumero !== null && activas.some((p) => p.numero === devolucion.paginaNumero) && (
                <Button type="button" size="sm" variant="outline" className="bg-white" onClick={() => irA(activas.findIndex((p) => p.numero === devolucion.paginaNumero))}>
                  Ir a la página {devolucion.paginaNumero}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {conteo && !conteo.coincide && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {conteo.aviso}
        </p>
      )}
      {impedimento && <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">{impedimento}</p>}

      {sinImagenes ? (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            Este documento no tiene páginas escaneadas en el sistema. Los documentos de ejemplo no traen imágenes; sube un escaneo desde la cola.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[15rem_minmax(0,1fr)_17rem]">
          {/* Páginas */}
          <Card className="min-w-0 gap-3 py-4">
            <CardHeader className="px-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">Páginas ({activas.length})</CardTitle>
                {puedeCorregir && (
                  <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={() => { setPosicionInsertar(String(activas.length + 1)); setDialogoInsertar(true) }}>
                    <FilePlus className="size-3.5" aria-hidden />
                    Agregar
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="px-2">
              <ol className="max-h-[30rem] space-y-1 overflow-y-auto pr-1" aria-label="Páginas del documento">
                {activas.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => irA(i)}
                      aria-current={p.id === actualBase?.id ? 'page' : undefined}
                      className={cn(
                        'flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        p.id === actualBase?.id ? 'bg-accent font-medium' : 'hover:bg-muted',
                      )}
                    >
                      <span className="tabular-nums">Página {p.numero}</span>
                      <EstadoBadge
                        etiqueta={ETIQUETAS_ESTADO_LIMPIEZA[(sobreescrituras.get(p.id)?.estadoLimpieza ?? p.estadoLimpieza)]}
                        tono={TONO_LIMPIEZA_PAGINA[(sobreescrituras.get(p.id)?.estadoLimpieza ?? p.estadoLimpieza)]}
                      />
                    </button>
                    {puedeCorregir && (
                      <span className="flex flex-col">
                        <button
                          type="button"
                          aria-label={`Subir la página ${p.numero}`}
                          disabled={i === 0}
                          onClick={() => void sobreElDocumento(() => servicios.digitalizacion.moverPagina(documento.id, p.id, p.numero - 1, actor), `La página ${p.numero} pasó a la posición ${p.numero - 1}.`)}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Bajar la página ${p.numero}`}
                          disabled={i === activas.length - 1}
                          onClick={() => void sobreElDocumento(() => servicios.digitalizacion.moverPagina(documento.id, p.id, p.numero + 1, actor), `La página ${p.numero} pasó a la posición ${p.numero + 1}.`)}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" aria-hidden />
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              {eliminadas.length > 0 && (
                <div className="mt-3 border-t pt-3">
                  <p className="px-2 text-xs font-medium text-muted-foreground">Eliminadas</p>
                  <ul className="mt-1 space-y-1">
                    {eliminadas.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 px-2 text-sm">
                        <span className="text-muted-foreground line-through">Página {p.indice ?? p.numero}</span>
                        {puedeCorregir && (
                          <Button size="sm" variant="ghost" onClick={() => void sobreElDocumento(() => servicios.digitalizacion.restaurarPagina(documento.id, p.id, actor), 'Página restaurada al final del documento.')}>
                            <Undo2 aria-hidden />
                            Restaurar
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Antes y después */}
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Cambiar de página">
                <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={posicion <= 0} onClick={() => irA(posicion - 1)}>
                  <ArrowLeft aria-hidden />
                </Button>
                <span className="min-w-28 text-center text-sm tabular-nums" aria-live="polite">
                  Página {actual?.numero} de {activas.length}
                </span>
                <Button variant="outline" size="icon-sm" aria-label="Página siguiente" disabled={posicion >= activas.length - 1} onClick={() => irA(posicion + 1)}>
                  <ArrowLeft className="rotate-180" aria-hidden />
                </Button>
              </div>
              <div className="flex items-center gap-1" role="group" aria-label="Zoom">
                <Button variant="outline" size="icon-sm" aria-label="Alejar" disabled={zoom <= ZOOM_MINIMO} onClick={() => setZoom((z) => Math.max(ZOOM_MINIMO, z - PASO_ZOOM))}>
                  <Minus aria-hidden />
                </Button>
                <Button variant="ghost" size="sm" className="min-w-14 tabular-nums" aria-label={`${Math.round(zoom * 100)} %, ajustar al ancho`} onClick={() => setZoom(1)}>
                  {Math.round(zoom * 100)} %
                </Button>
                <Button variant="outline" size="icon-sm" aria-label="Acercar" disabled={zoom >= ZOOM_MAXIMO} onClick={() => setZoom((z) => Math.min(ZOOM_MAXIMO, z + PASO_ZOOM))}>
                  <Plus aria-hidden />
                </Button>
              </div>
            </div>

            {/* Barra de deshacer / rehacer */}
            {actual && hayImagenLimpia && (
              <div className="flex flex-wrap items-start gap-3 rounded-lg border bg-muted/20 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pilaDeshacer.length === 0 || aplicando}
                    onClick={() => void deshacer()}
                    aria-label="Deshacer la última corrección"
                  >
                    <Undo2 aria-hidden />
                    Deshacer
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pilaRehacer.length === 0 || aplicando}
                    onClick={() => void rehacer()}
                    aria-label="Rehacer la corrección deshecha"
                  >
                    <Redo2 aria-hidden />
                    Rehacer
                  </Button>
                  {confirmando === 'original' ? (
                    <span className="flex items-center gap-1.5 text-xs">
                      ¿Descartar la limpieza y volver al escaneo original?
                      <Button size="sm" disabled={ocupado} onClick={() => void volverAlOriginalTotal()}>
                        Sí
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmando(null)}>
                        No
                      </Button>
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={aplicando}
                      onClick={() => setConfirmando('original')}
                    >
                      Al original
                    </Button>
                  )}
                </div>
                {pilaDeshacer.length > 0 && (
                  <ol className="ml-1 flex flex-col gap-0.5 text-xs text-muted-foreground" aria-label="Correcciones aplicadas">
                    {[...pilaDeshacer].reverse().slice(0, 5).map((entrada, i) => (
                      <li key={i} className={cn(i === 0 && 'font-medium text-foreground')}>
                        {entrada.descripcion}
                      </li>
                    ))}
                    {pilaDeshacer.length > 5 && (
                      <li className="opacity-60">+{pilaDeshacer.length - 5} más</li>
                    )}
                  </ol>
                )}
              </div>
            )}

            {actual && (
              <div className="relative">
                {aplicando && (
                  <div
                    aria-live="polite"
                    aria-label="Aplicando corrección"
                    className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-background/70 backdrop-blur-sm"
                  >
                    <span className="rounded-full bg-background px-3 py-1 text-sm shadow-sm">Aplicando…</span>
                  </div>
                )}
                <ComparadorPagina
                  urlAntes={servicios.limpieza.urlImagen(documento.id, indice, 'original', hashAntes)}
                  urlDespues={hayImagenLimpia ? servicios.limpieza.urlImagen(documento.id, indice, 'actual', hashDespues) : null}
                  sinDespues={actual.estadoLimpieza === 'error' ? `No se pudo limpiar esta página: ${actual.razones?.[0] ?? 'error desconocido'}` : 'Esta página todavía no se limpió.'}
                  zoom={zoom}
                  etiquetaPagina={`la página ${actual.numero}`}
                  herramienta={herramienta}
                  onImagenCargada={() => setCargandoImagen(false)}
                />
              </div>
            )}
          </div>

          {/* Herramientas e información */}
          <div className="min-w-0 space-y-4">
            {actual && (
              <Card className="gap-2 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="text-base">Esta página</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 px-4 text-sm">
                  <p>
                    <EstadoBadge etiqueta={ETIQUETAS_ESTADO_LIMPIEZA[actual.estadoLimpieza]} tono={TONO_LIMPIEZA_PAGINA[actual.estadoLimpieza]} />
                  </p>
                  {actual.confianza != null && (
                    <p>
                      Confianza de la limpieza: <strong className="tabular-nums">{Math.round(actual.confianza * 100)} %</strong>
                    </p>
                  )}
                  {actual.estadoLimpieza === 'dudosa' && (actual.razones ?? []).length > 0 && (
                    <ul className="list-disc space-y-1 pl-4 text-amber-950">
                      {(actual.razones ?? []).map((razon) => (
                        <li key={razon}>{razon}</li>
                      ))}
                    </ul>
                  )}
                  {actual.estadoLimpieza === 'limpia' && <p className="text-muted-foreground">El sistema la limpió sin dudas. No hace falta tocarla.</p>}
                  {actual.estadoLimpieza === 'corregida' && <p className="text-muted-foreground">Se corrigió a mano. Puedes deshacer los cambios con los botones de arriba.</p>}
                  {actual.hashOriginal && (
                    <p className="break-all text-xs text-muted-foreground" title="Huella (SHA-256) del original: prueba de que no se modificó.">
                      Original: <span className="font-mono">{actual.hashOriginal.slice(0, 16)}…</span>
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {puedeCorregir && actual && hayImagenLimpia && (
              <Card className="gap-3 py-4">
                <CardHeader className="px-4">
                  <CardTitle className="text-base">Corregir a mano</CardTitle>
                  <p className="text-xs text-muted-foreground">Solo por si la limpieza quedó mal. El original nunca se modifica.</p>
                </CardHeader>
                <CardContent className="space-y-4 px-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Girar</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => void corregir({ operacion: 'girar', grados: 90 }, 'Giró 90° a la izquierda')}>
                        <RotateCcw aria-hidden />
                        90° izq.
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => void corregir({ operacion: 'girar', grados: -90 }, 'Giró 90° a la derecha')}>
                        <RotateCw aria-hidden />
                        90° der.
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => void corregir({ operacion: 'girar', grados: 180 }, 'Giró 180°')}>
                        180°
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="grados" className="text-xs font-medium text-muted-foreground">
                      Enderezar (grados, + antihorario)
                    </Label>
                    <div className="flex gap-1.5">
                      <Input id="grados" type="number" step="0.1" min={-15} max={15} value={grados} onChange={(e) => setGrados(e.target.value)} className="h-8" />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!Number.isFinite(Number(grados)) || Number(grados) === 0 || Math.abs(Number(grados)) > 15}
                        onClick={() => void corregir({ operacion: 'enderezar', grados: Number(grados) }, `Enderezó ${Number(grados).toLocaleString('es-BO')}°`)}
                      >
                        Aplicar
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Recortar</p>
                    {modo === 'recortar' ? (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">Arrastra sobre «Después» para marcar lo que se queda.</p>
                        <div className="flex gap-1.5">
                          <Button size="sm" disabled={!recorte || recorte.ancho < 0.05 || recorte.alto < 0.05} onClick={() => recorte && void corregir({ operacion: 'recortar', ...recorte }, 'Recortó la página')}>
                            Aplicar recorte
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => { setModo(null); setRecorte(null) }}>
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => { setModo('recortar'); setMancha(null) }}>
                        <Crop aria-hidden />
                        Marcar zona
                      </Button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Quitar mancha</p>
                    <div className="flex gap-1" role="radiogroup" aria-label="Tamaño de la mancha">
                      {RADIOS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          role="radio"
                          aria-checked={radioId === r.id}
                          onClick={() => setRadioId(r.id)}
                          className={cn('rounded-md border px-2 py-1 text-xs', radioId === r.id ? 'border-primary bg-accent' : 'hover:bg-muted')}
                        >
                          {r.etiqueta}
                        </button>
                      ))}
                    </div>
                    {modo === 'mancha' ? (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">Haz clic sobre «Después», en el centro de la mancha.</p>
                        <div className="flex gap-1.5">
                          <Button size="sm" disabled={!mancha} onClick={() => mancha && void corregir({ operacion: 'quitar_mancha', x: mancha.x, y: mancha.y, radio }, 'Quitó una mancha')}>
                            Quitar
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => { setModo(null); setMancha(null) }}>
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => { setModo('mancha'); setRecorte(null) }}>
                        <Eraser aria-hidden />
                        Marcar mancha
                      </Button>
                    )}
                  </div>

                  <div className="space-y-2 border-t pt-3">
                    <Button variant="outline" size="sm" className="w-full justify-start" disabled={aplicando} onClick={() => setDialogoReemplazar(true)}>
                      <ScanLine className="size-3.5" aria-hidden />
                      Reemplazar con nuevo escaneo
                    </Button>
                    {(actual.hashOriginalAnterior ?? paginasReemplazadas.has(actual.id)) && (
                      <Button variant="outline" size="sm" className="w-full justify-start" disabled={aplicando} onClick={() => void confirmarRestaurar()}>
                        <History className="size-3.5" aria-hidden />
                        Restaurar versión anterior
                      </Button>
                    )}
                    {confirmando === 'eliminar' ? (
                      <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs">
                        <p className="font-medium">¿Eliminar la página {actual.numero}?</p>
                        <div className="grid grid-cols-2 gap-2">
                        <Button size="sm" variant="destructive" onClick={() => void sobreElDocumento(() => servicios.digitalizacion.eliminarPagina(documento.id, actual.id, actor), `Página ${actual.numero} eliminada. El original sigue guardado.`)}>
                          Sí, eliminar
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setConfirmando(null)}>
                          No
                        </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Button variant="outline" size="sm" disabled={activas.length <= 1} onClick={() => setConfirmando('eliminar')}>
                          <Trash2 aria-hidden />
                          Eliminar esta página
                        </Button>
                        {activas.length <= 1 && (
                          <p className="text-xs text-muted-foreground">
                            Es la única página del documento y no se puede eliminar. Si el escaneo está mal, usa «Reemplazar con nuevo escaneo».
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Con las flechas del teclado, izquierda y derecha, cambias de página.</p>

      {/* Al final de la pantalla, para no tener que subir: cada cambio ya está guardado. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <p className="text-sm text-muted-foreground">Cada cambio se guarda solo al hacerlo. Cuando termines de revisar, vuelve a la cola.</p>
        <Button disabled={ocupado} onClick={terminar}>
          <Check className="size-4" aria-hidden />
          Listo, volver a la cola
        </Button>
      </div>
    </div>
  )
}
