import { Download, Eye, Files, FileText, FileUp, ScanText, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { ConPdf } from '@/components/comunes/ConPdf'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatearFechaHora } from '@/lib/fechas'
import { codigoParaElPdf, pdfEsDelDocumento, type Documento } from '@/modelo'
import { ErrorServicio } from '@/servicios/errores'
import { useActor } from '@/sesion/sesion'
import { eliminarPdfDeEsteComputador, guardarPdfEnEsteComputador, obtenerPdfDeEsteComputador } from './pdfEnEsteComputador'
import { contarPaginasDelPdf, motivoDeRechazo } from './cargaDePdf'
import { lecturaEnCurso, leerTextoDelPdf } from './leerTextoDelPdf'
import { PanelDeTranscripcion } from './PanelDeTranscripcion'

/** Los PDF que se cargaron en esta sesión, para poder verlos: en la demostración no hay un servidor donde guardarlos. */
const VISTAS_EN_ESTA_SESION = new Map<string, string>()

interface Resultado {
  nombre: string
  /** `null`: se cargó. */
  motivo: string | null
  /** El documento al que fue, si se cargó. */
  documentoId?: string
}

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
  /** Los documentos de la solicitud que hoy admiten PDF: contra sus códigos se reparte la carga masiva. */
  documentosQueAdmiten: readonly Documento[]
  /** Todos los documentos de la solicitud, para ver el PDF de cada uno. */
  documentos: readonly Documento[]
  alElegir: (documentoId: string) => void
  /** Quita el PDF de un documento; si no se puede, falla con el motivo. */
  alQuitar: (documento: Documento) => Promise<void>
  /** Guarda el PDF de un documento; si no se puede, falla con el motivo. */
  alCargar: (documento: Documento, archivo: File, paginas: number | null) => Promise<Documento>
  /** Ya se guardó el texto de un PDF: hay que volver a leer los documentos. */
  alTranscribir: () => void
}

