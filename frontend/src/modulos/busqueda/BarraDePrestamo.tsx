import { Clock, Search, FileText, MapPin, Send, ShoppingBasket, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import type { Documento, Id } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

interface Props {
  /** Los documentos que se fueron agregando a la cesta, todos pedibles. */
  documentos: readonly Documento[]
  codigo: (d: Documento) => string
  ubicacion: (d: Documento) => string
  abierto: boolean
  alCambiarAbierto: (abierto: boolean) => void
  /** Documentos que se pueden pedir y aún no están en la cesta, para buscarlos desde aquí. */
  candidatos: readonly Documento[]
  alAgregar: (id: Id) => void
  alQuitar: (id: Id) => void
  alVaciar: () => void
  /** Se llama al enviar la solicitud, para volver a consultar y vaciar la cesta. */
  alEnviar: () => void
}

/**
 * La «Cesta de Préstamo»: un panel a la derecha (se abre con el botón de arriba) con lo agregado, el motivo (obligatorio), la fecha
 * requerida y el envío, que sale como un solo pedido.
 */
export function BarraDePrestamo({ documentos, codigo, ubicacion, abierto, alCambiarAbierto, candidatos, alAgregar, alQuitar, alVaciar, alEnviar }: Props) {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const [motivo, setMotivo] = useState('')
  const [fechaRequerida, setFechaRequerida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [busca, setBusca] = useState('')
  const q = busca.trim().toLowerCase()
  const encontrados = q === '' ? [] : candidatos.filter((d) => !documentos.some((x) => x.id === d.id) && `${codigo(d)} ${d.titulo}`.toLowerCase().includes(q)).slice(0, 8)
  // Si se quita el último, el panel se cierra solo.

  async function pedir() {
    setEnviando(true)
    try {
      const pedido = await servicios.prestamos.solicitar({ documentoIds: documentos.map((d) => d.id), motivo: motivo.trim(), fechaRequerida: fechaRequerida || null }, actor)
      toast.success(`Solicitud de préstamo enviada (${pedido.codigo}): ${documentos.length} ${documentos.length === 1 ? 'documento' : 'documentos'} en un solo pedido.`)
      alCambiarAbierto(false)
      setMotivo('')
      setFechaRequerida('')
      alEnviar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo enviar la solicitud.')
    } finally {
      setEnviando(false)
    }
  }

  const n = documentos.length
  return (
    <Sheet open={abierto} onOpenChange={(a) => !enviando && alCambiarAbierto(a)}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <div className="border-b px-5 py-4">
          <SheetTitle className="flex items-center gap-2">
            <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <ShoppingBasket className="size-5" aria-hidden />
            </span>
            Cesta de Préstamo Físico
          </SheetTitle>
          <SheetDescription>
            {n} {n === 1 ? 'documento' : 'documentos'} en una solicitud agrupada.
          </SheetDescription>
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto">
         <div className="flex-1 space-y-3 px-5 py-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label="Buscar documentos para agregar" placeholder="Buscar un documento para agregar…" className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          {q !== '' && (
            <ul className="divide-y rounded-lg border">
              {encontrados.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">Ningún documento coincide.</li>
              ) : (
                encontrados.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{d.titulo}</p>
                      <p className="font-mono text-xs text-muted-foreground">{codigo(d)}</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => alAgregar(d.id)}>
                      Agregar
                    </Button>
                  </li>
                ))
              )}
            </ul>
          )}
          <div className="flex items-center justify-between text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <span>Documentos seleccionados ({n})</span>
            {n > 0 && (
              <button type="button" className="inline-flex items-center gap-1 font-medium normal-case hover:text-foreground" onClick={alVaciar} disabled={enviando}>
                <Trash2 className="size-3.5" aria-hidden />
                Vaciar cesta
              </button>
            )}
          </div>
          {n === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">La cesta está vacía. Agrega documentos con «Agregar a préstamo» en los resultados.</p>
          ) : (
            <ul className="space-y-2">
              {documentos.map((d) => (
                <li key={d.id} className="flex items-start gap-3 rounded-lg border bg-muted/20 px-3 py-3 text-sm">
                  <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{d.titulo}</p>
                    <p className="font-mono text-xs text-primary">
                      <span className="text-muted-foreground">{codigo(d)} · </span>
                      <MapPin className="mb-0.5 inline size-3" aria-hidden /> {ubicacion(d)}
                    </p>
                  </div>
                  <Button type="button" variant="ghost" size="icon-sm" title="Quitar de la cesta" aria-label={`Quitar ${codigo(d)} de la cesta`} disabled={enviando} onClick={() => alQuitar(d.id)}>
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
         </div>
        <div className="space-y-4 border-t px-5 pt-4 pb-2">
          <div className="space-y-1.5">
            <label htmlFor="motivo-prestamo-varios" className="text-sm font-medium">
              Motivo / justificación del préstamo <span className="text-red-600">*</span>
            </label>
            <Textarea id="motivo-prestamo-varios" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Describe el requerimiento, auditoría o proceso para estos documentos…" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 text-sm font-medium">
              Solicitante
              <Input readOnly value={usuarios.find((u) => u.id === actor.usuarioId)?.nombre ?? ''} className="bg-muted/40" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Fecha requerida
              <Input type="date" value={fechaRequerida} onChange={(e) => setFechaRequerida(e.target.value)} />
            </label>
          </div>
          <p className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs text-muted-foreground">
            <Clock className="size-3.5 text-primary" aria-hidden />
            Plazo estándar PEB: 5 días hábiles por préstamo documental.
          </p>
        </div>
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <Button type="button" variant="outline" onClick={() => alCambiarAbierto(false)} disabled={enviando}>
            Seguir buscando
          </Button>
          <Button type="button" className="gap-2" onClick={pedir} disabled={enviando || n === 0 || motivo.trim() === ''}>
            <Send aria-hidden />
            {enviando ? 'Enviando…' : `Enviar Solicitud (${n})`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
