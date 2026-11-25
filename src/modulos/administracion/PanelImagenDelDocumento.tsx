import { Download, FileText, FileUp } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatearFechaHora } from '@/lib/fechas'
import type { Documento } from '@/modelo'

const MAXIMO_BYTES = 100 * 1024 * 1024

/** Los PDF que se cargaron en esta sesión, para poder verlos: en la demostración no hay un servidor donde guardarlos. */
const VISTAS_EN_ESTA_SESION = new Map<string, string>()

/** Cuenta las páginas de un PDF leyendo su estructura; `null` si no se puede saber. */
export async function contarPaginasDelPdf(archivo: File): Promise<number | null> {
  try {
    const texto = new TextDecoder('latin1').decode(await archivo.arrayBuffer())
    const paginas = texto.match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0
    return paginas > 0 ? paginas : null
  } catch {
    return null
  }
}

const esPdf = (archivo: File) => archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)

function tamanoLegible(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

interface Props {
  documento: Documento
  /** Quién digitaliza, para el encabezado. */
  responsable: string
  /** ¿La solicitud está en Digitalización? Antes de eso, la pestaña está bloqueada. */
  enDigitalizacion: boolean
  /** Quien digitaliza (o el Supervisor) puede cargar o reemplazar el PDF. */
  puedeCargar: boolean
  nombreDeQuien: (usuarioId: string) => string
  alCargar: (archivo: File, paginas: number | null) => Promise<void>
}

/** La pestaña «Imagen»: el PDF del documento. Se carga en Digitalización y solo admite PDF. */
export function PanelImagenDelDocumento({ documento, responsable, enDigitalizacion, puedeCargar, nombreDeQuien, alCargar }: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [cargando, setCargando] = useState(false)
  const pdf = documento.pdf ?? null
  const vista = VISTAS_EN_ESTA_SESION.get(documento.id)

  async function recibir(archivos: FileList | null) {
    const archivo = archivos?.[0]
    if (!archivo) return
    if (!esPdf(archivo)) {
      toast.error('Solo se admiten archivos PDF.')
      return
    }
    if (archivo.size === 0) {
      toast.error('El archivo está vacío.')
      return
    }
    if (archivo.size > MAXIMO_BYTES) {
      toast.error('El PDF pesa más de 100 MB: usa uno más liviano.')
      return
    }
    setCargando(true)
    try {
      await alCargar(archivo, await contarPaginasDelPdf(archivo))
      const anterior = VISTAS_EN_ESTA_SESION.get(documento.id)
      if (anterior) URL.revokeObjectURL(anterior)
      VISTAS_EN_ESTA_SESION.set(documento.id, URL.createObjectURL(archivo))
    } finally {
      setCargando(false)
      if (entrada.current) entrada.current.value = ''
    }
  }

  function soltar(evento: DragEvent) {
    evento.preventDefault()
    setArrastrando(false)
    if (puedeCargar) void recibir(evento.dataTransfer.files)
  }

  return (
    <section className="overflow-hidden rounded-xl border bg-card" aria-label="Imagen del documento">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-sm">
        <div className="flex items-center gap-3">
          <FileText className="size-5 text-muted-foreground" aria-hidden />
          <div>
            <p className="font-medium">{pdf ? pdf.nombre : 'Sin archivo PDF cargado'}</p>
            <p className="text-xs text-muted-foreground">
              {pdf
                ? `${pdf.paginas ? `${pdf.paginas} ${pdf.paginas === 1 ? 'página' : 'páginas'} · ` : ''}${tamanoLegible(pdf.tamano)} · Cargado por ${nombreDeQuien(pdf.subidoPorId)} el ${formatearFechaHora(pdf.fecha)}`
                : `Pendiente de carga en Digitalización · Responsable: ${responsable}`}
            </p>
          </div>
        </div>
        {vista ? (
          <Button asChild variant="outline" size="sm">
            <a href={vista} download={pdf?.nombre ?? 'documento.pdf'}>
              <Download aria-hidden />
              Descargar PDF
            </a>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled title={pdf ? 'En esta demostración el archivo solo se puede ver mientras la sesión sigue abierta.' : 'Todavía no hay PDF.'}>
            <Download aria-hidden />
            Descargar PDF
          </Button>
        )}
      </div>

      <div className="bg-muted/60 p-4">
        {vista ? (
          <iframe src={vista} title={`PDF de ${documento.codigoDocumento ?? documento.codigoBarras}`} className="h-[65vh] w-full rounded-md border bg-white" />
        ) : null}
        {(!vista || puedeCargar) && (
          <div
            onDragOver={(e) => {
              e.preventDefault()
              if (puedeCargar) setArrastrando(true)
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={soltar}
            className={`mx-auto mt-0 max-w-xl rounded-xl border bg-card p-6 text-center ${vista ? 'mt-4' : ''}`}
          >
            <FileUp className="mx-auto size-8 text-primary" aria-hidden />
            <p className="mt-3 font-medium">{pdf ? 'Ya hay un PDF cargado' : 'Aquí se visualizará el documento PDF una vez cargado'}</p>
            {puedeCargar ? (
              <div className={`mt-4 rounded-lg border border-dashed p-4 ${arrastrando ? 'border-primary bg-primary/5' : ''}`}>
                <input ref={entrada} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Cargar documento PDF" onChange={(e) => void recibir(e.target.files)} />
                <Button type="button" onClick={() => entrada.current?.click()} disabled={cargando}>
                  <FileUp aria-hidden />
                  {cargando ? 'Cargando…' : pdf ? 'Reemplazar documento PDF' : 'Cargar documento PDF'}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">O arrastre y suelte el archivo aquí · Formato admitido: .pdf</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">{enDigitalizacion ? 'Solo quien digitaliza esta solicitud, o el Supervisor, puede cargar el PDF.' : 'El PDF se carga cuando el documento llega a Digitalización.'}</p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