/** La pestaña «Imagen»: el PDF del documento. Se carga en Digitalización y solo admite PDF. */
export function PanelImagenDelDocumento({ documento, responsable, enDigitalizacion, puedeCargar, nombreDeQuien, documentosQueAdmiten, documentos, alElegir, alCargar, alQuitar, alTranscribir }: Props) {
  const actor = useActor()
  const [verTexto, setVerTexto] = useState(false)
  // Por qué no se pudo leer cada PDF (por documento).
  const [sinTexto, setSinTexto] = useState<Readonly<Record<string, string>>>({})
  const entrada = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [resultados, setResultados] = useState<Resultado[]>([])
  const entradaMasiva = useRef<HTMLInputElement>(null)
  const pdf = documento.pdf ?? null
  const vista = VISTAS_EN_ESTA_SESION.get(documento.id)
  const [, setRecuperado] = useState(0)
  const [porQuitar, setPorQuitar] = useState<Documento | null>(null)
  // Documentos que figuran con PDF, pero cuyo archivo no está guardado en este computador.
  const [sinArchivo, setSinArchivo] = useState<ReadonlySet<string>>(new Set())

  async function quitar(destino: Documento) {
    setCargando(true)
    try {
      await alQuitar(destino)
      const url = VISTAS_EN_ESTA_SESION.get(destino.id)
      if (url) URL.revokeObjectURL(url)
      VISTAS_EN_ESTA_SESION.delete(destino.id)
      await eliminarPdfDeEsteComputador(destino.id).catch(() => {})
      toast.success(`PDF de ${codigoParaElPdf(destino)} quitado.`)
      setPorQuitar(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo quitar el PDF.')
    } finally {
      setCargando(false)
    }
  }

  // Si el PDF se cargó antes (otra visita, o la página se actualizó), se recupera de este computador.
  useEffect(() => {
    if (!documento.pdf || VISTAS_EN_ESTA_SESION.has(documento.id)) return
    let vigente = true
    void obtenerPdfDeEsteComputador(documento.id, documento.pdf)
      .then((archivo) => {
        if (!vigente) return
        if (!archivo) return setSinArchivo((antes) => new Set(antes).add(documento.id))
        VISTAS_EN_ESTA_SESION.set(documento.id, URL.createObjectURL(archivo))
        setRecuperado((n) => n + 1)
      })
      .catch(() => {
        if (vigente) setSinArchivo((antes) => new Set(antes).add(documento.id))
      })
    return () => {
      vigente = false
    }
  }, [documento.id, documento.pdf])

  /** El texto se lee aparte: cargar el PDF no espera al OCR. */
  function leerTexto(destino: Documento, archivo: File) {
    setSinTexto(({ [destino.id]: _anterior, ...resto }) => resto)
    leerTextoDelPdf(destino, archivo, actor)
      .then((leido) => {
        if (leido) return alTranscribir()
        setSinTexto((antes) => ({ ...antes, [destino.id]: 'No se pudo leer el texto: el PDF es una imagen y el OCR no está encendido, o no se distingue ninguna letra.' }))
      })
      .catch((e) => setSinTexto((antes) => ({ ...antes, [destino.id]: e instanceof ErrorServicio ? e.message : 'No se pudo leer el texto. Vuelve a intentarlo.' })))
  }

  async function leerElGuardado() {
    if (!vista || !documento.pdf) return
    const contenido = await (await fetch(vista)).blob()
    leerTexto(documento, new File([contenido], documento.pdf.nombre, { type: 'application/pdf' }))
  }

  /** Abrir la transcripción de un PDF que todavía no se leyó la pide de una vez. */
  function alternarTexto() {
    setVerTexto(!verTexto)
    if (!verTexto && pdf && !pdf.transcripcion && !sinTexto[documento.id]) void leerElGuardado()
  }

  async function subir(destino: Documento, archivo: File) {
    const cargado = await alCargar(destino, archivo, await contarPaginasDelPdf(archivo))
    leerTexto(cargado, archivo)
    const anterior = VISTAS_EN_ESTA_SESION.get(destino.id)
    if (anterior) URL.revokeObjectURL(anterior)
    VISTAS_EN_ESTA_SESION.set(destino.id, URL.createObjectURL(archivo))
    // Si no se puede conservar, igual queda cargado y visible en esta sesión.
    await guardarPdfEnEsteComputador(destino.id, archivo).catch(() => {})
  }

  /** El PDF del documento abierto: tiene que llamarse como su código. */
  async function recibir(archivo: File) {
    const motivo =
      motivoDeRechazo(archivo) ??
      (pdfEsDelDocumento(archivo.name, documento) ? null : `${archivo.name} rechazado: el PDF debe llamarse ${codigoParaElPdf(documento)}.pdf, como el código del documento.`)
    if (motivo) return void toast.error(motivo)
    setCargando(true)
    try {
      await subir(documento, archivo)
      toast.success(`PDF cargado: ${archivo.name}.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cargar el PDF.')
    } finally {
      setCargando(false)
    }
  }

  /** Carga masiva: cada PDF va al documento de la solicitud cuyo código es su nombre; el que no coincide se rechaza. */
  async function recibirVarios(archivos: readonly File[]) {
    setCargando(true)
    const hechos: Resultado[] = []
    for (const archivo of archivos) {
      const destino = documentosQueAdmiten.find((d) => pdfEsDelDocumento(archivo.name, d))
      let motivo = motivoDeRechazo(archivo) ?? (destino ? null : 'Su nombre no es el código de ningún documento de esta solicitud que admita PDF.')
      if (!motivo && destino) {
        try {
          await subir(destino, archivo)
        } catch (e) {
          motivo = e instanceof Error ? e.message : 'No se pudo cargar.'
        }
      }
      hechos.push({ nombre: archivo.name, motivo, ...(motivo ? {} : { documentoId: destino!.id }) })
    }
    setResultados(hechos)
    setCargando(false)
  }

  /** Uno solo va al documento abierto; varios a la vez se reparten por su nombre. */
  function elegidos(lista: FileList | null, masiva: boolean) {
    const archivos = [...(lista ?? [])]
    if (entrada.current) entrada.current.value = ''
    if (entradaMasiva.current) entradaMasiva.current.value = ''
    if (archivos.length === 0) return
    setResultados([])
    if (masiva || archivos.length > 1) void recibirVarios(archivos)
    else void recibir(archivos[0]!)
  }

  function soltar(evento: DragEvent) {
    evento.preventDefault()
    setArrastrando(false)
    if (puedeCargar) elegidos(evento.dataTransfer.files, false)
  }

  const faltaElArchivo = Boolean(pdf) && !vista && sinArchivo.has(documento.id)
  const aceptados = resultados.filter((r) => !r.motivo)
  const rechazados = resultados.filter((r) => r.motivo)

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[16rem_1fr]">
    <nav className="overflow-hidden rounded-xl border bg-card" aria-label="PDF de cada documento">
      <p className="border-b bg-muted/40 px-3 py-2 text-xs font-semibold">
        Documentos · {documentos.filter((d) => d.pdf).length} de {documentos.length} con PDF
      </p>
      <ul className="max-h-[70vh] divide-y overflow-y-auto">
        {documentos.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-current={d.id === documento.id ? 'true' : undefined}
              onClick={() => alElegir(d.id)}
              className={`flex w-full items-start gap-2 border-l-4 px-3 py-2 text-left ${d.id === documento.id ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-muted/60'}`}
            >
              <FileText className={`mt-0.5 size-4 shrink-0 ${d.pdf ? 'text-primary' : 'text-muted-foreground/50'}`} aria-hidden />
              <span className="min-w-0">
                <span className="block font-mono text-xs font-semibold text-primary">
                  {codigoParaElPdf(d)}
                  {d.pdf && <ConPdf />}
                </span>
                <span className="block truncate text-xs">{d.titulo}</span>
                <span className={`block text-[11px] ${d.pdf ? 'text-emerald-700' : 'text-muted-foreground'}`}>{d.pdf ? 'PDF cargado' : 'Sin PDF'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
    <section className="min-w-0 overflow-hidden rounded-xl border bg-card" aria-label="Imagen del documento">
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
        <div className="flex flex-wrap items-center gap-2">
        {pdf && (
          <Button type="button" variant="outline" size="sm" aria-pressed={verTexto} className={verTexto ? 'border-primary bg-primary/10 text-primary hover:text-primary' : ''} onClick={alternarTexto}>
            <ScanText aria-hidden />
            Transcripción
          </Button>
        )}
        {pdf && puedeCargar && (
          <Button type="button" variant="outline" size="sm" onClick={() => entrada.current?.click()} disabled={cargando}>
            <FileUp aria-hidden />
            Reemplazar PDF
          </Button>
        )}
        {pdf && puedeCargar && (
          <Button type="button" variant="outline" size="sm" className="border-destructive text-destructive hover:text-destructive" onClick={() => setPorQuitar(documento)} disabled={cargando}>
            <Trash2 aria-hidden />
            Quitar PDF
          </Button>
        )}
        {vista ? (
          <Button asChild variant="outline" size="sm">
            <a href={vista} download={pdf?.nombre ?? 'documento.pdf'}>
              <Download aria-hidden />
              Descargar PDF
            </a>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled title={pdf ? 'El archivo no está guardado en este computador.' : 'Todavía no hay PDF.'}>
            <Download aria-hidden />
            Descargar PDF
          </Button>
        )}
        </div>
      </div>

      <div className={`bg-muted/60 p-4 ${pdf && verTexto ? 'grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
        <div className="min-w-0">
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
            className={`rounded-xl border bg-card text-center ${vista ? 'mx-auto mt-4 max-w-xl p-6' : 'flex min-h-[65vh] flex-col items-center justify-center p-10'}`}
          >
            <FileUp className={`mx-auto text-primary ${vista ? 'size-8' : 'size-16'}`} aria-hidden />
            <p className={`mt-3 font-medium ${vista ? '' : 'text-xl'}`}>{faltaElArchivo ? 'El archivo no está guardado en este computador' : pdf ? 'Ya hay un PDF cargado' : 'Aquí se visualizará el documento PDF una vez cargado'}</p>
            {faltaElArchivo && (
              <p className="mt-1 text-sm text-muted-foreground">
                Quedó anotado su nombre, pero no el archivo. {puedeCargar ? 'Cárgalo otra vez con «Reemplazar documento PDF» para verlo.' : 'Para verlo, quien digitaliza lo tiene que cargar otra vez.'}
              </p>
            )}
            {puedeCargar ? (
              <div className={`mt-4 rounded-lg border border-dashed p-4 ${arrastrando ? 'border-primary bg-primary/5' : ''}`}>
                <input ref={entrada} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Cargar documento PDF" onChange={(e) => elegidos(e.target.files, false)} />
                <input ref={entradaMasiva} type="file" multiple accept="application/pdf,.pdf" className="sr-only" aria-label="Cargar varios documentos PDF" onChange={(e) => elegidos(e.target.files, true)} />
                <Button type="button" onClick={() => entrada.current?.click()} disabled={cargando}>
                  <FileUp aria-hidden />
                  {cargando ? 'Cargando…' : pdf ? 'Reemplazar documento PDF' : 'Cargar documento PDF'}
                </Button>
                <Button type="button" variant="outline" className="ml-2" onClick={() => entradaMasiva.current?.click()} disabled={cargando}>
                  <Files aria-hidden />
                  Carga masiva
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">O arrastre y suelte aquí · Solo .pdf</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  El nombre debe ser el código del documento: este es <span className="font-mono font-semibold text-foreground">{codigoParaElPdf(documento)}.pdf</span>
                </p>
              </div>
            ) : (
              <p className={`mt-3 text-muted-foreground ${vista ? 'text-xs' : 'text-sm'}`}>{enDigitalizacion ? 'Solo quien digitaliza esta solicitud, o el Supervisor, puede cargar el PDF.' : 'El PDF se carga cuando el documento llega a Digitalización.'}</p>
            )}
          </div>
        )}
        </div>
        {pdf && verTexto && (
          <PanelDeTranscripcion
            key={documento.id}
            transcripcion={pdf.transcripcion}
            leyendo={Boolean(lecturaEnCurso(documento))}
            motivo={faltaElArchivo ? 'El archivo no está guardado en este computador, así que no se puede leer.' : (sinTexto[documento.id] ?? null)}
            alReintentar={vista ? () => void leerElGuardado() : null}
          />
        )}
      </div>
    </section>

    {porQuitar && (
      <Dialog open onOpenChange={(abierto) => !abierto && !cargando && setPorQuitar(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>¿Quitar el PDF?</DialogTitle>
            <DialogDescription>
              Se quita {porQuitar.pdf?.nombre} de {codigoParaElPdf(porQuitar)}. El documento y sus datos no se borran, y puedes cargar el PDF correcto después.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPorQuitar(null)} disabled={cargando}>
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={() => void quitar(porQuitar)} disabled={cargando}>
              Quitar PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}

    {resultados.length > 0 && (
      <Dialog open onOpenChange={(abierto) => !abierto && setResultados([])}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Resultado de la carga</DialogTitle>
            <DialogDescription>
              {aceptados.length} {aceptados.length === 1 ? 'aceptado' : 'aceptados'} · {rechazados.length} {rechazados.length === 1 ? 'rechazado' : 'rechazados'}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 space-y-4 overflow-y-auto">
            {aceptados.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold text-emerald-700">Aceptados ({aceptados.length})</h3>
                <ul className="mt-1 divide-y rounded-lg border">
                  {aceptados.map((r, i) => (
                    <li key={`${r.nombre}-${i}`} className="flex items-center justify-between gap-3 px-3 py-1.5">
                      <span className="min-w-0 font-mono text-xs break-all">✓ {r.nombre}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setResultados([])
                          alElegir(r.documentoId!)
                        }}
                      >
                        <Eye aria-hidden />
                        Ver
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {rechazados.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold text-destructive">Rechazados ({rechazados.length})</h3>
                <ul className="mt-1 divide-y rounded-lg border">
                  {rechazados.map((r, i) => (
                    <li key={`${r.nombre}-${i}`} className="px-3 py-1.5">
                      <span className="block font-mono text-xs break-all">✕ {r.nombre}</span>
                      <span className="block text-xs text-muted-foreground">{r.motivo}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setResultados([])}>
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    </div>
  )
}
