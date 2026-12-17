import { Files } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { codigoParaElPdf } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { contarPaginasDelPdf, destinoDelPdf, motivoDeRechazo } from './cargaDePdf'
import { leerTextoDelPdf } from './leerTextoDelPdf'
import { guardarPdfEnEsteComputador } from './pdfEnEsteComputador'

interface Resultado {
  nombre: string
  /** `null`: se cargó. */
  motivo: string | null
  solicitud?: { id: string; codigo: string; documentoId: string }
}

/** Seguimiento → Digitalización: varios PDF de golpe, de cualquier solicitud; cada uno va al documento de su nombre. */
export function CargaMasivaDePdf({ alTerminar, children }: { alTerminar: () => void; /** Otros botones que van en la misma línea. */ children?: ReactNode }) {
  const actor = useActor()
  const entrada = useRef<HTMLInputElement>(null)
  const [cargando, setCargando] = useState(false)
  const [resultados, setResultados] = useState<Resultado[]>([])

  async function cargar(archivos: File[]) {
    if (entrada.current) entrada.current.value = ''
    if (archivos.length === 0) return
    setCargando(true)
    const hechos: Resultado[] = []
    try {
      const solicitudes = await listarTodo(servicios.solicitudes)
      for (const archivo of archivos) {
        // Se vuelve a leer en cada uno: dos archivos con el mismo nombre no se pisan.
        const destino = destinoDelPdf(archivo.name, await listarTodo(servicios.documentos))
        let motivo = motivoDeRechazo(archivo) ?? ('motivo' in destino ? destino.motivo : null)
        let solicitud: Resultado['solicitud']
        if (!motivo && 'documento' in destino) {
          const d = destino.documento
          try {
            const cargado = await servicios.documentos.cargarPdf(d.id, { nombre: archivo.name, tamano: archivo.size, paginas: await contarPaginasDelPdf(archivo) }, actor)
            // El texto se lee aparte: la carga no espera al OCR. Si falla, se puede pedir desde la pestaña Imagen.
            void leerTextoDelPdf(cargado, archivo, actor).catch(() => {})
            await guardarPdfEnEsteComputador(d.id, archivo).catch(() => {})
            solicitud = { id: d.solicitudId, documentoId: d.id, codigo: solicitudes.find((s) => s.id === d.solicitudId)?.codigoGenerico ?? codigoParaElPdf(d) }
          } catch (e) {
            motivo = e instanceof Error ? e.message : 'No se pudo cargar.'
          }
        }
        hechos.push({ nombre: archivo.name, motivo, solicitud })
      }
      setResultados(hechos)
      alTerminar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron cargar los PDF.')
    } finally {
      setCargando(false)
    }
  }

  const aceptados = resultados.filter((r) => !r.motivo)
  const rechazados = resultados.filter((r) => r.motivo)

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
      <p className="text-xs text-muted-foreground">Cada PDF se enlaza solo con su documento: el nombre debe ser su código, como DOC-ITE-0506.pdf.</p>
      <input ref={entrada} type="file" multiple accept="application/pdf,.pdf" className="sr-only" aria-label="Carga masiva de PDF" onChange={(e) => void cargar([...(e.target.files ?? [])])} />
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => entrada.current?.click()} disabled={cargando}>
          <Files aria-hidden />
          {cargando ? 'Cargando…' : 'Carga masiva de PDF'}
        </Button>
        {children}
      </div>

      {resultados.length > 0 && (
        <Dialog open onOpenChange={(abierto) => !abierto && setResultados([])}>
          <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Resultado de la carga</DialogTitle>
              <DialogDescription>
                {aceptados.length} {aceptados.length === 1 ? 'aceptado' : 'aceptados'} · {rechazados.length} {rechazados.length === 1 ? 'rechazado' : 'rechazados'}
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 space-y-4 overflow-y-auto">
              {aceptados.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold text-emerald-700">Aceptados ({aceptados.length})</h3>
                  <ul className="mt-1 divide-y rounded-lg border">
                    {aceptados.map((r, i) => (
                      <li key={`${r.nombre}-${i}`} className="flex items-center justify-between gap-3 px-3 py-1.5">
                        <span className="min-w-0 font-mono text-xs break-all">✓ {r.nombre}</span>
                        <Link
                          className="shrink-0 text-xs font-semibold text-primary underline-offset-2 hover:underline"
                          to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: r.solicitud!.id, documento: r.solicitud!.documentoId, desde: 'operaciones', pestana: 'digitalizacion' } })}
                        >
                          Solicitud {r.solicitud!.codigo}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {rechazados.length > 0 && (
                <section>
                  <h3 className="text-sm font-semibold text-destructive">Rechazados ({rechazados.length})</h3>
                  <ul className="mt-1 divide-y rounded-lg border">
                    {rechazados.map((r, i) => (
                      <li key={`${r.nombre}-${i}`} className="px-3 py-1.5">
                        <span className="block font-mono text-xs break-all">✕ {r.nombre}</span>
                        <span className="block text-xs text-muted-foreground">{r.motivo}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
            <DialogFooter>
              <Button type="button" onClick={() => setResultados([])}>
                Entendido
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
