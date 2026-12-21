import { ArrowLeft, Cloud, FileArchive, FolderTree, History, Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatearFechaHora } from '@/lib/fechas'
import type { DescargaHecha } from './almacenDeDescargas'

/** Una cifra del resumen de arriba. */
function Cifra({ titulo, valor, Icono, tono }: { titulo: string; valor: number; Icono: typeof History; tono: 'verde' | 'azul' | 'neutro' }) {
  const colores = { verde: 'bg-primary/10 text-primary', azul: 'bg-sky-100 text-sky-700', neutro: 'bg-muted text-muted-foreground' }[tono]
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${colores}`}>
        <Icono className="size-4" aria-hidden />
      </span>
      <div>
        <p className="font-mono text-xl leading-none font-bold">{valor}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">{titulo}</p>
      </div>
    </div>
  )
}

/** El historial de paquetes: un resumen arriba y cada entrega en su propia tarjeta; se vuelve a la descarga con el enlace de arriba. */
export function HistorialDeDescargas({ historial, alVolver }: { historial: readonly DescargaHecha[]; alVolver: () => void }) {
  const enSharepoint = historial.filter((h) => h.modo === 'sharepoint').length
  const pdfs = historial.reduce((suma, h) => suma + h.incluidos, 0)

  return (
    <section className="space-y-4" aria-label="Historial">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button type="button" onClick={alVolver} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Volver a Descarga Masiva
          </button>
          <h2 className="mt-1 text-lg font-semibold">Historial de paquetes generados</h2>
          <p className="text-xs text-muted-foreground">Cada entrega queda registrada para dar trazabilidad a las auditorías.</p>
        </div>
        <Button type="button" onClick={alVolver}>
          <Plus aria-hidden /> Nueva descarga
        </Button>
      </div>

      {historial.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <History className="size-6" aria-hidden />
          </span>
          <p className="text-base font-semibold">Todavía no hay paquetes generados</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">Cuando descargues un .ZIP o publiques en SharePoint, aparecerá aquí con su fecha, estructura, PDFs incluidos y faltantes.</p>
          <Button type="button" variant="outline" onClick={alVolver}>
            Empezar una descarga
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Cifra titulo="Entregas generadas" valor={historial.length} Icono={Layers} tono="neutro" />
            <Cifra titulo="Descargas .ZIP" valor={historial.length - enSharepoint} Icono={FileArchive} tono="verde" />
            <Cifra titulo="Publicadas en SharePoint" valor={enSharepoint} Icono={Cloud} tono="azul" />
            <Cifra titulo="PDFs entregados" valor={pdfs} Icono={FolderTree} tono="neutro" />
          </div>

          <ol className="space-y-3">
            {historial.map((h) => {
              const sharepoint = h.modo === 'sharepoint'
              return (
                <li key={h.id} className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-4">
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${sharepoint ? 'bg-sky-100 text-sky-700' : 'bg-primary/10 text-primary'}`}>
                    {sharepoint ? <Cloud className="size-5" aria-hidden /> : <FileArchive className="size-5" aria-hidden />}
                  </span>
                  <div className="min-w-0 flex-1 basis-64 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold break-all">{sharepoint ? h.paquete : `${h.paquete}.zip`}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${sharepoint ? 'bg-sky-100 text-sky-800' : 'bg-primary/10 text-primary'}`}>{sharepoint ? 'SharePoint' : '.ZIP'}</span>
                    </div>
                    <p className="text-sm">{h.motivo || (sharepoint ? 'Entrega multi-tipo en SharePoint' : 'Descarga masiva multi-tipo')}</p>
                    {sharepoint && h.destino && <p className="truncate font-mono text-[11px] text-muted-foreground">{h.destino}</p>}
                    <p className="text-xs text-muted-foreground">
                      Generado por <span className="font-medium text-foreground">{h.quien}</span> · {formatearFechaHora(h.fecha)}
                    </p>
                  </div>
                  <div className="basis-56 space-y-0.5 text-xs">
                    <p className="font-medium text-muted-foreground">Estructura y nombres</p>
                    <p className="font-mono text-[11px]">{h.estructura ?? '—'}</p>
                    {h.nombres && <p className="font-mono text-[11px] text-muted-foreground">{h.nombres}</p>}
                  </div>
                  <dl className="grid shrink-0 grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-muted/50 px-3 py-1.5">
                      <dd className="font-mono text-base font-bold">{h.incluidos}</dd>
                      <dt className="text-[10px] text-muted-foreground">PDFs</dt>
                    </div>
                    <div className="rounded-lg bg-muted/50 px-3 py-1.5">
                      <dd className="font-mono text-base font-bold">{h.carpetas || 1}</dd>
                      <dt className="text-[10px] text-muted-foreground">Carpetas</dt>
                    </div>
                    <div className={`rounded-lg px-3 py-1.5 ${h.faltantes ? 'bg-red-50' : 'bg-muted/50'}`}>
                      <dd className={`font-mono text-base font-bold ${h.faltantes ? 'text-red-600' : ''}`}>{h.faltantes ?? 0}</dd>
                      <dt className="text-[10px] text-muted-foreground">Faltantes</dt>
                    </div>
                  </dl>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
