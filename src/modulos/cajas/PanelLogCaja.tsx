import { sinRepetidos } from '@/modelo/historial'
import { ScrollText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { ETIQUETAS_PROCESO_DE_CAJA, type Caja } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'

/** El registro completo de una caja: cuándo se creó, qué se le cambió y todo lo que entró y salió, con quién y cuándo. */
export function PanelLogCaja({ caja, alCerrar }: { caja: Caja | null; alCerrar: () => void }) {
  const { gerencias, usuarios } = useDatosComunes()
  const historial = useConsulta(
    () => (caja ? listarTodo(servicios.historial, { filtros: { entidad: 'caja', entidadId: caja.id } }) : Promise.resolve([])),
    `log-caja:${caja?.id ?? 'cerrado'}`,
  )
  const eventos = sinRepetidos([...(historial.datos ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id)))

  return (
    <Sheet open={caja !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        {caja && (
          <>
            <div className="border-b px-5 pt-4 pb-3 pr-12">
              <SheetTitle className="text-lg">
                Log de la caja <span className="font-mono text-primary">{caja.numero}</span>
              </SheetTitle>
              <SheetDescription className="mt-1 text-sm">
                {rutaGerencia(caja.gerenciaId, gerencias)} · {ETIQUETAS_PROCESO_DE_CAJA[caja.proceso]}
                {caja.ubicacion ? ` · ${caja.ubicacion}` : ''}
              </SheetDescription>
              {(caja.descripcion || caja.codigoAnterior) && (
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                  {caja.descripcion && (
                    <>
                      <dt className="text-muted-foreground">Descripción</dt>
                      <dd>{caja.descripcion}</dd>
                    </>
                  )}
                  {caja.codigoAnterior && (
                    <>
                      <dt className="text-muted-foreground">Código anterior</dt>
                      <dd className="font-mono">{caja.codigoAnterior}</dd>
                    </>
                  )}
                </dl>
              )}
            </div>
            <section className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              <h3 className="mb-3 text-sm font-semibold">Movimientos ({eventos.length})</h3>
              {historial.cargando && !historial.datos ? (
                <p className="text-sm text-muted-foreground">Cargando…</p>
              ) : eventos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Esta caja todavía no tiene movimientos anotados.</p>
              ) : (
                <ol>
                  {eventos.map((evento, indice) => (
                    <li key={evento.id} className="relative pb-3 pl-5 last:pb-0">
                      {indice < eventos.length - 1 && <span className="absolute top-2 bottom-0 left-[3px] w-px bg-border" aria-hidden />}
                      <span className={`absolute top-1 left-0 size-2 rounded-full ${indice === eventos.length - 1 ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
                      <p className="font-mono text-xs text-muted-foreground">{formatearFechaHora(evento.fecha)}</p>
                      <p className="mt-0.5 text-sm leading-5 font-semibold">{evento.accion}</p>
                      <p className="text-xs text-muted-foreground">Por: {usuarios.find((u) => u.id === evento.usuarioId)?.nombre ?? evento.usuarioId}</p>
                      {(evento.valorAnterior || evento.valorNuevo) && (
                        <p className="mt-0.5 text-xs">
                          {evento.valorAnterior ? `${evento.valorAnterior} → ` : ''}
                          {evento.valorNuevo ?? '—'}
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
