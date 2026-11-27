import { FileUp, Paperclip, RefreshCw, ScanLine, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { AvisoOcr } from '@/components/comunes/AvisoOcr'
import { MensajeError } from '@/components/comunes/MensajeError'
import { VisorDocumento, type Resaltado } from '@/components/comunes/VisorDocumento'
import { Button } from '@/components/ui/button'
import { tipoDeArchivo } from '@/lib/pdf'
import { cn } from '@/lib/utils'
import type { Id, Proveedor } from '@/modelo'
import type { ResultadoOcr } from '@/servicios'
import type { ResultadoSugerencias, Sugerencia } from '../documentos/sugerencias'
import { useLecturaOcr } from '../documentos/useLecturaOcr'

/** Lo que el formulario hizo con una lectura: qué campos llenó y cuáles no pudo. */
export interface LecturaAplicada {
  sugerencias: ResultadoSugerencias['porClave']
  sinAplicar: ResultadoSugerencias['sinAplicar']
  /** El nombre de cada campo, para decir cuáles revisar. */
  etiquetas: Record<string, string>
}

interface Props {
  archivo: File | null
  alElegirArchivo: (archivo: File) => void
  /** El tipo que eligió la persona: manda. Sin elegir, vale el que reconozca la lectura. */
  tipoElegido: Id | null
  proveedores: readonly Proveedor[]
  /** Llena el formulario con lo leído. */
  alLeer: (resultado: ResultadoOcr) => LecturaAplicada
  deshabilitado?: boolean
}

const MAXIMO_BYTES = 50 * 1024 * 1024

/**
 * La parte de lectura OCR de «Nuevo documento»: se sube el archivo escaneado, se ven sus páginas y los campos que se
 * reconocen quedan en el formulario de abajo para validarlos. Todo ocurre en el computador.
 */
export function LectorOcrDelDocumento({ archivo, alElegirArchivo, tipoElegido, proveedores, alLeer, deshabilitado }: Props) {
  const lectura = useLecturaOcr()
  const entrada = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [leido, setLeido] = useState<{ resultado: ResultadoOcr; aplicada: LecturaAplicada } | null>(null)
  const [paginaPedida, setPaginaPedida] = useState<{ pagina: number; vez: number } | null>(null)
  const [campoActivo, setCampoActivo] = useState<string | null>(null)
  // La lectura tarda: se aplica con el formulario como esté al terminar, no como estaba al empezar.
  const aplicar = useRef(alLeer)
  aplicar.current = alLeer

  // Otro archivo (o ninguno): lo leído antes ya no corresponde.
  const leyendo = useRef<File | null>(null)
  useEffect(() => {
    if (leyendo.current === archivo) return
    leyendo.current = null
    setLeido(null)
    lectura.reiniciar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [archivo])

  const leer = useCallback(
    async (nuevo: File) => {
      leyendo.current = nuevo
      setLeido(null)
      const terminada = await lectura.leer(nuevo, {
        ...(tipoElegido ? { tipoDocumentalId: tipoElegido } : {}),
        incluirImagenes: tipoDeArchivo(nuevo) === 'otro',
        listas: { proveedores: proveedores.map((p) => p.empresa) },
      })
      if (terminada) setLeido({ resultado: terminada.resultado, aplicada: aplicar.current(terminada.resultado) })
    },
    [lectura, tipoElegido, proveedores],
  )

  function elegir(nuevo: File | null | undefined) {
    if (!nuevo || deshabilitado) return
    if (!/\.(pdf|png|jpe?g|tiff?)$/i.test(nuevo.name)) return void toast.error('El archivo debe ser PDF, PNG, JPG o TIFF.')
    if (nuevo.size > MAXIMO_BYTES) return void toast.error('El archivo pesa más de 50 MB.')
    leyendo.current = nuevo
    alElegirArchivo(nuevo)
    void leer(nuevo)
  }

  const soltar = (evento: DragEvent) => {
    evento.preventDefault()
    setArrastrando(false)
    elegir(evento.dataTransfer.files[0])
  }

  const sugerencias = useMemo(() => Object.values(leido?.aplicada.sugerencias ?? {}).filter((s): s is Sugerencia => Boolean(s)), [leido])
  const porRevisar = sugerencias.filter((s) => s.nivel === 'revisar')
  const resaltados = useMemo<Resaltado[]>(
    () =>
      sugerencias.flatMap((s) =>
        s.posicion ? [{ clave: s.clave, etiqueta: leido?.aplicada.etiquetas[s.clave] ?? s.clave, posicion: s.posicion, estado: s.nivel === 'revisar' ? ('revisar' as const) : ('confiable' as const) }] : [],
      ),
    [sugerencias, leido],
  )

  function irAlCampo(clave: string) {
    setCampoActivo(clave)
    const posicion = leido?.aplicada.sugerencias[clave as Sugerencia['clave']]?.posicion
    if (posicion) setPaginaPedida((anterior) => ({ pagina: posicion.pagina, vez: (anterior?.vez ?? 0) + 1 }))
    const campo = document.getElementById(`campo-${clave}`)
    campo?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    campo?.focus({ preventScroll: true })
  }

  const { estado } = lectura

  return (
    <section
      aria-label="Documento escaneado"
      className={cn('space-y-4 rounded-xl border bg-card p-6', arrastrando && 'border-primary ring-2 ring-primary/30')}
      onDragOver={(e) => {
        e.preventDefault()
        setArrastrando(true)
      }}
      onDragLeave={() => setArrastrando(false)}
      onDrop={soltar}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ScanLine className="size-4 text-primary" aria-hidden />
            Documento escaneado — lectura OCR
          </h2>
          <p className="truncate text-sm text-muted-foreground">{archivo ? archivo.name : 'Sube el archivo y el sistema propone los campos para que los valides.'}</p>
        </div>
        <input
          ref={entrada}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
          className="sr-only"
          aria-label="Adjuntar archivo escaneado"
          onChange={(e) => {
            elegir(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <div className="flex flex-wrap gap-2">
          {archivo && estado.fase !== 'leyendo' && (
            <Button type="button" variant="ghost" onClick={() => void leer(archivo)} disabled={deshabilitado}>
              <RefreshCw aria-hidden />
              Leer de nuevo
            </Button>
          )}
          <Button type="button" variant={archivo ? 'outline' : 'default'} onClick={() => entrada.current?.click()} disabled={deshabilitado}>
            <Paperclip aria-hidden />
            {archivo ? 'Cambiar archivo' : 'Subir documento'}
          </Button>
        </div>
      </div>

      {estado.fase === 'leyendo' && (
        <div role="status" className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
          <RefreshCw className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
          <span className="min-w-0 flex-1">Leyendo el documento… {estado.segundos} s. Cada página puede tardar varios segundos.</span>
          <Button type="button" variant="outline" size="sm" onClick={lectura.cancelar}>
            Cancelar
          </Button>
        </div>
      )}
      {estado.fase === 'error' && (
        <MensajeError error={estado.error}>
          <p className="text-sm text-muted-foreground">No pasa nada: puedes llenar los campos a mano.</p>
        </MensajeError>
      )}
      {leido && (
        <div className="space-y-2">
          {leido.resultado.aviso ? (
            <AvisoOcr mensaje={leido.resultado.aviso} />
          ) : (
            leido.resultado.simulado && <AvisoOcr mensaje="Lectura simulada: estos campos son datos de ejemplo, no se leyeron del archivo." />
          )}
          <p role="status" className="text-sm font-medium">
            {sugerencias.length === 0 ? 'No se propuso ningún campo: llénalos a mano.' : `${sugerencias.length} ${sugerencias.length === 1 ? 'campo llenado' : 'campos llenados'} con lo leído. Revísalos abajo.`}
          </p>
          {porRevisar.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              <span>Míralos con atención:</span>
              {porRevisar.map((s) => (
                <Button key={s.clave} type="button" size="xs" variant="outline" className="bg-white" onClick={() => irAlCampo(s.clave)}>
                  {leido.aplicada.etiquetas[s.clave] ?? s.clave}
                </Button>
              ))}
            </div>
          )}
          {leido.aplicada.sinAplicar.map((s) => (
            <p key={s.etiqueta} className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{s.etiqueta}:</span> se leyó «{s.leido}». {s.motivo}
            </p>
          ))}
        </div>
      )}

      <VisorDocumento
        archivo={archivo}
        vistasPrevias={leido?.resultado.paginas.map((p) => p.imagen)}
        resaltados={resaltados}
        codigoBarras={leido?.resultado.codigoBarras?.posicion ?? null}
        claveActiva={campoActivo}
        alElegir={irAlCampo}
        paginaPedida={paginaPedida}
        className={archivo ? 'h-[36rem]' : 'h-48'}
        vacio={
          <div className="space-y-2 text-sm text-muted-foreground">
            <FileUp className="mx-auto size-8 text-primary" aria-hidden />
            <p>
              Arrastra aquí el archivo escaneado o usa <span className="font-medium text-foreground">Subir documento</span>.
            </p>
            <p>PDF o imagen PNG, JPG o TIFF, hasta 50 MB.</p>
          </div>
        }
      />
    </section>
  )
}
