import { sinRepetidos } from '@/modelo/historial'
import { ScrollText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import type { Documento, EventoHistorial } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

/** Lo que cambia de sitio se lee como «de dónde → a dónde». */
const CON_RECORRIDO = ['Movido de caja', 'Sacado de su caja', 'Despachó a Archivo Final']

/**
 * La trazabilidad completa de un documento, sin cortes: lo que pasó con su solicitud desde que se registró y todo lo que se hizo
 * con él, también después de salir de Digitalización y aunque la solicitud se haya repartido en varias cajas.
 */
export function PanelLogDocumento({ documento, solicitud, alCerrar }: { documento: Documento | null; solicitud: string; alCerrar: () => void }) {
  const { usuarios } = useDatosComunes()
  const historial = useConsulta(async () => {
    if (!documento) return [] as EventoHistorial[]
    const [deSolicitud, delDocumento] = await Promise.all([
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: documento.solicitudId } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: documento.id } }),
    ])
    return sinRepetidos([...deSolicitud, ...delDocumento].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id)))
  }, `log-documento:${documento?.id ?? 'cerrado'}`)
  const eventos = historial.datos ?? []

  return (
    <Sheet open={documento !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        {documento && (
          <>
            <div className="border-b px-5 pt-4 pb-3 pr-12">
              <p className="font-mono text-xs font-medium text-primary">
                {documento.codigoDocumento ?? documento.codigoBarras} · Solicitud {solicitud}
              </p>
              <SheetTitle className="mt-1 text-lg leading-6">{documento.titulo}</SheetTitle>
              <SheetDescription className="mt-1 text-xs">Código de barras {documento.codigoBarras}</SheetDescription>
            </div>
            <section className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              <h3 className="mb-3 text-sm font-semibold">Trazabilidad completa ({eventos.length})</h3>
              {historial.cargando && !historial.datos ? (
                <p className="text-sm text-muted-foreground">Cargando…</p>
              ) : eventos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Este documento todavía no tiene movimientos anotados.</p>
              ) : (
                <ol>
                  {eventos.map((evento, indice) => (
                    <li key={evento.id} className="relative pb-3 pl-5 last:pb-0">
                      {indice < eventos.length - 1 && <span className="absolute top-2 bottom-0 left-[3px] w-px bg-border" aria-hidden />}
                      <span className={`absolute top-1 left-0 size-2 rounded-full ${indice === eventos.length - 1 ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
                      <p className="font-mono text-xs text-muted-foreground">{formatearFechaHora(evento.fecha)}</p>
                      <p className="mt-0.5 text-sm leading-5 font-semibold">{evento.accion}</p>
                      <p className="text-xs text-muted-foreground">Por: {usuarios.find((u) => u.id === evento.usuarioId)?.nombre ?? evento.usuarioId}</p>
                      {CON_RECORRIDO.includes(evento.accion) && (
                        <p className="mt-0.5 text-xs">
                          {evento.valorAnterior ?? 'Sin caja'} → {evento.valorNuevo ?? 'Sin caja'}
                        </p>
                      )}
                      {evento.detalle && <p className="mt-0.5 text-xs leading-5 whitespace-pre-line text-muted-foreground">{evento.detalle}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <div className="border-t p-2">
              <Button className="h-9 w-full text-sm" onClick={alCerrar}>
                <ScrollText className="size-3.5" aria-hidden />
                Cerrar Log
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
