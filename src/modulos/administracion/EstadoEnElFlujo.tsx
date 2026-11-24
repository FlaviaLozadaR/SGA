import { Box, Check, Lock } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { EtapaDeCaja } from '@/modelo'
import { cajaEsObligatoria, etapasDelPanel, pideCaja, TITULOS_DE_ETAPA, type EtapaDelPanel } from './etapasDelFlujo'

interface Props {
  /** Código de la solicitud de la que el documento hereda la etapa; `null` mientras no se elige una. */
  codigoSolicitud: string | null
  etapaActual: EtapaDelPanel | null
  fisico: boolean
  cajas: Partial<Record<EtapaDeCaja, string>>
  alCambiarCaja: (etapa: EtapaDeCaja, valor: string) => void
  /** Se intentó guardar: la caja que falta se marca. */
  intentado: boolean
  responsable: string
  totalCampos: number | null
}

/** El panel «Estado en el flujo»: la etapa heredada de la solicitud y, en lo físico, la caja de cada etapa. */
export function EstadoEnElFlujo({ codigoSolicitud, etapaActual, fisico, cajas, alCambiarCaja, intentado, responsable, totalCampos }: Props) {
  const etapas = etapasDelPanel(fisico)
  const cajaActual = etapaActual && pideCaja(fisico, etapaActual) ? (cajas[etapaActual] ?? '').trim() : ''

  return (
    <aside className="h-fit space-y-5 rounded-xl border bg-card p-6" aria-label="Estado en el flujo">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">4. Estado en el flujo</h2>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden /> Heredado
          </span>
        </div>
        {codigoSolicitud && etapaActual ? (
          <p className="text-xs text-muted-foreground">
            Los documentos heredan la etapa de la solicitud <span className="font-mono font-semibold text-primary">{codigoSolicitud}</span> (
            <strong className="text-foreground">{TITULOS_DE_ETAPA[etapaActual]}</strong>). Los cambios de etapa se realizan a nivel de Solicitud.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Elige una solicitud: el documento hereda su etapa. Los cambios de etapa se realizan a nivel de Solicitud.</p>
        )}
        {fisico && codigoSolicitud && <p className="text-xs">Documento físico: indique la Caja donde se encuentra el documento según la etapa.</p>}
      </div>

      <ol className="space-y-2">
        {etapas.map((etapa) => {
          const actual = etapa === etapaActual
          const conCaja = pideCaja(fisico, etapa) && codigoSolicitud !== null
          const obligatoria = cajaEsObligatoria(fisico, etapaActual, etapa)
          const idCaja = `caja-${etapa}`
          const falta = obligatoria && intentado && (cajas[etapa as EtapaDeCaja] ?? '').trim() === ''
          return (
            <li key={etapa} aria-current={actual ? 'step' : undefined} className={cn('overflow-hidden rounded-md border text-sm', actual ? 'border-primary bg-primary/5' : 'bg-muted/30')}>
              <div className={cn('flex items-center justify-between px-3 py-2.5', actual ? 'font-medium text-primary' : 'text-foreground/80')}>
                {TITULOS_DE_ETAPA[etapa]}
                {actual && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium">
                    Etapa actual <Check className="size-3.5" aria-hidden />
                  </span>
                )}
              </div>
              {conCaja && pideCaja(fisico, etapa) && (
                <div className="flex items-center gap-2 border-t bg-background/60 px-3 py-2">
                  <Box className="size-4 shrink-0 text-primary" aria-hidden />
                  <Label htmlFor={idCaja} className="shrink-0 text-xs">
                    Caja{obligatoria && <span className="text-destructive"> *</span>}
                  </Label>
                  <Input
                    id={idCaja}
                    value={cajas[etapa] ?? ''}
                    onChange={(e) => alCambiarCaja(etapa, e.target.value)}
                    maxLength={20}
                    placeholder={`Nro. Caja (${TITULOS_DE_ETAPA[etapa]})`}
                    aria-invalid={falta || undefined}
                    className={cn('h-9 font-mono text-xs', falta && 'border-destructive')}
                  />
                </div>
              )}
              {falta && <p className="border-t px-3 py-1.5 text-xs text-destructive">Indica la caja donde está el documento en esta etapa.</p>}
            </li>
          )
        })}
      </ol>

      <div className="space-y-1.5 border-t pt-5">
        <Label>Responsable asignado</Label>
        <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm">{responsable}</div>
        <p className="text-xs text-muted-foreground">Es el responsable de la solicitud. Lo asigna el Supervisor.</p>
      </div>

      <dl className="space-y-1.5 border-t pt-5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Total campos configurados</dt>
          <dd className="font-medium tabular-nums">{totalCampos ?? '—'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Código de barras</dt>
          <dd className="font-mono text-xs text-primary">Se asigna al guardar</dd>
        </div>
        {etapaActual && cajaActual !== '' && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Caja ({TITULOS_DE_ETAPA[etapaActual]})</dt>
            <dd className="font-mono text-xs font-medium">{cajaActual}</dd>
          </div>
        )}
      </dl>
    </aside>
  )
}
