import { Check, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { ahoraLocalISO } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import type { Caja, Documento, Solicitud } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { ETAPAS, type Etapa } from '../inicio/etapas'
import { DatosDeLaEntrega } from './DatosDeLaEntrega'
import { TrazabilidadEntrega } from './TrazabilidadEntrega'
import { colorDeEtapaPorNombre } from '../inicio/etapas'

const codigoVisible = (codigo: string) => codigo.replace(/^SOL-/, '')

interface Props {
  /** La solicitud que se muestra; `null` con el panel cerrado. */
  solicitud: Solicitud | null
  documentos: readonly Documento[]
  cajas: readonly Caja[]
  /** En qué etapa está; `null` si está cancelada. */
  etapaActual: Etapa | null
  alCerrar: () => void
}

/** El detalle de una entrega: su recorrido, su historial con responsables y todos sus datos. Es el mismo en todas las pantallas que lo abren. */
export function PanelDetalleDeEntrega({ solicitud, documentos, cajas, etapaActual, alCerrar }: Props) {
  const { tiposDocumentales } = useDatosComunes()
  const tipos = solicitud ? solicitud.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ') : ''

  return (
    <Sheet open={solicitud !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        {solicitud && (
          <>
            <div className="space-y-2 border-b bg-muted/30 p-6 pr-12">
              <span className="inline-block rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">{codigoVisible(solicitud.codigoGenerico)}</span>
              <SheetTitle className="text-lg leading-snug">{solicitud.observaciones || tipos || 'Entrega sin descripción'}</SheetTitle>
              <SheetDescription className="flex items-center gap-1.5">
                <User className="size-3.5" aria-hidden />
                Solicita: {solicitud.solicitante}
              </SheetDescription>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <Recorrido solicitud={solicitud} etapaActual={etapaActual} />
              <TrazabilidadEntrega solicitud={solicitud} ahora={ahoraLocalISO()} />
              <DatosDeLaEntrega solicitud={solicitud} documentos={documentos} cajas={cajas} />
            </div>

            <div className="border-t p-6">
              <Button className="w-full" onClick={alCerrar}>
                Cerrar detalle
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** Las etapas del recorrido: Recolección solo se muestra para solicitudes físicas. */
function Recorrido({ solicitud, etapaActual }: { solicitud: Solicitud; etapaActual: Etapa | null }) {
  if (etapaActual === null) {
    return <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">Esta solicitud fue cancelada.</p>
  }
  const etapas = solicitud.formato === 'digital' ? ETAPAS.filter((etapa) => etapa.id !== 'recoleccion') : ETAPAS
  const indice = etapas.findIndex((e) => e.id === etapaActual)
  const actual = etapas[indice]
  return (
    <div className="space-y-3" role="group" aria-label={`Etapa actual de ${solicitud.codigoGenerico}`}>
      <ol className="flex items-center">
        {etapas.map((e, i) => {
          const Icono = e.icono
          const hecha = i < indice
          const ahora = i === indice
          return (
            <li key={e.id} className="flex flex-1 items-center last:flex-none">
              <span
                title={e.titulo}
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs',
                  hecha && 'border-primary bg-primary text-primary-foreground',
                  ahora && 'border-primary bg-primary/10 text-primary ring-4 ring-primary/15',
                  !hecha && !ahora && 'border-muted bg-muted text-muted-foreground',
                )}
              >
                {hecha ? <Check className="size-4" aria-hidden /> : <Icono className="size-4" aria-hidden />}
              </span>
              {i < etapas.length - 1 && <span className={cn('h-0.5 flex-1', hecha ? 'bg-primary' : 'bg-muted')} aria-hidden />}
            </li>
          )
        })}
      </ol>
      <div>
        <p className="text-xs text-muted-foreground">Etapa actual</p>
        <p className={`font-semibold ${colorDeEtapaPorNombre(actual?.titulo.slice(4) ?? '')}`}>{actual?.titulo.slice(4)}</p>
        <p className="text-xs text-muted-foreground">{actual?.ayuda}</p>
      </div>
    </div>
  )
}
