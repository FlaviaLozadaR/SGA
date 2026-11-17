import { AlertTriangle, CheckCircle2, ClipboardCheck, Eye, ListChecks } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Timeline } from '@/components/comunes/Timeline'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_DOCUMENTO, ETIQUETAS_ESTADO_LOTE } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import { AVISO_SIN_IMAGENES, motivoNoPuedeAprobarLote, paginasActivas, paginaTieneImagen, type Id } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { Avisos } from './Avisos'
import { construirFilasCalidad, type FilaCalidad } from './filas'

export function PantallaLoteCalidad() {
  const { id } = useParams<{ id: string }>()
  if (!id) return null
  return <VistaLote loteId={id} />
}

const rutaRevision = (documentoId: Id, loteId: Id) =>
  rutaDe({ pantallaId: 'revision-calidad', parametros: { id: documentoId }, filtros: { lote: loteId } })

function VistaLote({ loteId }: { loteId: Id }) {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const [version, setVersion] = useState(0)
  const [dialogo, setDialogo] = useState(false)
  const [entendido, setEntendido] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const consulta = useConsulta(async () => {
    const lote = await servicios.lotes.obtener(loteId)
    const [documentos, paginas, solicitudes, cajas, observaciones, historial] = await Promise.all([
      listarTodo(servicios.documentos, { filtros: { loteId } }),
      listarTodo(servicios.paginas),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
      listarTodo(servicios.observaciones, { filtros: { estado: 'abierta' } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'lote', entidadId: loteId } }),
    ])
    return { lote, documentos, paginas, solicitudes, cajas, observaciones, historial }
  }, `lote-calidad:${loteId}:${version}`)

  const datos = consulta.datos
  const filas = useMemo(
    () => (datos ? construirFilasCalidad({ ...datos, incluirDevueltos: true, incluirPublicados: true }) : []),
    [datos],
  )
  const nombreUsuario = useMemo(() => {
    const nombres = new Map(usuarios.map((u) => [u.id, u.nombre]))
    return (usuarioId: string) => nombres.get(usuarioId) ?? usuarioId
  }, [usuarios])

  const columnas = useMemo<ColumnaTabla<FilaCalidad>[]>(
    () => [
      {
        id: 'codigo',
        accessorFn: (f) => f.documento.codigoBarras,
        header: 'Código de barras',
        sortFn: 'alphanumeric',
        cell: ({ row }) => (
          <Link
            to={rutaRevision(row.original.id, loteId)}
            className="font-medium tabular-nums text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Revisar el documento ${row.original.documento.codigoBarras}`}
          >
            {row.original.documento.codigoBarras}
          </Link>
        ),
      },
      {
        id: 'documento',
        accessorFn: (f) => f.documento.titulo,
        header: 'Documento',
        sortFn: 'text',
        cell: ({ row }) => (
          <div className="min-w-48 space-y-1">
            <p className="line-clamp-2">{row.original.documento.titulo}</p>
            {row.original.documento.numeroPedido && <p className="text-xs text-muted-foreground">Pedido {row.original.documento.numeroPedido}</p>}
          </div>
        ),
      },
      {
        id: 'estado',
        accessorFn: (f) => ETIQUETAS_ESTADO_DOCUMENTO[f.estado],
        header: 'Estado',
        sortFn: 'text',
        cell: ({ row }) => <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[row.original.estado]} tono={TONO_DOCUMENTO[row.original.estado]} />,
      },
      {
        id: 'avisos',
        accessorFn: (f) => f.prioridad,
        header: 'Qué revisar',
        cell: ({ row }) =>
          row.original.motivoDevolucion ? (
            <p className="line-clamp-3 min-w-40 text-xs text-muted-foreground">{row.original.motivoDevolucion}</p>
          ) : (
            <Avisos marcas={row.original.marcas} />
          ),
      },
      {
        id: 'paginas',
        accessorFn: (f) => f.documento.cantidadPaginas,
        header: 'Páginas',
        cell: ({ row }) => {
          const { conteo } = row.original.marcas
          return (
            <p className="text-xs tabular-nums text-muted-foreground">
              {conteo ? `${conteo.escaneadas} escaneadas · ` : ''}
              {row.original.documento.cantidadPaginas} registradas
            </p>
          )
        },
      },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <Button asChild size="sm" variant="outline">
            <Link to={rutaRevision(row.original.id, loteId)}>
              {row.original.estado === 'en_calidad' ? <ClipboardCheck aria-hidden /> : <Eye aria-hidden />}
              {row.original.estado === 'en_calidad' ? 'Revisar' : 'Ver'}
              <span className="sr-only"> el documento {row.original.documento.codigoBarras}</span>
            </Link>
          </Button>
        ),
      },
    ],
    [loteId],
  )

  if (consulta.error) {
    return (
      <MensajeError error={consulta.error}>
        <Button asChild variant="outline" size="sm">
          <Link to={rutaDe({ pantallaId: 'calidad' })}>Volver a la cola</Link>
        </Button>
      </MensajeError>
    )
  }
  if (!datos) {
    return (
      <div role="status" aria-label="Cargando" className="space-y-3">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const { lote, documentos, paginas, cajas, solicitudes, historial } = datos
  const caja = cajas.find((c) => c.id === lote.cajaId)
  const codigosDeSolicitud = [...new Set(documentos.map((d) => d.solicitudId))]
    .map((solicitudId) => solicitudes.find((s) => s.id === solicitudId)?.codigoGenerico)
    .filter(Boolean)
  const porAprobar = filas.filter((f) => f.estado === 'en_calidad')
  const conAvisos = porAprobar.filter((f) => f.marcas.conAvisos)
  const devueltos = filas.filter((f) => f.estado.startsWith('observado'))
  const sinImagenes = porAprobar.filter((f) => !paginasActivas(paginas.filter((p) => p.documentoId === f.id)).some(paginaTieneImagen))
  const paginasPorAprobar = porAprobar.reduce((total, f) => total + f.documento.cantidadPaginas, 0)
  const impedimento = motivoNoPuedeAprobarLote(lote, documentos, actor)
  const puedeAprobar = impedimento === null
  const primeroARevisar = conAvisos[0] ?? porAprobar[0]

  async function aprobarLote() {
    setOcupado(true)
    try {
      const r = await servicios.calidad.aprobarLote(loteId, actor)
      const extra = r.solicitudes.length > 0 ? ' La solicitud quedó completada.' : r.cajas.length > 0 ? ' La caja quedó aprobada.' : ''
      toast.success(`${r.lote.codigo}: aprobado. Se publicaron ${r.documentos.length} ${r.documentos.length === 1 ? 'documento' : 'documentos'}.${extra}`)
      setDialogo(false)
      setEntendido(false)
      setVersion((v) => v + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo aprobar el lote.')
    } finally {
      setOcupado(false)
    }
  }

  const abrirDialogo = () => {
    setEntendido(false)
    setDialogo(true)
  }

  return (
    <div className="space-y-6">
      <BotonVolver a={rutaDe({ pantallaId: 'calidad' })}>Volver a la cola</BotonVolver>
      <EncabezadoPagina
        titulo={`Lote ${lote.codigo}`}
        descripcion={`${caja ? `Caja ${caja.numero}` : 'Sin caja'}${codigosDeSolicitud.length > 0 ? ` · ${codigosDeSolicitud.join(', ')}` : ''}`}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <EstadoBadge etiqueta={ETIQUETAS_ESTADO_LOTE[lote.estado]} tono={lote.estado === 'aprobado' ? 'exito' : 'atencion'} />
        <span className="tabular-nums">
          <strong>{lote.estado === 'aprobado' ? lote.cantidadDocumentos : porAprobar.length}</strong> {lote.estado === 'aprobado' ? 'documentos' : 'por aprobar'}
        </span>
        <span className="tabular-nums text-muted-foreground">{lote.estado === 'aprobado' ? lote.paginas : paginasPorAprobar} páginas</span>
        {conAvisos.length > 0 && <span className="font-medium text-amber-700">{conAvisos.length} con avisos de limpieza</span>}
        {devueltos.length > 0 && <span className="text-muted-foreground">{devueltos.length} devueltos, fuera del lote</span>}
      </div>

      {lote.estado === 'aprobado' ? (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Lote aprobado{lote.fechaAprobado ? ` el ${formatearFecha(lote.fechaAprobado)}` : ''}. Todos sus documentos están publicados y visibles para la búsqueda.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
            <Button size="lg" disabled={!puedeAprobar || ocupado} onClick={abrirDialogo}>
              <CheckCircle2 aria-hidden />
              Aprobar y publicar todo
            </Button>
            {primeroARevisar ? (
              <Button asChild size="lg" variant="outline" disabled={!puedeAprobar}>
                <Link to={rutaRevision(primeroARevisar.id, loteId)}>
                  <ListChecks aria-hidden />
                  {conAvisos.length > 0 ? 'Revisar los que traen avisos' : 'Revisar uno por uno'}
                </Link>
              </Button>
            ) : (
              <Button size="lg" variant="outline" disabled>
                <ListChecks aria-hidden />
                Sin documentos por revisar
              </Button>
            )}
            <p className="min-w-60 flex-1 text-sm text-muted-foreground">Para devolver un documento, ábrelo con «Revisar» en la lista de abajo.</p>
          </div>
          {!puedeAprobar && (
            <p className="text-sm text-muted-foreground" role="status">
              {impedimento}
            </p>
          )}
        </div>
      )}

      <Card>
        <CardContent className="space-y-3">
          <TablaDatos
            titulo={`Documentos del lote ${lote.codigo}`}
            datos={filas}
            columnas={columnas}
            idFila={(f) => f.id}
            tamanoPagina={10}
            busqueda={{
              etiqueta: 'Buscar documentos',
              placeholder: 'Código, título o pedido…',
              textoDe: (f) => [f.documento.codigoBarras, f.documento.titulo, f.documento.numeroPedido].filter(Boolean).join(' '),
            }}
            unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
            mensajeVacio="Este lote no tiene documentos."
          />
        </CardContent>
      </Card>

      <details className="rounded-xl border bg-card">
        <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">Historial del lote ({historial.length})</summary>
        <div className="px-5 pb-5">
          {historial.length === 0 ? (
            <p className="text-sm text-muted-foreground">Este lote todavía no tiene eventos.</p>
          ) : (
            <Timeline
              entradas={[...historial]
                .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))
                .map((e) => ({
                  id: e.id,
                  titulo: e.accion,
                  autor: nombreUsuario(e.usuarioId),
                  fecha: e.fecha,
                  cambio: e.valorAnterior && e.valorNuevo ? `${e.valorAnterior} → ${e.valorNuevo}` : (e.valorAnterior ?? e.valorNuevo),
                  detalle: e.detalle ?? null,
                }))}
            />
          )}
        </div>
      </details>

      {/* Confirmación de la aprobación del lote */}
      <Dialog open={dialogo} onOpenChange={(abierto) => !ocupado && setDialogo(abierto)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprobar el lote {lote.codigo}</DialogTitle>
            <DialogDescription>
              Se publicarán {porAprobar.length} {porAprobar.length === 1 ? 'documento' : 'documentos'} ({paginasPorAprobar} páginas) y quedarán visibles para la búsqueda.
              {devueltos.length > 0 && ` ${devueltos.length === 1 ? 'Un documento devuelto queda' : `${devueltos.length} documentos devueltos quedan`} fuera del lote.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            {conAvisos.length > 0 && (
              <div role="alert" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-amber-950">
                <p className="flex items-start gap-2 font-medium">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {conAvisos.length === 1 ? '1 documento trae avisos de limpieza' : `${conAvisos.length} documentos traen avisos de limpieza`}
                </p>
                <ul className="max-h-40 space-y-1 overflow-y-auto pl-6">
                  {conAvisos.map((f) => (
                    <li key={f.id} className="list-disc">
                      <span className="font-medium tabular-nums">{f.documento.codigoBarras}</span>
                      {f.marcas.dudosas.length > 0 && ` · dudosas: ${f.marcas.dudosas.join(', ')}`}
                      {f.marcas.corregidas.length > 0 && ` · corregidas a mano: ${f.marcas.corregidas.join(', ')}`}
                    </li>
                  ))}
                </ul>
                <div className="flex items-start gap-2">
                  <Checkbox id="lote-entendido" checked={entendido} onCheckedChange={(marcado) => setEntendido(marcado === true)} className="mt-0.5" />
                  <Label htmlFor="lote-entendido" className="font-normal">
                    Vi los avisos y quiero aprobar el lote completo.
                  </Label>
                </div>
              </div>
            )}
            {sinImagenes.length > 0 && (
              <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {sinImagenes.length === 1 ? '1 documento' : `${sinImagenes.length} documentos`} sin imágenes. {AVISO_SIN_IMAGENES}
                </span>
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={ocupado} onClick={() => setDialogo(false)}>
              Cancelar
            </Button>
            <Button disabled={ocupado || (conAvisos.length > 0 && !entendido)} onClick={() => void aprobarLote()}>
              Aprobar y publicar {porAprobar.length} {porAprobar.length === 1 ? 'documento' : 'documentos'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
