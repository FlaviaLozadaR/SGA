import { CheckCircle2, FileText, HardDrive } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { cajasDelDocumento } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { formatearDuracion, type FilaDeArchivoFinal } from './archivoFinal'

/** El detalle de un documento concluido: sus datos de cierre, las cajas y la línea de tiempo de todo el proceso. */
export function PanelDetalleArchivoFinal({ fila, alCerrar }: { fila: FilaDeArchivoFinal | null; alCerrar: () => void }) {
  const { gerencias, usuarios } = useDatosComunes()
  const consulta = useConsulta(async () => {
    if (!fila) return []
    const [deLaSolicitud, delDocumento] = await Promise.all([
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: fila.documento.id } }),
    ])
    return [...deLaSolicitud, ...delDocumento].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
  }, `archivo-final-detalle:${fila?.documento.id ?? 'cerrado'}`)
  const nombreDe = (id: string | null | undefined) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : '—')

  const documento = fila?.documento
  const solicitud = fila?.solicitud
  const despacho = documento?.despachoExterno
  const fisico = solicitud?.formato !== 'digital'
  const intermedio = documento ? cajasDelDocumento(documento).archivo_intermedio : undefined

  return (
    <Sheet open={fila !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[500px]">
        {fila && documento && solicitud && despacho && (
          <>
            <div className="border-b px-6 pt-5 pb-4 pr-12">
              <p className="font-mono text-xs font-semibold text-primary">
                {solicitud.codigoGenerico} <span className="px-1 text-muted-foreground">·</span> <span className="text-foreground">{documento.codigoDocumento ?? documento.codigoBarras}</span>
              </p>
              <SheetTitle className="mt-1 text-lg leading-6">{documento.titulo}</SheetTitle>
              <SheetDescription asChild>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <CheckCircle2 className="size-4" aria-hidden />
                    Archivo Final
                  </span>
                  <span className={`inline-flex items-center gap-1.5 ${COLOR_ORIGEN[solicitud.formato]}`}>
                    {fisico ? <FileText className="size-4" aria-hidden /> : <HardDrive className="size-4" aria-hidden />}
                    {ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}
                  </span>
                </div>
              </SheetDescription>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <div className="divide-y rounded-xl border bg-muted/20 px-4 text-sm">
                <dl className="space-y-2.5 py-3">
                  <Dato etiqueta="Duración total del proceso">
                    <span className="font-mono text-sky-700">{formatearDuracion(fila.duracionMs) ?? '—'}</span>
                  </Dato>
                  <Dato etiqueta="Fecha de ingreso">{formatearFecha(fila.ingreso)}</Dato>
                  <Dato etiqueta="Fecha de cierre">{formatearFechaHora(fila.cierre)}</Dato>
                </dl>
                <dl className="space-y-2.5 py-3">
                  <Dato etiqueta="Gerencia propietaria">{rutaGerencia(documento.gerenciaId, gerencias)}</Dato>
                  <Dato etiqueta="Solicitante">{solicitud.solicitante}</Dato>
                  <Dato etiqueta="Responsable de Producción">{nombreDe(solicitud.responsableDeProduccionId ?? documento.gestorId)}</Dato>
                  {(solicitud.atendidaEnCalidadPorIds?.length ?? 0) > 0 && <Dato etiqueta="Atendió en Control de Calidad">{solicitud.atendidaEnCalidadPorIds!.map(nombreDe).join(', ')}</Dato>}
                  <Dato etiqueta="Responsable de cierre">{nombreDe(despacho.responsableId ?? despacho.porId)}</Dato>
                  <Dato etiqueta="Folio">{documento.folio?.trim() || '—'}</Dato>
                </dl>
                {fisico && (
                  <dl className="space-y-2.5 py-3 font-mono">
                    <Dato etiqueta="Caja Archivo Intermedio">{intermedio?.caja.trim() || '—'}</Dato>
                    <Dato etiqueta="Caja Archivo Final">
                      <span className="text-primary">{despacho.cajaExterna || '—'}</span>
                    </Dato>
                    <Dato etiqueta="Contenedor">
                      <span className="text-sky-700">{despacho.contenedor || '—'}</span>
                    </Dato>
                    <Dato etiqueta="Remesa">{despacho.remesa}</Dato>
                  </dl>
                )}
              </div>

              <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="mt-5 h-32 w-full rounded-lg" role="status" aria-label="Cargando la línea de tiempo" />}>
                {(eventos) => (
                  <>
                    <h3 className="mt-5 mb-3 text-sm font-semibold">Línea de tiempo del proceso ({eventos.length})</h3>
                    <ol>
                      {eventos.map((evento, i) => (
                        <li key={evento.id} className="relative pb-4 pl-6 last:pb-0">
                          {i < eventos.length - 1 && <span className="absolute top-3 bottom-0 left-[4px] w-px bg-border" aria-hidden />}
                          <span className={`absolute top-1 left-0 size-2.5 rounded-full ring-2 ring-background ${i === eventos.length - 1 ? 'bg-primary' : 'bg-muted-foreground/40'}`} aria-hidden />
                          <p className="font-mono text-xs text-muted-foreground">{formatearFechaHora(evento.fecha)}</p>
                          <p className="text-sm font-semibold leading-5">{evento.accion}</p>
                          <p className="text-xs text-muted-foreground">
                            Por: <span className="text-foreground">{nombreDe(evento.usuarioId)}</span>
                            {evento.detalle ? ` — ${evento.detalle}` : ''}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </EstadoBloque>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t p-4">
              <Button asChild>
                <Link to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: solicitud.id, documento: documento.id, desde: 'archivo' } })}>
                  <FileText aria-hidden />
                  Ver documento y PDF
                </Link>
              </Button>
              <Button type="button" variant="outline" onClick={alCerrar}>
                Cerrar
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="font-sans text-muted-foreground">{etiqueta}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}
