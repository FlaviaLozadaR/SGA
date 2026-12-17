import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { Button } from '@/components/ui/button'
import { abrirPdf, tipoDeArchivo } from '@/lib/pdf'
import { cn } from '@/lib/utils'
import type { PosicionOcr } from '@/servicios'

export interface Resaltado {
  clave: string
  etiqueta: string
  posicion: PosicionOcr
  /** confiable: se leyó con seguridad; revisar: pide confirmación; confirmado: la persona ya lo revisó. */
  estado: 'confiable' | 'revisar' | 'confirmado'
}

interface Props {
  archivo: File | null
  /** Imágenes de cada página que devolvió el servicio. Solo hacen falta para formatos que el navegador no muestra. */
  vistasPrevias?: readonly (string | null)[]
  resaltados: readonly Resaltado[]
  codigoBarras?: PosicionOcr | null
  claveActiva: string | null
  alElegir?: (clave: string) => void
  /** Cambia de página cuando `vez` cambia, aunque la página pedida sea la misma. */
  paginaPedida?: { pagina: number; vez: number } | null
  alCargar?: (paginas: number) => void
  /** Qué se muestra cuando todavía no hay archivo. */
  vacio?: ReactNode
  className?: string
}

const ZOOM_MINIMO = 0.5
const ZOOM_MAXIMO = 3
const PASO_ZOOM = 0.25

const puntos = (poligono: number[][]) => poligono.map(([x, y]) => `${x},${y}`).join(' ')

const ESTILO_ESTADO: Record<Resaltado['estado'], string> = {
  confiable: 'fill-emerald-500/20 stroke-emerald-700',
  revisar: 'fill-amber-400/30 stroke-amber-600',
  confirmado: 'fill-sky-500/20 stroke-sky-700',
}

/**
 * Muestra un PDF o una imagen con navegación de páginas y zoom, y resalta encima los campos que leyó
 * el OCR. Las posiciones son de 0 a 1 respecto a la página original, así que valen a cualquier zoom.
 */
