import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Actor, Caja } from '@/modelo'
import { servicios } from '@/servicios'

/** Siempre se pregunta antes de eliminar; una caja con documentos no se elimina, porque se perdería dónde están. */
export function DialogoEliminarCajas({
  cajas,
  documentosDe,
  actor,
  alCerrar,
  alTerminar,
}: {
  cajas: readonly Caja[]
  documentosDe: (id: string) => number
  actor: Actor
  alCerrar: () => void
  alTerminar: (eliminadas: string[]) => void
}) {
  // Se fija al abrir: mientras se eliminan, la lista de atrás cambia y la ventana no debe cambiar de texto.
  const [{ vacias, conDocumentos }] = useState(() => ({
    vacias: cajas.filter((c) => documentosDe(c.id) === 0),
    conDocumentos: cajas.filter((c) => documentosDe(c.id) > 0).map((c) => ({ numero: c.numero, documentos: documentosDe(c.id) })),
  }))
  const [hechas, setHechas] = useState<number | null>(null)
  const eliminando = hechas !== null
  const una = cajas.length === 1

  async function eliminar() {
    const eliminadas: Caja[] = []
    const fallos: string[] = []
    setHechas(0)
    for (const [posicion, caja] of vacias.entries()) {
      try {
        await servicios.cajas.eliminar(caja.id, actor)
        eliminadas.push(caja)
      } catch (e) {
        fallos.push(e instanceof Error ? e.message : `No se pudo eliminar la caja ${caja.numero}.`)
      }
      setHechas(posicion + 1)
    }
    if (eliminadas.length > 0) toast.success(eliminadas.length === 1 ? `Caja ${eliminadas[0]!.numero} eliminada.` : `${eliminadas.length} cajas eliminadas.`)
    for (const fallo of fallos) toast.error(fallo)
    alTerminar(eliminadas.map((c) => c.id))
    alCerrar()
  }

  const titulo =
    vacias.length === 0
      ? una
        ? `La caja ${cajas[0]!.numero} no se puede eliminar`
        : 'Ninguna de las cajas se puede eliminar'
      : vacias.length === 1
        ? `¿Seguro que quieres eliminar la caja ${vacias[0]!.numero}?`
        : `¿Seguro que quieres eliminar ${vacias.length} cajas?`

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>
            {vacias.length > 0
              ? 'Se eliminan también sus contenedores. Esta acción no se puede deshacer.'
              : una
                ? `Tiene ${conDocumentos[0]!.documentos} ${conDocumentos[0]!.documentos === 1 ? 'documento' : 'documentos'}. Primero hay que pasarlos a otra caja.`
                : 'Todas tienen documentos. Primero hay que pasarlos a otra caja.'}
          </DialogDescription>
        </DialogHeader>
        {vacias.length > 1 && <p className="max-h-32 overflow-y-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{vacias.map((c) => c.numero).join(' · ')}</p>}
        {!una && conDocumentos.length > 0 && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">No se eliminan, porque tienen documentos:</p>
            <ul className="mt-1 max-h-32 overflow-y-auto">
              {conDocumentos.map((c) => (
                <li key={c.numero}>
                  <span className="font-mono">{c.numero}</span> · {c.documentos} {c.documentos === 1 ? 'documento' : 'documentos'}
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={alCerrar} disabled={eliminando}>
            {vacias.length === 0 ? 'Cerrar' : 'Cancelar'}
          </Button>
          {vacias.length > 0 && (
            <Button type="button" variant="destructive" onClick={() => void eliminar()} disabled={eliminando}>
              {eliminando && <Loader2 className="animate-spin" aria-hidden />}
              {eliminando ? (vacias.length > 1 ? `Eliminando ${hechas} de ${vacias.length}…` : 'Eliminando…') : 'Sí, eliminar'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
