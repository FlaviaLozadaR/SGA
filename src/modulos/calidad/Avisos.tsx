import { AlertTriangle } from 'lucide-react'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import type { MarcasDeRevision } from '@/modelo'

/** Lo que Calidad debe mirar con más atención en un documento: páginas dudosas, corregidas a mano y conteo distinto. */
export function Avisos({ marcas }: { marcas: MarcasDeRevision }) {
  const { dudosas, corregidas, conAvisos, conteo } = marcas
  if (!conAvisos && (!conteo || conteo.coincide)) {
    return <span className="text-xs text-muted-foreground">Sin avisos</span>
  }
  return (
    <div className="min-w-40 space-y-1 text-xs">
      {conAvisos && <EstadoBadge etiqueta="Con avisos de limpieza" tono="atencion" />}
      {dudosas.length > 0 && (
        <p className="text-amber-900">
          {dudosas.length === 1 ? 'Página dudosa' : 'Páginas dudosas'}: {dudosas.join(', ')}
        </p>
      )}
      {corregidas.length > 0 && (
        <p className="text-muted-foreground">
          {corregidas.length === 1 ? 'Corregida a mano' : 'Corregidas a mano'}: {corregidas.join(', ')}
        </p>
      )}
      {conteo && !conteo.coincide && (
        <p className="flex items-start gap-1 text-amber-900">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {conteo.aviso}
        </p>
      )}
    </div>
  )
}
