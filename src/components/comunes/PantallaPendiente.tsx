import { Hammer } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ROL } from '@/modelo'
import { MUESTRAS_POR_PANTALLA, type MuestraDatos } from '@/navegacion/muestras'
import type { Pantalla } from '@/navegacion/pantallas'
import { EncabezadoPagina } from './EncabezadoPagina'
import { MensajeError } from './MensajeError'

/** Lugar reservado para una pantalla que todavía no se construye. */
export function PantallaPendiente({ pantalla }: { pantalla: Pantalla }) {
  const muestras = MUESTRAS_POR_PANTALLA[pantalla.id] ?? []
  return (
    <div className="space-y-6">
      <EncabezadoPagina titulo={pantalla.titulo} descripcion={pantalla.descripcion} />

      <Card>
        <CardContent className="space-y-6">
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
              <Hammer className="size-4" aria-hidden />
            </div>
            <div>
              <p className="font-medium">Se construye en la parte {pantalla.parte}</p>
              <p className="text-sm text-muted-foreground">
                Pantalla {pantalla.numero} de 18. La usa: {pantalla.roles.map((rol) => ETIQUETAS_ROL[rol]).join(', ')}.
              </p>
            </div>
          </div>

          {muestras.length > 0 && (
            <section aria-label="Datos de ejemplo disponibles">
              <h2 className="mb-3 text-sm font-medium text-muted-foreground">Datos de ejemplo ya disponibles</h2>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {muestras.map((muestra) => (
                  <ContadorMuestra key={muestra.etiqueta} muestra={muestra} clave={`${pantalla.id}:${muestra.etiqueta}`} />
                ))}
              </dl>
            </section>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function ContadorMuestra({ muestra, clave }: { muestra: MuestraDatos; clave: string }) {
  const { datos, error } = useConsulta(muestra.consultar, clave)
  if (error) return <MensajeError error={error} />
  return (
    <div className="rounded-md border p-3">
      <dt className="text-sm text-muted-foreground">{muestra.etiqueta}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">
        {datos ? datos.total : <Skeleton className="h-8 w-12" />}
      </dd>
    </div>
  )
}
