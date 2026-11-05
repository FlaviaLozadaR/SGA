import { Paperclip, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { Button } from '@/components/ui/button'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import { ESTADOS_EDITABLES, type Documento } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'

interface Props {
  /** El documento principal, ya guardado. `null` si todavía no se guardó. */
  documento: Documento | null
  /** Este documento es a su vez un adjunto: no puede tener otros. */
  esAdjunto: boolean
  adjuntos: readonly Documento[]
  codigoSolicitud: string
  alAgregar: () => void
  /** Hay cambios sin guardar: agregar un adjunto los perdería. */
  hayCambiosSinGuardar: boolean
}

/** Pestaña 3: los documentos hijos. Se habilita al guardar el documento principal. */
export function PestanaAdjuntos({ documento, esAdjunto, adjuntos, codigoSolicitud, alAgregar, hayCambiosSinGuardar }: Props) {
  if (esAdjunto) {
    return <p className="text-sm text-muted-foreground">Este documento es un adjunto, así que no puede tener otros adjuntos.</p>
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Un adjunto es un documento que acompaña a este y se registra igual que uno nuevo. No cuenta como un documento más de la entrega.
      </p>

      {!documento ? (
        <p role="status" className="rounded-md bg-muted p-3 text-sm">
          Guarda el documento (como borrador o registrándolo) para poder agregarle adjuntos.
        </p>
      ) : (
        <>
          {adjuntos.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Este documento todavía no tiene adjuntos.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {adjuntos.map((adjunto) => (
                <li key={adjunto.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium tabular-nums">{adjunto.codigoBarras}</span>
                    <span className="text-muted-foreground"> · {adjunto.titulo}</span>
                  </span>
                  <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[adjunto.estado]} tono={TONO_DOCUMENTO[adjunto.estado]} />
                  {ESTADOS_EDITABLES.includes(adjunto.estado) && (
                    <Button asChild variant="outline" size="sm">
                      <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: codigoSolicitud, documento: adjunto.id } })}>Editar</Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Button type="button" variant="outline" onClick={alAgregar}>
            <Plus aria-hidden />
            Agregar adjunto
          </Button>
          {hayCambiosSinGuardar && (
            <p className="text-xs text-muted-foreground">Hay cambios sin guardar en este documento: al agregar un adjunto se guardan como borrador.</p>
          )}
        </>
      )}
    </div>
  )
}
