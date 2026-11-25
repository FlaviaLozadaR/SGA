import { Boxes, ChevronDown, ChevronRight, Package, Plus, Search } from 'lucide-react'
import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { normalizarTexto } from '@/lib/texto'
import { rutaGerencia } from '@/lib/gerencias'
import { problemasDelNumero, type Actor, type Caja } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { listarCocidos } from '../cajas/cocidos'

const MAXIMO_VISIBLE = 60

const TIPOS = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'temporal', etiqueta: 'Temporales' },
  { id: 'definitiva', etiqueta: 'Definitivas' },
] as const

/**
 * «Caja» (solo el Supervisor): donde se crean las cajas y sus contenedores (cocidos). Los números los escribe quien crea, porque
 * en la vida real él sabe cómo se va a organizar: una caja temporal mientras el documento recorre el proceso, y la definitiva al final.
 * Después, quien trabaja los documentos elige su caja y su contenedor de estas listas.
 */
export function PantallaCajas() {
  const actor = useActor()
  const { gerencias, configuracion } = useDatosComunes()
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]['id']>('todas')
  const [creando, setCreando] = useState(false)
  const [abierta, setAbierta] = useState<string | null>(null)

  const consulta = useConsulta(async () => {
    const [cajas, documentos, contenedores] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.contenedores)])
    return { cajas, cocidos: listarCocidos(cajas, documentos, contenedores) }
  }, 'cajas')

  const cajas = useMemo(() => {
    const buscado = normalizarTexto(texto)
    return (consulta.datos?.cajas ?? [])
      .filter((c) => (tipo === 'todas' || c.tipo === tipo) && (buscado === '' || normalizarTexto(`${c.numero} ${c.ubicacion} ${c.descripcion} ${rutaGerencia(c.gerenciaId, gerencias)}`).includes(buscado)))
      .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }))
  }, [consulta.datos, texto, tipo, gerencias])

  const cocidosDe = (cajaId: string) => (consulta.datos?.cocidos ?? []).filter((c) => c.cajaId === cajaId)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Caja
          </h1>
          <p className="text-sm text-muted-foreground">Crea las cajas (temporales y definitivas) y sus contenedores. Quien trabaja los documentos elige su caja y su contenedor de aquí.</p>
        </div>
        <Button onClick={() => setCreando(true)}>
          <Plus aria-hidden />
          Nueva caja
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Buscar cajas" placeholder="Buscar por número, ubicación o gerencia…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <div role="tablist" aria-label="Tipo de caja" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
          {TIPOS.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tipo === id}
              onClick={() => setTipo(id)}
              className={`rounded-md px-4 py-1.5 font-medium ${tipo === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Cajas">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th scope="col" className="w-10 px-4 py-2.5" />
                    {['Número', 'Tipo', 'Gerencia', 'Ubicación', 'Contenedores', 'Estado'].map((t) => (
                      <th key={t} scope="col" className="px-4 py-2.5">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cajas.slice(0, MAXIMO_VISIBLE).map((caja) => {
                    const cocidos = cocidosDe(caja.id)
                    const desplegada = abierta === caja.id
                    return (
                      <Fragment key={caja.id}>
                        <tr className="border-b last:border-0">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              aria-expanded={desplegada}
                              aria-label={`${desplegada ? 'Ocultar' : 'Ver'} los contenedores de la caja ${caja.numero}`}
                              onClick={() => setAbierta(desplegada ? null : caja.id)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              {desplegada ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{caja.numero}</td>
                          <td className="px-4 py-3">
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${caja.tipo === 'definitiva' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                              {caja.tipo === 'definitiva' ? 'Definitiva' : 'Temporal'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">{rutaGerencia(caja.gerenciaId, gerencias)}</td>
                          <td className="px-4 py-3">{caja.ubicacion}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Package className="size-4" aria-hidden />
                              {cocidos.length}
                            </span>
                          </td>
                          <td className="px-4 py-3">{ETIQUETAS_ESTADO_CAJA[caja.estado]}</td>
                        </tr>
                        {desplegada && (
                          <tr className="border-b bg-muted/20">
                            <td />
                            <td colSpan={6} className="px-4 py-4">
                              <ContenedoresDeLaCaja caja={caja} cocidos={cocidos.map((c) => ({ texto: c.texto, documentos: c.documentos }))} actor={actor} alCambiar={consulta.reintentar} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                  {cajas.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                        <Boxes className="mx-auto mb-2 size-6" aria-hidden />
                        {(consulta.datos?.cajas.length ?? 0) === 0 ? 'Todavía no hay cajas. Crea la primera con «Nueva caja».' : 'Ninguna caja coincide con lo que buscas.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {cajas.length > MAXIMO_VISIBLE && <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">Se muestran las {MAXIMO_VISIBLE} más recientes de {cajas.length}: usa el buscador para acotar.</p>}
          </section>
        )}
      </EstadoBloque>

      {creando && <DialogoNuevaCaja actor={actor} hoy={configuracion.fechaReferencia} alCerrar={() => setCreando(false)} alTerminar={consulta.reintentar} />}
    </div>
  )
}

/** Los contenedores (cocidos) de una caja y el campo para agregar uno: el número lo escribe el Supervisor. */
function ContenedoresDeLaCaja({ caja, cocidos, actor, alCambiar }: { caja: Caja; cocidos: { texto: string; documentos: number }[]; actor: Actor; alCambiar: () => void }) {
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
      {cocidos.length === 0 ? (
        <p className="text-sm text-muted-foreground">Esta caja todavía no tiene contenedores.</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label={`Contenedores de la caja ${caja.numero}`}>
          {cocidos.map((c) => (
            <li key={c.texto} className="rounded-md border bg-background px-3 py-1.5 text-xs">
              <span className="font-mono font-semibold">{c.texto}</span>
              <span className="ml-2 text-muted-foreground">
                {c.documentos} {c.documentos === 1 ? 'documento' : 'documentos'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {caja.estado !== 'cerrada' && (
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
    </div>
  )
}

function DialogoNuevaCaja({ actor, hoy, alCerrar, alTerminar }: { actor: Actor; hoy: string; alCerrar: () => void; alTerminar: () => void }) {
  const [numero, setNumero] = useState('')
  const [tipo, setTipo] = useState<'temporal' | 'definitiva'>('temporal')
  const [gerenciaId, setGerenciaId] = useState<string | null>(null)
  const [ubicacion, setUbicacion] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const { gerencias } = useDatosComunes()
  const falta = {
    numero: problemasDelNumero(numero, 'la caja')[0],
    gerencia: gerenciaId === null ? 'Elige la gerencia de la caja.' : undefined,
    ubicacion: ubicacion.trim() === '' ? 'Indica la ubicación de la caja.' : undefined,
  }

  async function crear(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (falta.numero || falta.gerencia || falta.ubicacion || guardando) return
    setGuardando(true)
    try {
      const caja = await servicios.cajas.crear({ numero, tipo, gerenciaId: gerenciaId!, ubicacion, codigoAnterior: null, precinto1: null, precinto2: null, descripcion, fechaRecepcion: hoy }, actor)
      toast.success(`Caja ${caja.numero} creada (${tipo === 'definitiva' ? 'definitiva' : 'temporal'}).`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo crear la caja.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={crear} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nueva caja</DialogTitle>
            <DialogDescription>El número lo escribes tú. Después podrás agregarle sus contenedores.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="caja-numero">
                Número de caja <span className="text-destructive">*</span>
              </Label>
              <Input id="caja-numero" value={numero} onChange={(e) => setNumero(e.target.value)} maxLength={20} placeholder="Ej. CAJA-INT-0479" aria-invalid={intentado && falta.numero ? true : undefined} className={intentado && falta.numero ? 'border-destructive' : ''} />
              {intentado && falta.numero && <p className="text-xs text-destructive">{falta.numero}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="caja-tipo">Tipo</Label>
              <select id="caja-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as 'temporal' | 'definitiva')} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                <option value="temporal">Temporal</option>
                <option value="definitiva">Definitiva</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-gerencia">
              Gerencia <span className="text-destructive">*</span>
            </Label>
            <SelectorGerencia id="caja-gerencia" className="h-10" gerencias={gerencias} valor={gerenciaId} alCambiar={setGerenciaId} aria-invalid={intentado && falta.gerencia ? true : undefined} />
            {intentado && falta.gerencia && <p className="text-xs text-destructive">{falta.gerencia}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-ubicacion">
              Ubicación <span className="text-destructive">*</span>
            </Label>
            <Input id="caja-ubicacion" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Ej. Vagón 2 · Archivo Central, pasillo 4" aria-invalid={intentado && falta.ubicacion ? true : undefined} className={intentado && falta.ubicacion ? 'border-destructive' : ''} />
            {intentado && falta.ubicacion && <p className="text-xs text-destructive">{falta.ubicacion}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="caja-descripcion">Descripción</Label>
            <Input id="caja-descripcion" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Opcional" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando ? 'Creando…' : 'Crear caja'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
