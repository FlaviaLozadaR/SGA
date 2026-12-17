import { Check, ChevronDown, FileText, Pencil, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { esSupervisor, type Solicitud } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

interface Props {
  solicitud: Solicitud
  registrados: number
  alCambiar: () => void
  /** Con varios documentos, la cantidad es además el botón que despliega la lista. */
  lista?: { abierta: boolean; resaltada: boolean; alAlternar: () => void }
  /** El enlace al documento (o a registrarlo), debajo. */
  children?: ReactNode
}

const ACCION = 'flex w-8 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:bg-accent focus-visible:text-primary focus-visible:outline-none'

/** La columna «Documentos» de Ingreso: cuántos hay, de cuántos, y el lápiz para corregirlo, en una sola pieza. */
export function CeldaDeCantidad({ solicitud, registrados, alCambiar, lista, children }: Props) {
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

  const cantidad = (
    <>
      <FileText className="size-3.5 text-muted-foreground" aria-hidden />
      <span className="tabular-nums">
        {registrados}
        {total > 0 && registrados !== total && <span className="text-muted-foreground"> de {total}</span>}
      </span>
    </>
  )

  return (
    <div className="flex flex-col items-start gap-1.5 font-sans">
      <div className="inline-flex h-8 items-stretch divide-x overflow-hidden whitespace-nowrap rounded-md border bg-background text-xs font-medium focus-within:border-ring">
        {escrito !== null ? (
          <>
            <label className="flex w-28 items-center gap-1.5 px-2.5">
              <FileText className="size-3.5 text-muted-foreground" aria-hidden />
              <input
                autoFocus
                inputMode="numeric"
                aria-label="Cantidad de documentos de la solicitud"
                className="w-12 bg-transparent tabular-nums outline-none"
                value={escrito}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setEscrito(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void guardar()
                  if (e.key === 'Escape') setEscrito(null)
                }}
              />
            </label>
            <button type="button" className={ACCION} title="Guardar" aria-label="Guardar la cantidad" onClick={() => void guardar()}>
              <Check className="size-3.5" aria-hidden />
            </button>
            <button type="button" className={ACCION} title="Cancelar" aria-label="Cancelar" onClick={() => setEscrito(null)}>
              <X className="size-3.5" aria-hidden />
            </button>
          </>
        ) : (
          <>
            {lista ? (
              <button
                type="button"
                className={`flex w-28 items-center gap-1.5 px-2.5 transition-colors focus-visible:outline-none ${lista.resaltada ? 'bg-yellow-50 hover:bg-yellow-100' : 'hover:bg-accent focus-visible:bg-accent'}`}
                aria-expanded={lista.abierta}
                aria-label={`Documentos de ${solicitud.codigoGenerico}: ${registrados}`}
                onClick={lista.alAlternar}
              >
                {cantidad}
                <ChevronDown className={`ml-auto size-3 transition-transform ${lista.abierta ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            ) : (
              <span className="flex w-28 items-center gap-1.5 px-2.5">{cantidad}</span>
            )}
            {puedeEditar && (
              <button
                type="button"
                className={ACCION}
                title="Corregir la cantidad de documentos"
                aria-label={`Corregir la cantidad de documentos de ${solicitud.codigoGenerico}`}
                onClick={() => setEscrito(total > 0 ? String(total) : '')}
              >
                <Pencil className="size-3.5" aria-hidden />
              </button>
            )}
          </>
        )}
      </div>
      {children}
    </div>
  )
}