function VisorDocumentoBase({
  archivo,
  vistasPrevias,
  resaltados,
  codigoBarras,
  claveActiva,
  alElegir,
  paginaPedida,
  alCargar,
  vacio,
  className,
}: Props) {
  const tipo = archivo ? tipoDeArchivo(archivo) : null
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [urlImagen, setUrlImagen] = useState<string | null>(null)
  const [paginas, setPaginas] = useState(0)
  const [pagina, setPagina] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [ancho, setAncho] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const contenedor = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const avisar = useRef(alCargar)
  avisar.current = alCargar

  // El ancho disponible: el PDF se dibuja a ese ancho por el zoom.
  // El contenedor solo existe cuando hay archivo, así que se vuelve a observar cuando aparece.
  const hayArchivo = Boolean(archivo)
  useEffect(() => {
    const elemento = contenedor.current
    if (!elemento) return
    const observador = new ResizeObserver(() => setAncho(elemento.clientWidth))
    observador.observe(elemento)
    setAncho(elemento.clientWidth)
    return () => observador.disconnect()
  }, [hayArchivo])

  // Cargar el archivo.
  useEffect(() => {
    setPdf(null)
    setUrlImagen(null)
    setError(null)
    setPagina(1)
    setZoom(1)
    if (!archivo || !tipo) {
      setPaginas(0)
      return
    }
    let vigente = true
    if (tipo === 'pdf') {
      let cerrar: (() => Promise<void>) | null = null
      abrirPdf(archivo).then(
        ({ documento, cerrar: cerrarPdf }) => {
          cerrar = cerrarPdf
          if (!vigente) return void cerrarPdf()
          setPdf(documento)
          setPaginas(documento.numPages)
          avisar.current?.(documento.numPages)
        },
        () => vigente && setError('No se pudo abrir el PDF. Puede estar dañado o protegido con contraseña.'),
      )
      return () => {
        vigente = false
        void cerrar?.()
      }
    }
    if (tipo === 'imagen') {
      const url = URL.createObjectURL(archivo)
      setUrlImagen(url)
      setPaginas(1)
      avisar.current?.(1)
      return () => URL.revokeObjectURL(url)
    }
    return undefined
  }, [archivo, tipo])

  // Formatos que el navegador no muestra: se usan las vistas previas del servicio.
  const conVistaPrevia = tipo === 'otro' && vistasPrevias && vistasPrevias.some(Boolean)
  const totalPaginas = conVistaPrevia ? vistasPrevias.length : paginas

  useEffect(() => {
    if (conVistaPrevia) {
      setPaginas(vistasPrevias.length)
      avisar.current?.(vistasPrevias.length)
    }
  }, [conVistaPrevia, vistasPrevias])

  useEffect(() => {
    if (paginaPedida && totalPaginas > 0) setPagina(Math.min(Math.max(paginaPedida.pagina, 1), totalPaginas))
    // Solo cuando se pide una página nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paginaPedida?.vez])

  // Dibujar la página del PDF.
  useEffect(() => {
    if (!pdf || !lienzo.current || ancho === 0) return
    let vigente = true
    let tarea: RenderTask | null = null
    const canvas = lienzo.current
    pdf.getPage(pagina).then((paginaPdf) => {
      if (!vigente) return
      const base = paginaPdf.getViewport({ scale: 1 })
      const densidad = window.devicePixelRatio || 1
      const escala = (ancho * zoom) / base.width
      const vista = paginaPdf.getViewport({ scale: escala * densidad })
      canvas.width = Math.floor(vista.width)
      canvas.height = Math.floor(vista.height)
      canvas.style.width = `${vista.width / densidad}px`
      canvas.style.height = `${vista.height / densidad}px`
      tarea = paginaPdf.render({ canvas, viewport: vista })
      tarea.promise.catch(() => undefined) // Cancelar al cambiar de página no es un error.
    })
    return () => {
      vigente = false
      tarea?.cancel()
    }
  }, [pdf, pagina, zoom, ancho])

  if (!archivo) {
    return <div className={cn('grid place-items-center rounded-md border border-dashed p-6 text-center', className)}>{vacio}</div>
  }

  const imagenActual = conVistaPrevia ? (vistasPrevias[pagina - 1] ?? null) : urlImagen
  const delaPagina = resaltados.filter((r) => r.posicion.pagina === pagina)
  const codigo = codigoBarras && codigoBarras.pagina === pagina ? codigoBarras : null
  const cambiarZoom = (delta: number) => setZoom((z) => Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, Math.round((z + delta) * 100) / 100)))

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2" role="toolbar" aria-label="Controles del visor">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <span className="min-w-24 text-center text-sm tabular-nums" aria-live="polite">
            Página {pagina} de {totalPaginas || '…'}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Página siguiente"
            disabled={pagina >= totalPaginas}
            onClick={() => setPagina((p) => p + 1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" aria-label="Alejar" disabled={zoom <= ZOOM_MINIMO} onClick={() => cambiarZoom(-PASO_ZOOM)}>
            <Minus aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${Math.round(zoom * 100)} %, ajustar al ancho`}
            onClick={() => setZoom(1)}
            className="min-w-14 tabular-nums"
          >
            {Math.round(zoom * 100)} %
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Acercar" disabled={zoom >= ZOOM_MAXIMO} onClick={() => cambiarZoom(PASO_ZOOM)}>
            <Plus aria-hidden />
          </Button>
        </div>
      </div>

      {/* Con el teclado se puede enfocar para desplazarse cuando la página es más grande que el visor. */}
      <div
        ref={contenedor}
        role="region"
        tabIndex={0}
        aria-label={`Página ${pagina} del documento`}
        className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {error ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {error}
          </p>
        ) : tipo === 'otro' && !conVistaPrevia ? (
          <p className="p-6 text-sm text-muted-foreground">
            Este formato no se puede mostrar aquí. El archivo se leyó igual; los campos están en el formulario.
          </p>
        ) : (
          <div className="relative inline-block align-top" style={tipo === 'pdf' ? undefined : { width: `${zoom * 100}%` }}>
            {tipo === 'pdf' ? (
              <canvas ref={lienzo} role="img" aria-label={`Página ${pagina} del documento`} className="block max-w-none bg-white" />
            ) : imagenActual ? (
              <img src={imagenActual} alt={`Página ${pagina} del documento`} className="block w-full bg-white" />
            ) : null}
            {/* Decorativo: los mismos datos están en el formulario. Se puede hacer clic sobre un campo. */}
            <svg aria-hidden viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
              {codigo && (
                <polygon points={puntos(codigo.poligono)} className="fill-sky-500/15 stroke-sky-600" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              )}
              {delaPagina.map((resaltado) => {
                const activo = resaltado.clave === claveActiva
                return (
                  <polygon
                    key={resaltado.clave}
                    data-resaltado={resaltado.clave}
                    points={puntos(resaltado.posicion.poligono)}
                    className={cn(
                      'pointer-events-auto cursor-pointer',
                      ESTILO_ESTADO[resaltado.estado],
                      activo && 'fill-primary/40 stroke-primary',
                    )}
                    strokeWidth={activo ? 3 : 1.5}
                    vectorEffect="non-scaling-stroke"
                    onClick={() => alElegir?.(resaltado.clave)}
                  >
                    <title>{resaltado.etiqueta}</title>
                  </polygon>
                )
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  )
}

export const VisorDocumento = memo(VisorDocumentoBase)
