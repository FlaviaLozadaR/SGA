import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import type { Documento } from '@/modelo'
import { obtenerPdfDeEsteComputador } from '../administracion/pdfEnEsteComputador'
import { imagenesDelDocumento } from './imagenesDelDocumento'

export const MENSAJE_SIN_IMAGEN = 'Este documento de ejemplo no tiene imagen escaneada.'

/** El PDF cargado en la pestaña Imagen; si no hay, las páginas limpias que dejó Digitalización. */
export function VisorImagenesDelDocumento({ documento }: { documento: Documento }) {
  const [pdf, setPdf] = useState<string | null | undefined>(documento.pdf ? undefined : null)
  useEffect(() => {
    if (!documento.pdf) return setPdf(null)
    let url: string | null = null
    let vigente = true
    setPdf(undefined)
    void obtenerPdfDeEsteComputador(documento.id, documento.pdf)
      .catch(() => null)
      .then((archivo) => {
        if (!vigente) return
        url = archivo ? URL.createObjectURL(archivo) : null
        setPdf(url)
      })
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [documento.id, documento.pdf])

  if (pdf === undefined) return <Skeleton className="h-96 w-full" role="status" aria-label="Cargando" />
  if (pdf) return <iframe src={pdf} title={`PDF de ${documento.titulo}`} className="h-[70vh] w-full rounded-md border bg-white" />
  if (documento.pdf) return <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">El PDF se cargó en otro computador y no está guardado en este.</div>
  return <PaginasEscaneadas documento={documento} />
}

function PaginasEscaneadas({ documento }: { documento: Documento }) {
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
