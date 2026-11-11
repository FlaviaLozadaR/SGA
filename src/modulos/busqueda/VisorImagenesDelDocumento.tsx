import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import type { Documento } from '@/modelo'
import { imagenesDelDocumento } from './imagenesDelDocumento'

export const MENSAJE_SIN_IMAGEN = 'Este documento de ejemplo no tiene imagen escaneada.'

/** Las páginas limpias del documento, una a una. Son las mismas que dejó Digitalización al aprobarse. */
export function VisorImagenesDelDocumento({ documento }: { documento: Documento }) {
  const consulta = useConsulta(() => imagenesDelDocumento(documento), `imagenes:${documento.id}`)
  const [pagina, setPagina] = useState(0)
  const [fallo, setFallo] = useState(false)
  useEffect(() => setFallo(false), [pagina, documento.id])

  if (consulta.error) return <MensajeError error={consulta.error} />
  if (!consulta.datos) return <Skeleton className="h-96 w-full" role="status" aria-label="Cargando" />
  const imagenes = consulta.datos
  if (imagenes.length === 0) {
    return <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{MENSAJE_SIN_IMAGEN}</div>
  }

  const actual = imagenes[Math.min(pagina, imagenes.length - 1)]!
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-2" role="group" aria-label="Cambiar de página">
        <Button type="button" variant="outline" size="icon-sm" aria-label="Página anterior" disabled={pagina <= 0} onClick={() => setPagina(pagina - 1)}>
          <ArrowLeft aria-hidden />
        </Button>
        <span className="min-w-28 text-center text-sm tabular-nums" aria-live="polite">
          Página {actual.numero} de {imagenes.length}
        </span>
        <Button type="button" variant="outline" size="icon-sm" aria-label="Página siguiente" disabled={pagina >= imagenes.length - 1} onClick={() => setPagina(pagina + 1)}>
          <ArrowRight aria-hidden />
        </Button>
      </div>
      <div className="max-h-[70vh] overflow-auto rounded-md border bg-muted/40">
        {fallo ? (
          <p role="alert" className="p-6 text-sm text-muted-foreground">
            No se pudo cargar la imagen: el servicio de limpieza no está activo. Inícialo con «npm run dev:todo».
          </p>
        ) : (
          <img src={actual.url} alt={`Página ${actual.numero} de ${documento.titulo}`} className="mx-auto block max-w-full bg-white" onError={() => setFallo(true)} />
        )}
      </div>
    </div>
  )
}
