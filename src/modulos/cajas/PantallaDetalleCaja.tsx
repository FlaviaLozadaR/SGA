import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Box, CheckCircle2, ChevronRight, History, Package, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_CAJA } from '@/lib/etiquetas'
import { fechaLocalHoy, formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { TONO_CAJA } from '@/lib/tonos'
import { claveDeCocido, ETIQUETAS_ESTADO_CONTENEDOR, FORMATO_NUMERO_CAJA, type Caja, type Documento } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { SelectorCaja } from '@/components/comunes/SelectorCaja'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { PanelHistorialDocumento } from '@/modulos/documentos/PanelHistorialDocumento'
import { destinoEtiquetaDeCaja, destinoEtiquetaDeCocido } from '@/modulos/documentos/etiquetas'
import { listarCocidos, textoDelCodigo } from './cocidos'
import { filasResumenCierre } from './resumenCierre'
import { useActor } from '@/sesion/sesion'

export function PantallaDetalleCaja() {
  const { id } = useParams<{ id: string }>()
  const { gerencias, usuarios } = useDatosComunes()
  const actor = useActor()
  const navegar = useNavigate()
  const [asistente, setAsistente] = useState(false)
  const [documentoHistorial, setDocumentoHistorial] = useState<Documento | null>(null)

  const consultaCaja = useConsulta(
    () => servicios.cajas.obtener(id!),
    `detalle-caja:${id}`,
  )

  const consultaDocs = useConsulta(
    () => listarTodo(servicios.documentos, { filtros: { cajaId: id } }),
    `docs-caja:${id}`,
  )

  const consultaCocidos = useConsulta(() => listarTodo(servicios.contenedores, { filtros: { cajaId: id } }), `cocidos-caja:${id}`)

  const consultaHistorial = useConsulta(
    () => listarTodo(servicios.historial, { filtros: { entidadId: id } }),
    `historial-caja:${id}`,
  )

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (gId: string) => m.get(gId) ?? gId
  }, [gerencias])

  const nombreUsuario = useMemo(() => {
    const m = new Map(usuarios.map((u) => [u.id, u.nombre]))
    return (uId: string) => m.get(uId) ?? uId
  }, [usuarios])

  const contenedores = useMemo(() => {
    const mapa = new Map<string, Documento[]>()
    for (const d of consultaDocs.datos ?? []) {
      const clave = d.contenedor ?? '(Sin contenedor)'
      if (!mapa.has(clave)) mapa.set(clave, [])
      mapa.get(clave)!.push(d)
    }
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [consultaDocs.datos])

  const cocidos = useMemo(
    () => (consultaCaja.datos ? listarCocidos([consultaCaja.datos], consultaDocs.datos ?? [], consultaCocidos.datos ?? []) : []),
    [consultaCaja.datos, consultaDocs.datos, consultaCocidos.datos],
  )
  const cocidoDe = (nombre: string) => cocidos.find((c) => c.clave === claveDeCocido(id!, nombre))

  if (consultaCaja.error) {
    return (
      <div className="space-y-4">
        <EncabezadoPagina titulo="Caja no encontrada" descripcion="La caja indicada no existe o no tienes acceso." />
        <Button onClick={() => navegar(rutaDe({ pantallaId: 'cajas' }))}>Volver a cajas</Button>
      </div>
    )
  }

  if (!consultaCaja.datos) {
    return (
      <div className="space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const caja = consultaCaja.datos

  return (
    <div className="space-y-6">
      <BotonVolver a={rutaDe({ pantallaId: 'cajas' })}>Volver a cajas</BotonVolver>
      <EncabezadoPagina
        titulo={`Caja ${caja.numero}`}
        descripcion={caja.descripcion || 'Sin descripción.'}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline">
              <Link to={rutaDe(destinoEtiquetaDeCaja(caja.id))}>
                <Printer className="size-4" aria-hidden />
                Imprimir etiqueta
              </Link>
            </Button>
            {caja.tipo === 'temporal' && caja.estado === 'abierta' && (
              <Button onClick={() => setAsistente(true)}>
                <ArrowRight className="size-4" aria-hidden />
                Pasar a caja definitiva
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Datos de la caja */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Box className="size-4" aria-hidden />
              Datos de la caja
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Fila etiqueta="Tipo" valor={caja.tipo === 'temporal' ? 'Temporal' : 'Definitiva'} />
            <Fila etiqueta="Estado">
              <EstadoBadge etiqueta={ETIQUETAS_ESTADO_CAJA[caja.estado]} tono={TONO_CAJA[caja.estado]} />
            </Fila>
            <Fila etiqueta="Gerencia" valor={nombreGerencia(caja.gerenciaId)} />
            <Fila etiqueta="Ubicación" valor={caja.ubicacion} />
            {caja.precinto1 && <Fila etiqueta="Precinto 1" valor={caja.precinto1} />}
            {caja.precinto2 && <Fila etiqueta="Precinto 2" valor={caja.precinto2} />}
            {caja.codigoAnterior && <Fila etiqueta="Código anterior" valor={caja.codigoAnterior} />}
            <Fila etiqueta="Recibida" valor={formatearFecha(caja.fechaRecepcion)} />
          </CardContent>
        </Card>

        {/* Historial */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <History className="size-4" aria-hidden />
              Historial
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EstadoBloque
              consulta={consultaHistorial}
              esqueleto={<EsqueletoFilas filas={4} />}
              esVacio={(d) => d.length === 0}
              mensajeVacio="Sin eventos."
            >
              {(eventos) => (
                <ul className="divide-y text-sm">
                  {eventos.map((e) => (
                    <li key={e.id} className="py-2">
                      <p className="font-medium">{e.accion}</p>
                      {e.detalle && <p className="text-muted-foreground">{e.detalle}</p>}
                      <p className="text-xs text-muted-foreground">
                        {nombreUsuario(e.usuarioId)} · <time dateTime={e.fecha}>{formatearFechaHora(e.fecha)}</time>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </EstadoBloque>
          </CardContent>
        </Card>
      </div>

      {/* Contenedores */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Package className="size-4" aria-hidden />
            Contenedores y documentos
          </CardTitle>
        </CardHeader>
        <CardContent>
          <EstadoBloque
            consulta={consultaDocs}
            esqueleto={<EsqueletoFilas filas={6} />}
            esVacio={(d) => d.length === 0}
            mensajeVacio="Esta caja no tiene documentos."
          >
            {() => (
              <div className="space-y-4">
                {contenedores.map(([nombre, docs]) => (
                  <div key={nombre}>
                    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="text-sm font-medium">
                        {nombre} ({docs.length})
                      </h3>
                      {cocidoDe(nombre) && (
                        <>
                          <span className="font-mono text-xs text-muted-foreground" title="Código de barras del cocido">
                            {textoDelCodigo(cocidoDe(nombre)!)}
                          </span>
                          <EstadoBadge etiqueta={ETIQUETAS_ESTADO_CONTENEDOR[cocidoDe(nombre)!.estado]} tono={cocidoDe(nombre)!.estado === 'definitivo' ? 'exito' : cocidoDe(nombre)!.estado === 'libre' ? 'neutro' : 'info'} />
                          <Button asChild size="sm" variant="outline" className="ml-auto">
                            <Link to={rutaDe(destinoEtiquetaDeCocido(caja.numero, nombre))}>
                              <Printer aria-hidden />
                              Imprimir etiqueta del cocido
                            </Link>
                          </Button>
                        </>
                      )}
                    </div>
                    <ul className="divide-y rounded-md border text-sm">
                      {docs.map((d) => (
                        <li key={d.id}>
                          <button
                            type="button"
                            onClick={() => setDocumentoHistorial(d)}
                            title="Ver el historial de este documento"
                            aria-label={`Ver el historial del documento ${d.codigoBarras}: ${d.titulo}`}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            <span className="font-mono text-xs text-muted-foreground">{d.codigoBarras}</span>
                            <span className="min-w-0 flex-1 truncate">{d.titulo}</span>
                            <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </EstadoBloque>
        </CardContent>
      </Card>

      <PanelHistorialDocumento documento={documentoHistorial} alCerrar={() => setDocumentoHistorial(null)} />

      {asistente && consultaDocs.datos && (
        <AsistenteCierre
          caja={caja}
          documentos={consultaDocs.datos}
          actor={actor}
          onCerrar={() => setAsistente(false)}
          onExito={() => {
            setAsistente(false)
            toast.success('Caja cerrada. Documentos movidos a caja definitiva.')
            consultaCaja.reintentar()
            consultaDocs.reintentar()
            consultaHistorial.reintentar()
          }}
        />
      )}
    </div>
  )
}

function Fila({ etiqueta, valor, children }: { etiqueta: string; valor?: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <span className="w-32 shrink-0 text-muted-foreground">{etiqueta}</span>
      <span className="flex-1">{children ?? valor ?? '—'}</span>
    </div>
  )
}

// ---------- Asistente de cierre ----------

type Paso = 'destino' | 'contenedores' | 'resumen' | 'confirmado'

interface EstadoAsistente {
  cajaDestinoId: string
  cajaDestino: Caja | null
  movimientos: Map<string, string>
}

interface PropsAsistente {
  caja: Caja
  documentos: Documento[]
  actor: ReturnType<typeof useActor>
  onCerrar: () => void
  onExito: () => void
}

function AsistenteCierre({ caja, documentos, actor, onCerrar, onExito }: PropsAsistente) {
  const [paso, setPaso] = useState<Paso>('destino')
  const { gerencias } = useDatosComunes()
  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (gId: string) => m.get(gId) ?? gId
  }, [gerencias])
  const [estado, setEstado] = useState<EstadoAsistente>({
    cajaDestinoId: '',
    cajaDestino: null,
    movimientos: new Map(),
  })
  const [guardando, setGuardando] = useState(false)
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null)

  const consultaCajas = useConsulta(
    () => listarTodo(servicios.cajas, { filtros: { tipo: 'definitiva', gerenciaId: caja.gerenciaId } }),
    `cajas-definitivas:${caja.gerenciaId}`,
  )

  const cajasFiltradas = useMemo(
    () => (consultaCajas.datos ?? []).filter((c) => c.estado === 'abierta'),
    [consultaCajas.datos],
  )

  const contenedoresOrigen = useMemo(() => {
    const m = new Map<string, Documento[]>()
    for (const d of documentos) {
      const k = d.contenedor ?? '(Sin contenedor)'
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(d)
    }
    return [...m.entries()]
  }, [documentos])

  const PASOS: Paso[] = ['destino', 'contenedores', 'resumen', 'confirmado']
  const indice = PASOS.indexOf(paso)

  async function confirmar() {
    setGuardando(true)
    setErrorGuardar(null)
    try {
      const movimientos = documentos.map((d) => ({
        documentoId: d.id,
        contenedor: estado.movimientos.get(d.id) ?? d.contenedor ?? '',
      }))
      await servicios.cajas.cerrar(
        { cajaOrigenId: caja.id, cajaDestinoId: estado.cajaDestinoId, movimientos },
        actor,
      )
      setPaso('confirmado')
    } catch (e) {
      setErrorGuardar(e instanceof Error ? e.message : 'Error al cerrar la caja.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCerrar() }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Pasar a caja definitiva</DialogTitle>
          <DialogDescription>
            Mueve todos los documentos de la caja temporal {caja.numero} a una caja definitiva.
          </DialogDescription>
        </DialogHeader>

        {/* Indicador de pasos */}
        {paso !== 'confirmado' && (
          <ol className="flex items-center gap-2 text-xs text-muted-foreground">
            {(['destino', 'contenedores', 'resumen'] as Paso[]).map((p, i) => (
              <li key={p} className="flex items-center gap-2">
                <span className={`size-5 rounded-full flex items-center justify-center text-xs font-medium ${indice >= i ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                  {i + 1}
                </span>
                <span>{p === 'destino' ? 'Caja destino' : p === 'contenedores' ? 'Contenedores' : 'Resumen'}</span>
                {i < 2 && <ChevronRight className="size-3" />}
              </li>
            ))}
          </ol>
        )}

        {/* Paso 1: Elegir caja destino */}
        {paso === 'destino' && (
          <PasoDestino
            cajas={cajasFiltradas}
            cargando={!consultaCajas.datos}
            cajaDestinoId={estado.cajaDestinoId}
            onElegir={(id, c) => setEstado((e) => ({ ...e, cajaDestinoId: id, cajaDestino: c }))}
            onSiguiente={() => {
              const movs = new Map<string, string>()
              for (const d of documentos) movs.set(d.id, d.contenedor ?? '')
              setEstado((e) => ({ ...e, movimientos: movs }))
              setPaso('contenedores')
            }}
            gerenciaId={caja.gerenciaId}
            nombreGerencia={nombreGerencia}
            actor={actor}
          />
        )}

        {/* Paso 2: Asignar contenedores */}
        {paso === 'contenedores' && (
          <PasoContenedores
            contenedoresOrigen={contenedoresOrigen}
            movimientos={estado.movimientos}
            onChange={(docId, contenedor) =>
              setEstado((e) => {
                const m = new Map(e.movimientos)
                m.set(docId, contenedor)
                return { ...e, movimientos: m }
              })
            }
            onAnterior={() => setPaso('destino')}
            onSiguiente={() => setPaso('resumen')}
          />
        )}

        {/* Paso 3: Resumen */}
        {paso === 'resumen' && estado.cajaDestino && (
          <PasoResumen
            cajaOrigen={caja}
            cajaDestino={estado.cajaDestino}
            documentos={documentos}
            movimientos={estado.movimientos}
            errorGuardar={errorGuardar}
            guardando={guardando}
            onAnterior={() => setPaso('contenedores')}
            onConfirmar={confirmar}
          />
        )}

        {/* Paso 4: Confirmado */}
        {paso === 'confirmado' && (
          <div className="space-y-4 py-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-green-500" aria-hidden />
            <p className="text-lg font-medium">¡Caja cerrada!</p>
            <p className="text-sm text-muted-foreground">
              Los {documentos.length} documentos se movieron a la caja definitiva.
            </p>
            <DialogFooter>
              <Button onClick={onExito}>Cerrar</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------- Pasos del asistente ----------

function PasoDestino({
  cajas,
  cargando,
  cajaDestinoId,
  onElegir,
  onSiguiente,
  gerenciaId,
  nombreGerencia,
  actor,
}: {
  cajas: Caja[]
  cargando: boolean
  cajaDestinoId: string
  onElegir: (id: string, caja: Caja) => void
  onSiguiente: () => void
  gerenciaId: string
  nombreGerencia: (gerenciaId: string) => string
  actor: ReturnType<typeof useActor>
}) {
  const [creando, setCreando] = useState(false)
  const [localCajas, setLocalCajas] = useState<Caja[]>([])

  if (cargando) return <Skeleton className="h-24 w-full" />

  const todasCajas = [...cajas, ...localCajas.filter((c) => !cajas.some((e) => e.id === c.id))]

  return (
    <div className="min-w-0 space-y-4">
      <div className="min-w-0 space-y-1">
        <Label htmlFor="caja-destino">Caja definitiva de destino</Label>
        {todasCajas.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay cajas definitivas abiertas de esta gerencia.</p>
        ) : (
          <SelectorCaja
            id="caja-destino"
            cajas={todasCajas}
            nombreGerencia={nombreGerencia}
            valor={cajaDestinoId}
            alCambiar={(id) => {
              const elegida = todasCajas.find((c) => c.id === id)
              if (elegida) onElegir(id, elegida)
            }}
            placeholder="Elegir caja definitiva…"
          />
        )}
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setCreando(true)}
      >
        <Package className="size-4 mr-1" />
        Crear caja definitiva nueva
      </Button>
      {creando && (
        <DialogoCrearDefinitiva
          actor={actor}
          gerenciaId={gerenciaId}
          onCerrar={() => setCreando(false)}
          alCrear={(c) => {
            setLocalCajas((prev) => [...prev, c])
            setCreando(false)
            onElegir(c.id, c)
          }}
        />
      )}
      <DialogFooter>
        <Button disabled={!cajaDestinoId} onClick={onSiguiente}>
          Siguiente
        </Button>
      </DialogFooter>
    </div>
  )
}

function PasoContenedores({
  contenedoresOrigen,
  movimientos,
  onChange,
  onAnterior,
  onSiguiente,
}: {
  contenedoresOrigen: [string, Documento[]][]
  movimientos: Map<string, string>
  onChange: (docId: string, contenedor: string) => void
  onAnterior: () => void
  onSiguiente: () => void
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Asigna el contenedor de destino para cada grupo. Puedes cambiarlo por documento.
      </p>
      <div className="max-h-72 overflow-y-auto space-y-4 pr-1">
        {contenedoresOrigen.map(([nombre, docs]) => (
          <div key={nombre}>
            <h4 className="mb-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">{nombre}</h4>
            <ul className="divide-y rounded border text-sm">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-xs">{d.titulo}</span>
                  <Input
                    className="w-36 h-7 text-xs"
                    value={movimientos.get(d.id) ?? ''}
                    onChange={(e) => onChange(d.id, e.target.value)}
                    placeholder="Contenedor…"
                    aria-label={`Contenedor de ${d.titulo}`}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onAnterior}>Anterior</Button>
        <Button onClick={onSiguiente}>Siguiente</Button>
      </DialogFooter>
    </div>
  )
}

function PasoResumen({
  cajaOrigen,
  cajaDestino,
  documentos,
  movimientos,
  errorGuardar,
  guardando,
  onAnterior,
  onConfirmar,
}: {
  cajaOrigen: Caja
  cajaDestino: Caja
  documentos: Documento[]
  movimientos: Map<string, string>
  errorGuardar: string | null
  guardando: boolean
  onAnterior: () => void
  onConfirmar: () => void
}) {
  const contenedoresDestino = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of documentos) {
      const c = movimientos.get(d.id) ?? d.contenedor ?? ''
      m.set(c, (m.get(c) ?? 0) + 1)
    }
    return [...m.entries()]
  }, [documentos, movimientos])

  const filas = useMemo(
    () => filasResumenCierre(documentos, movimientos, cajaOrigen, cajaDestino),
    [documentos, movimientos, cajaOrigen, cajaDestino],
  )
  const conCambio = filas.filter((f) => f.cambiaContenedor).length

  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground" role="status">
          {conCambio === 0
            ? 'Ningún documento cambia de contenedor.'
            : `${conCambio} de ${filas.length} ${filas.length === 1 ? 'documento cambia' : 'documentos cambian'} de contenedor (resaltados).`}
        </p>
        {/* Se puede enfocar para recorrer la tabla con el teclado cuando hay muchos documentos. */}
        <div
          role="region"
          tabIndex={0}
          aria-label="Documentos que se mueven, de dónde a dónde"
          className="max-h-64 overflow-auto rounded-md border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full caption-bottom text-sm">
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Código de barras</TableHead>
                <TableHead>Título</TableHead>
                <TableHead>De</TableHead>
                <TableHead>A</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filas.map((f) => (
                <TableRow key={f.documentoId} data-cambia={f.cambiaContenedor || undefined} className={f.cambiaContenedor ? 'bg-amber-100/60 hover:bg-amber-100' : undefined}>
                  <TableCell className="font-medium tabular-nums">{f.codigoBarras}</TableCell>
                  <TableCell className="max-w-56 truncate" title={f.titulo}>{f.titulo}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="block tabular-nums">{f.de.caja}</span>
                    <span className="block text-xs text-muted-foreground">{f.de.contenedor}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="block tabular-nums">{f.a.caja}</span>
                    <span className={f.cambiaContenedor ? 'block text-xs font-medium text-amber-900' : 'block text-xs text-muted-foreground'}>
                      {f.a.contenedor}
                      {f.cambiaContenedor && (
                        <>
                          {' '}
                          <span className="ml-1 rounded bg-amber-200 px-1 py-0.5 text-[10px] uppercase">Cambia</span>
                        </>
                      )}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </table>
        </div>
      </div>
      <div className="rounded-lg border p-4 text-sm space-y-2">
        <p><span className="text-muted-foreground w-32 inline-block">Caja origen</span> {cajaOrigen.numero} (temporal)</p>
        <p><span className="text-muted-foreground w-32 inline-block">Caja destino</span> {cajaDestino.numero} (definitiva)</p>
        <p><span className="text-muted-foreground w-32 inline-block">Documentos</span> {documentos.length}</p>
        <p className="text-muted-foreground font-medium mt-2">Contenedores en destino:</p>
        {contenedoresDestino.map(([c, n]) => (
          <p key={c} className="pl-4">— {c || '(sin contenedor)'}: {n} doc(s)</p>
        ))}
      </div>
      {errorGuardar && <p className="text-sm text-destructive">{errorGuardar}</p>}
      <DialogFooter>
        <Button variant="outline" onClick={onAnterior} disabled={guardando}>Anterior</Button>
        <Button onClick={onConfirmar} disabled={guardando}>
          {guardando ? 'Cerrando…' : 'Confirmar y cerrar caja'}
        </Button>
      </DialogFooter>
    </div>
  )
}

// ---------- Diálogo crear caja definitiva (dentro del asistente) ----------

const esquemaNuevaDef = z
  .object({
    ubicacion: z.string().trim().min(1, 'Indica la ubicación.'),
    codigoAnterior: z
      .string()
      .trim()
      .refine((v) => v === '' || FORMATO_NUMERO_CAJA.test(v), 'El código anterior debe tener 9 dígitos.'),
    precinto1: z.string().trim(),
    precinto2: z.string().trim(),
    descripcion: z.string().trim().max(200, 'Hasta 200 caracteres.'),
    fechaRecepcion: z.string().min(1, 'Indica la fecha.'),
  })
  .refine((v) => v.precinto1 === '' || v.precinto1 !== v.precinto2, {
    path: ['precinto2'],
    message: 'Los dos precintos no pueden ser iguales.',
  })

type ValoresDef = z.infer<typeof esquemaNuevaDef>

function DialogoCrearDefinitiva({
  actor,
  gerenciaId,
  onCerrar,
  alCrear,
}: {
  actor: ReturnType<typeof useActor>
  gerenciaId: string
  onCerrar: () => void
  alCrear: (c: Caja) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<ValoresDef>({
    resolver: zodResolver(esquemaNuevaDef),
    defaultValues: { ubicacion: '', codigoAnterior: '', precinto1: '', precinto2: '', descripcion: '', fechaRecepcion: fechaLocalHoy() },
  })

  async function onSubmit(vals: ValoresDef) {
    setError(null)
    try {
      const caja = await servicios.cajas.crear({
        tipo: 'definitiva',
        gerenciaId,
        ubicacion: vals.ubicacion,
        codigoAnterior: vals.codigoAnterior || null,
        precinto1: vals.precinto1 || null,
        precinto2: vals.precinto2 || null,
        descripcion: vals.descripcion,
        fechaRecepcion: vals.fechaRecepcion,
      }, actor)
      alCrear(caja)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al crear.')
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onCerrar() }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Nueva caja definitiva</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
          <div className="space-y-1">
            <Label htmlFor="ub-def">Ubicación *</Label>
            <Input id="ub-def" {...register('ubicacion')} />
            {errors.ubicacion && <p className="text-xs text-destructive">{errors.ubicacion.message}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="desc-def">Descripción</Label>
            <Textarea id="desc-def" {...register('descripcion')} rows={2} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="fecha-def">Fecha de recepción *</Label>
            <Controller
              control={control}
              name="fechaRecepcion"
              render={({ field }) => <CampoFecha id="fecha-def" valor={field.value} alCambiar={field.onChange} vaciarSiEsInvalida />}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>Crear</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
