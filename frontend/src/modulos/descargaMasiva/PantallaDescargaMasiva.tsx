import { ArrowLeft, History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { anotarDescarga, leerHistorial, type DescargaHecha } from './almacenDeDescargas'
import { type ContextoDeDescarga } from './descargaMasiva'
import { DescargaDesdeExcel } from './DescargaDesdeExcel'

type Pestana = 'nueva' | 'historial'

/** «Descarga Masiva»: se carga el Excel de auditoría, se validan los documentos, se arman carpetas y nombres, y se baja un .ZIP o se guarda en SharePoint. */
export function PantallaDescargaMasiva() {
  const { gerencias, tiposDocumentales, campos } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [documentos, carpetas, solicitudes, cajas] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.carpetas), listarTodo(servicios.solicitudes), listarTodo(servicios.cajas)])
    return { documentos, carpetas, solicitudes, cajas }
  }, 'descarga-masiva')
  const [pestana, setPestana] = useState<Pestana>('nueva')
  const [historial, setHistorial] = useState<DescargaHecha[]>(() => leerHistorial())

  const ctx: ContextoDeDescarga = useMemo(
    () => ({ gerencias, tipos: tiposDocumentales, carpetas: consulta.datos?.carpetas ?? [], solicitudes: consulta.datos?.solicitudes ?? [], cajas: consulta.datos?.cajas ?? [], campos: campos.map((c) => ({ id: c.id, nombre: c.nombre })) }),
    [gerencias, tiposDocumentales, campos, consulta.datos],
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Descarga Masiva
        </h1>
        <Button
          type="button"
          variant={pestana === 'historial' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setPestana((p) => (p === 'historial' ? 'nueva' : 'historial'))}
        >
          {pestana === 'historial' ? (
            <>
              <ArrowLeft aria-hidden /> Volver a Descarga Masiva
            </>
          ) : (
            <>
              <History className="text-primary" aria-hidden /> Historial ({historial.length})
            </>
          )}
        </Button>
      </div>

      {pestana === 'historial' && (
        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Historial">
          <div className="border-b px-6 py-4">
            <h2 className="text-sm font-bold">Historial de Paquetes Generados</h2>
            <p className="text-xs text-muted-foreground">Registro de descargas masivas emitidas para trazabilidad de auditorías.</p>
          </div>
          {historial.length === 0 ? (
            <div className="space-y-2 p-12 text-center">
              <History className="mx-auto size-8 text-muted-foreground" aria-hidden />
              <p className="text-sm font-semibold">Aún no se han generado paquetes de descarga masiva</p>
              <p className="text-xs text-muted-foreground">Cada exportación que ejecutes quedará registrada aquí con fecha, motivo, PDFs incluidos y faltantes.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b bg-muted/40 text-[11px] font-semibold text-muted-foreground">
                    <th className="px-6 py-3">Destino / Entrega</th>
                    <th className="px-4 py-3">Motivo / Auditoría</th>
                    <th className="px-4 py-3">Estructura y Renombrado</th>
                    <th className="px-4 py-3 text-center">Resultado</th>
                    <th className="px-4 py-3">Generado por</th>
                    <th className="px-6 py-3">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {historial.map((h) => {
                    const enSharepoint = h.modo === 'sharepoint'
                    return (
                      <tr key={h.id} className="hover:bg-muted/30">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${enSharepoint ? 'bg-sky-100 text-sky-800' : 'bg-primary/10 text-primary'}`}>{enSharepoint ? 'SharePoint' : '.ZIP'}</span>
                            <span className="font-mono font-semibold">{enSharepoint ? h.paquete : `${h.paquete}.zip`}</span>
                          </div>
                          {enSharepoint && h.destino && <div className="mt-0.5 max-w-[260px] truncate font-mono text-[10px] text-muted-foreground">{h.destino}</div>}
                        </td>
                        <td className="px-4 py-3 font-medium">{h.motivo || (enSharepoint ? 'Entrega multi-tipo en SharePoint' : 'Descarga masiva multi-tipo')}</td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px]">{h.estructura ?? '—'}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">{h.nombres ?? ''}</div>
                        </td>
                        <td className="px-4 py-3 text-center font-mono">
                          <div className="font-semibold">{h.incluidos} PDF(s)</div>
                          <div className="text-[10px] text-muted-foreground">
                            {h.filas !== undefined ? `${h.filas} filas · ` : ''}
                            {h.carpetas || 1} carpeta(s)
                            {h.faltantes ? ` · ${h.faltantes} faltante(s)` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">{h.quien}</td>
                        <td className="px-6 py-3 font-mono whitespace-nowrap text-muted-foreground">{formatearFechaHora(h.fecha)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Se mantiene montado (solo oculto) para que, al ver el Historial, no se pierda el Excel cargado. */}
      <div hidden={pestana !== 'nueva'}>
        <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
          {({ documentos }) => (
            <DescargaDesdeExcel
              documentos={documentos}
              ctx={ctx}
              alDescargar={(d) => {
                anotarDescarga(d)
                setHistorial(leerHistorial())
              }}
            />
          )}
        </EstadoBloque>
      </div>
    </div>
  )
}
