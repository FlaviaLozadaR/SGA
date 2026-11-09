import { AlertTriangle, ArrowLeft, CheckCircle2, History, Minus, Plus, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_DOCUMENTO, ETIQUETAS_ESTADO_LIMPIEZA } from '@/lib/etiquetas'
import { TONO_DOCUMENTO, TONO_LIMPIEZA_PAGINA } from '@/lib/tonos'
import {
  AVISO_SIN_IMAGENES,
  MOTIVO_DEVOLUCION_MAXIMO,
  marcasDeRevision,
  motivoNoPuedeDecidir,
  paginasActivas,
  paginaTieneImagen,
  problemaDelMotivo,
  type Id,
} from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { PanelHistorialDocumento } from '@/modulos/documentos/PanelHistorialDocumento'
import { ComparadorPagina } from '@/modulos/digitalizacion/ComparadorPagina'

const PASO_ZOOM = 0.25
const ZOOM_MINIMO = 0.5
const ZOOM_MAXIMO = 3

export function PantallaRevisionCalidad() {
  const { id } = useParams<{ id: string }>()
  if (!id) return null
  return <Revision documentoId={id} />
}

function Revision({ documentoId }: { documentoId: Id }) {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const [parametros] = useSearchParams()
  const loteDeOrigen = parametros.get('lote')
  const [version, setVersion] = useState(0)
  const consulta = useConsulta(async () => {
    const [documento, paginas] = await Promise.all([
      servicios.documentos.obtener(documentoId),
      listarTodo(servicios.paginas, { filtros: { documentoId } }),
    ])
    const [caja, solicitud, observaciones] = await Promise.all([
      documento.cajaId ? servicios.cajas.obtener(documento.cajaId) : Promise.resolve(null),
      servicios.solicitudes.obtener(documento.solicitudId),
      listarTodo(servicios.observaciones, { filtros: { documentoId } }),
    ])
    return { documento, paginas, caja, solicitud, observaciones }
  }, `revision-calidad:${documentoId}:${version}`)

  const [posicion, setPosicion] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [ocupado, setOcupado] = useState(false)
  const [dialogoDevolver, setDialogoDevolver] = useState(false)
  const [confirmandoAprobar, setConfirmandoAprobar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [paginaDevuelta, setPaginaDevuelta] = useState('')
  const [intento, setIntento] = useState(false)
  const [verHistorial, setVerHistorial] = useState(false)

  const documento = consulta.datos?.documento
  const activas = useMemo(() => paginasActivas(consulta.datos?.paginas ?? []), [consulta.datos])
  const marcas = useMemo(() => (documento ? marcasDeRevision(documento, consulta.datos?.paginas ?? []) : null), [documento, consulta.datos])
  const actual = activas[Math.min(posicion, Math.max(activas.length - 1, 0))]

  const irA = useCallback(
    (nueva: number) => {
      if (activas.length > 0) setPosicion(Math.min(Math.max(nueva, 0), activas.length - 1))
    },
    [activas.length],
  )

  // Las flechas cambian de página, salvo cuando se escribe en un campo.
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const objetivo = e.target as HTMLElement | null
      if (objetivo && (objetivo.closest('input, textarea, select, [role=combobox], [role=dialog]') || objetivo.isContentEditable)) return
      if (e.key === 'ArrowLeft') irA(posicion - 1)
      if (e.key === 'ArrowRight') irA(posicion + 1)
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [irA, posicion])

  // Al llegar a un documento con páginas dudosas, la primera dudosa es la primera que se muestra.
  useEffect(() => {
    if (marcas && marcas.dudosas.length > 0) {
      const primera = activas.findIndex((p) => p.numero === marcas.dudosas[0])
      if (primera >= 0) setPosicion(primera)
    }
  }, [marcas, activas])

  if (consulta.error) {
    return (
      <MensajeError error={consulta.error}>
        <Button asChild variant="outline" size="sm">
          <Link to={rutaDe({ pantallaId: 'calidad' })}>Volver a la cola</Link>
        </Button>
      </MensajeError>
    )
  }
  if (!consulta.datos || !documento || !marcas) {
    return (
      <div role="status" aria-label="Cargando" className="space-y-3">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  const { caja, solicitud, observaciones } = consulta.datos
  const sinImagenes = !activas.some(paginaTieneImagen)
  const impedimento = motivoNoPuedeDecidir(documento, actor)
  const puedeDecidir = impedimento === null
  const nombreGerencia = gerencias.find((g) => g.id === documento.gerenciaId)?.nombre ?? documento.gerenciaId
  const problema = problemaDelMotivo(motivo)
  const numeroDevuelto = paginaDevuelta.trim() === '' ? null : Number(paginaDevuelta)
  const paginaInvalida =
    numeroDevuelto !== null && (!Number.isInteger(numeroDevuelto) || numeroDevuelto < 1 || (activas.length > 0 && numeroDevuelto > activas.length))
  const abiertas = observaciones.filter((o) => o.estado === 'abierta')

  async function aprobar() {
    setOcupado(true)
    try {
      const resultado = await servicios.calidad.aprobar(documentoId, actor)
      const extra = resultado.solicitud ? ' La solicitud quedó completada.' : resultado.caja ? ' La caja quedó aprobada.' : ''
      toast.success(`${resultado.documento.codigoBarras}: aprobado y publicado.${extra}`)
      setConfirmandoAprobar(false)
      setVersion((v) => v + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo aprobar el documento.')
    } finally {
      setOcupado(false)
    }
  }

  async function devolver() {
    setIntento(true)
    if (problema || paginaInvalida) return
    setOcupado(true)
    try {
      const resultado = await servicios.calidad.devolver(documentoId, { motivo, paginaNumero: numeroDevuelto }, actor)
      toast.success(`${resultado.documento.codigoBarras}: devuelto a Digitalización.`)
      setDialogoDevolver(false)
      setMotivo('')
      setPaginaDevuelta('')
      setIntento(false)
      setVersion((v) => v + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo devolver el documento.')
    } finally {
      setOcupado(false)
    }
  }

  const abrirDevolver = () => {
    setIntento(false)
    setMotivo('')
    setPaginaDevuelta(actual ? String(actual.numero) : '')
    setDialogoDevolver(true)
  }

  const indice = actual ? (actual.indice ?? actual.numero) : 0
  const hashDespues = actual ? (actual.hashCorregida ?? actual.hashLimpia ?? null) : null
  const hayImagenLimpia = Boolean(actual && (actual.estadoLimpieza === 'limpia' || actual.estadoLimpieza === 'dudosa' || actual.estadoLimpieza === 'corregida'))

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={`Revisión · ${documento.codigoBarras}`}
        descripcion={documento.titulo}
        acciones={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to={loteDeOrigen ? rutaDe({ pantallaId: 'lote-calidad', parametros: { id: loteDeOrigen } }) : rutaDe({ pantallaId: 'calidad' })}>
                <ArrowLeft aria-hidden />
                {loteDeOrigen ? 'Volver al lote' : 'Volver a la cola'}
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setVerHistorial(true)}>
              <History aria-hidden />
              Historial
            </Button>
          </div>
        }
      />

      {sinImagenes && puedeDecidir && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{AVISO_SIN_IMAGENES}</p>
        </div>
      )}

      {/* Decisión: una sola */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Estado: <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[documento.estado]} tono={TONO_DOCUMENTO[documento.estado]} />
            </p>
            {puedeDecidir ? (
              <p className="text-sm text-muted-foreground">Una sola decisión: al aprobar, el documento queda publicado y visible para la búsqueda.</p>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                {impedimento}
              </p>
            )}
          </div>
          {puedeDecidir && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={ocupado} onClick={abrirDevolver}>
                <Undo2 aria-hidden />
                Devolver a Digitalización
              </Button>
              {confirmandoAprobar ? (
                <span className="flex flex-wrap items-center gap-1.5 text-sm">
                  {sinImagenes && <span className="basis-full text-amber-900">{AVISO_SIN_IMAGENES}</span>}
                  ¿Aprobar y publicar?
                  <Button disabled={ocupado} onClick={() => void aprobar()}>
                    Sí, aprobar
                  </Button>
                  <Button variant="ghost" disabled={ocupado} onClick={() => setConfirmandoAprobar(false)}>
                    No
                  </Button>
                </span>
              ) : (
                <Button disabled={ocupado} onClick={() => setConfirmandoAprobar(true)}>
                  <CheckCircle2 aria-hidden />
                  Aprobar
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {abiertas.length > 0 && (
        <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950">
          <p className="font-medium">Observación anterior de Calidad</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {abiertas.map((o) => (
              <li key={o.id}>
                {o.paginaNumero ? `Página ${o.paginaNumero}: ` : ''}
                {o.descripcion}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* Datos registrados y conteo */}
        <div className="min-w-0 space-y-4">
          <Card className="gap-2 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Datos registrados</CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                <Dato etiqueta="Código" valor={documento.codigoBarras} numerico />
                <Dato etiqueta="Título" valor={documento.titulo} />
                <Dato etiqueta="Pedido" valor={documento.numeroPedido || '—'} numerico />
                <Dato etiqueta="Caja" valor={caja ? caja.numero : '—'} numerico />
                {documento.contenedor && <Dato etiqueta="Contenedor" valor={documento.contenedor} />}
                <Dato etiqueta="Gerencia" valor={nombreGerencia} />
                <Dato etiqueta="Solicitud" valor={solicitud.codigoGenerico} />
              </dl>
            </CardContent>
          </Card>

          <Card className="gap-2 py-4">
            <CardHeader className="px-4">
              <CardTitle className="text-base">Páginas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 px-4 text-sm">
              <p>
                Escaneadas: <strong className="tabular-nums">{marcas.conteo?.escaneadas ?? 0}</strong> · Registradas:{' '}
                <strong className="tabular-nums">{documento.cantidadPaginas}</strong>
              </p>
              {marcas.conteo ? (
                marcas.conteo.coincide ? (
                  <p className="text-emerald-800">Coinciden.</p>
                ) : (
                  <p className="flex items-start gap-1 text-amber-900">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {marcas.conteo.aviso}
                  </p>
                )
              ) : (
                <p className="text-muted-foreground">Este documento no tiene páginas escaneadas en el sistema.</p>
              )}
              {marcas.dudosas.length > 0 && (
                <p className="text-amber-900">
                  {marcas.dudosas.length === 1 ? 'Página dudosa' : 'Páginas dudosas'}: {marcas.dudosas.join(', ')}
                </p>
              )}
              {marcas.corregidas.length > 0 && (
                <p className="text-muted-foreground">
                  {marcas.corregidas.length === 1 ? 'Corregida a mano' : 'Corregidas a mano'}: {marcas.corregidas.join(', ')}
                </p>
              )}
              {activas.length > 0 && (
                <ul className="flex flex-wrap gap-1 pt-1" aria-label="Ir a una página">
                  {activas.map((p, i) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => irA(i)}
                        aria-label={`Página ${p.numero}, ${ETIQUETAS_ESTADO_LIMPIEZA[p.estadoLimpieza]}`}
                        aria-current={i === posicion ? 'page' : undefined}
                        className={
                          'size-8 rounded-md border text-xs tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ' +
                          (i === posicion ? 'border-primary bg-primary text-primary-foreground ' : 'bg-background hover:bg-muted ') +
                          (p.estadoLimpieza === 'dudosa' && i !== posicion ? 'border-amber-500 bg-amber-50 ' : '') +
                          (p.estadoLimpieza === 'corregida' && i !== posicion ? 'border-sky-500 bg-sky-50 ' : '')
                        }
                      >
                        {p.numero}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {actual && (
            <Card className="gap-2 py-4">
              <CardHeader className="px-4">
                <CardTitle className="text-base">Esta página</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 px-4 text-sm">
                <EstadoBadge etiqueta={ETIQUETAS_ESTADO_LIMPIEZA[actual.estadoLimpieza]} tono={TONO_LIMPIEZA_PAGINA[actual.estadoLimpieza]} />
                {actual.confianza != null && (
                  <p>
                    Confianza de la limpieza: <strong className="tabular-nums">{Math.round(actual.confianza * 100)} %</strong>
                  </p>
                )}
                {actual.estadoLimpieza === 'dudosa' && (
                  <>
                    <p className="font-medium text-amber-950">Por qué es dudosa</p>
                    <ul className="list-disc space-y-1 pl-4 text-amber-950">
                      {(actual.razones && actual.razones.length > 0 ? actual.razones : [actual.motivoDuda ?? 'El sistema no tuvo certeza de la limpieza.']).map((razon) => (
                        <li key={razon}>{razon}</li>
                      ))}
                    </ul>
                  </>
                )}
                {actual.estadoLimpieza === 'limpia' && <p className="text-muted-foreground">El sistema la limpió sin dudas.</p>}
                {actual.estadoLimpieza === 'corregida' && <p className="text-muted-foreground">Digitalización la corrigió a mano.</p>}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Antes y después */}
        <div className="min-w-0 space-y-3">
          {actual ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1" role="group" aria-label="Cambiar de página">
                  <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={posicion <= 0} onClick={() => irA(posicion - 1)}>
                    <ArrowLeft aria-hidden />
                  </Button>
                  <span className="min-w-28 text-center text-sm tabular-nums" aria-live="polite">
                    Página {actual.numero} de {activas.length}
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
              {!paginaTieneImagen(actual) ? (
                <CuadrosSinImagen />
              ) : (
              <ComparadorPagina
                urlAntes={servicios.limpieza.urlImagen(documento.id, indice, 'original')}
                urlDespues={hayImagenLimpia ? servicios.limpieza.urlImagen(documento.id, indice, 'actual', hashDespues) : null}
                sinDespues={actual.estadoLimpieza === 'error' ? `No se pudo limpiar esta página: ${actual.razones?.[0] ?? 'error desconocido'}` : 'Esta página todavía no se limpió.'}
                zoom={zoom}
                etiquetaPagina={`la página ${actual.numero}`}
                herramienta={null}
              />
              )}
              <p className="text-xs text-muted-foreground">Las flechas del teclado cambian de página. Los dos recuadros se desplazan juntos.</p>
            </>
          ) : (
            <CuadrosSinImagen />
          )}
        </div>
      </div>

      {/* Diálogo: devolver, con motivo obligatorio */}
      <Dialog open={dialogoDevolver} onOpenChange={(abierto) => !ocupado && setDialogoDevolver(abierto)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Devolver a Digitalización</DialogTitle>
            <DialogDescription>
              El documento pasa a «Observado por imagen» y vuelve a la cola de Digitalización con tu motivo. Queda registrado en su historial.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 text-sm">
            <div className="space-y-1.5">
              <Label htmlFor="motivo-devolucion">Motivo (obligatorio)</Label>
              <Textarea
                id="motivo-devolucion"
                value={motivo}
                rows={4}
                maxLength={MOTIVO_DEVOLUCION_MAXIMO + 50}
                className="resize-none"
                placeholder="Ej.: la página 2 está cortada en el borde derecho; hay que volver a escanearla."
                aria-invalid={intento && problema !== null}
                aria-describedby="motivo-devolucion-ayuda"
                onChange={(e) => setMotivo(e.target.value)}
              />
              <p id="motivo-devolucion-ayuda" role={intento && problema ? 'alert' : undefined} className={intento && problema ? 'text-red-800' : 'text-xs text-muted-foreground'}>
                {intento && problema ? problema : `${motivo.trim().length} de ${MOTIVO_DEVOLUCION_MAXIMO} letras`}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pagina-devolucion">Página señalada (opcional)</Label>
              <input
                id="pagina-devolucion"
                type="number"
                inputMode="numeric"
                min={1}
                max={activas.length || undefined}
                value={paginaDevuelta}
                aria-invalid={intento && paginaInvalida}
                onChange={(e) => setPaginaDevuelta(e.target.value)}
                className="h-9 w-28 rounded-md border bg-background px-3 text-sm tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              />
              {intento && paginaInvalida && (
                <p role="alert" className="text-red-800">
                  {activas.length > 0 ? `La página debe estar entre 1 y ${activas.length}.` : 'La página indicada no es válida.'}
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={ocupado} onClick={() => setDialogoDevolver(false)}>
              Cancelar
            </Button>
            <Button disabled={ocupado} onClick={() => void devolver()}>
              Devolver a Digitalización
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PanelHistorialDocumento documento={verHistorial ? documento : null} alCerrar={() => setVerHistorial(false)} />
    </div>
  )
}

function Dato({ etiqueta, valor, numerico = false }: { etiqueta: string; valor: string; numerico?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className={numerico ? 'font-medium tabular-nums' : 'font-medium'}>{valor}</dd>
    </>
  )
}

/** Antes y después sin imagen: un cuadro neutro en lugar del icono de imagen rota. */
function CuadrosSinImagen() {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {['Antes', 'Después'].map((titulo) => (
        <section key={titulo} className="min-w-0 space-y-1.5">
          <h2 className="text-sm font-medium">{titulo}</h2>
          <div className="flex h-[34rem] items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
            Este documento de ejemplo no tiene imagen escaneada
          </div>
        </section>
      ))}
    </div>
  )
}
