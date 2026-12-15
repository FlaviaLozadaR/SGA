import { Check, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { esSupervisor, type Solicitud } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

interface Props {
  solicitud: Solicitud
  registrados: number
  alCambiar: () => void
}

/** «Documentos: 5 de 12». El total solo lo corrige el Supervisor; queda en el historial. */
export function CantidadDeDocumentos({ solicitud, registrados, alCambiar }: Props) {
  const actor = useActor()
  const [escrito, setEscrito] = useState<string | null>(null)
  const total = solicitud.cantidadDocumentos
  const puedeEditar = esSupervisor(actor.rol) && solicitud.estado !== 'completada' && solicitud.estado !== 'cancelada'

  async function guardar() {
    try {
      await servicios.solicitudes.corregirCantidad(solicitud.id, Number(escrito), actor)
      setEscrito(null)
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar la cantidad de documentos.')
    }
  }

  return (
    <span className="ml-auto flex items-center gap-1.5">
      Documentos:
      <span className={`font-semibold tabular-nums ${total > 0 && registrados !== total ? 'text-amber-700' : 'text-foreground'}`}>{registrados}</span>
      de
      {escrito === null ? (
        <>
          <span className="font-semibold tabular-nums text-foreground">{total > 0 ? total : '—'}</span>
          {puedeEditar && (
            <Button type="button" variant="ghost" size="icon-sm" className="text-primary hover:bg-primary/10 hover:text-primary" title="Corregir la cantidad de documentos" aria-label="Corregir la cantidad de documentos" onClick={() => setEscrito(total > 0 ? String(total) : '')}>
              <Pencil aria-hidden />
            </Button>
          )}
        </>
      ) : (
        <>
          <Input
            autoFocus
            inputMode="numeric"
            aria-label="Cantidad de documentos de la solicitud"
            className="h-8 w-20 bg-background"
            value={escrito}
            onChange={(e) => setEscrito(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void guardar()
              }
              if (e.key === 'Escape') setEscrito(null)
            }}
          />
          <Button type="button" variant="ghost" size="icon-sm" title="Guardar" aria-label="Guardar la cantidad" onClick={() => void guardar()}>
            <Check aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" title="Cancelar" aria-label="Cancelar" onClick={() => setEscrito(null)}>
            <X aria-hidden />
          </Button>
        </>
      )}
    </span>
  )
}
