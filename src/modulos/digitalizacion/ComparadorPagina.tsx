import { useRef, useState, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'

/** Un rectángulo en proporciones de la imagen (0 a 1). */
export interface Zona {
  x: number
  y: number
  ancho: number
  alto: number
}

export interface PuntoMancha {
  x: number
  y: number
}

export type HerramientaActiva =
  | { tipo: 'recortar'; zona: Zona | null; alCambiar: (zona: Zona | null) => void }
  | { tipo: 'mancha'; punto: PuntoMancha | null; radio: number; alCambiar: (punto: PuntoMancha | null) => void }
  | null

interface Props {
  urlAntes: string
  urlDespues: string | null
  /** Qué decir en «Después» cuando todavía no hay imagen limpia. */
  sinDespues: string
  /** 1 = ajustar al ancho de cada recuadro. */
  zoom: number
  etiquetaPagina: string
  herramienta: HerramientaActiva
  /** Se llama cuando la imagen del «Después» termina de cargar. */
  onImagenCargada?: () => void
}

const limitar = (valor: number) => Math.min(1, Math.max(0, valor))

/**
 * La página original junto a como quedó. Los dos recuadros se desplazan a la vez y comparten el zoom. Sobre
 * «Después» se pueden marcar un recorte o una mancha; las posiciones van de 0 a 1 respecto a la imagen.
 */
export function ComparadorPagina({ urlAntes, urlDespues, sinDespues, zoom, etiquetaPagina, herramienta, onImagenCargada }: Props) {
  const antes = useRef<HTMLDivElement>(null)
  const despues = useRef<HTMLDivElement>(null)
  const sincronizando = useRef(false)

  /** Mueve el otro recuadro a la misma posición relativa. */
  const sincronizar = (origen: HTMLDivElement | null, destino: HTMLDivElement | null) => {
    if (!origen || !destino || sincronizando.current) return
    sincronizando.current = true
    const ancho = origen.scrollWidth - origen.clientWidth
    const alto = origen.scrollHeight - origen.clientHeight
    destino.scrollLeft = ancho > 0 ? (origen.scrollLeft / ancho) * (destino.scrollWidth - destino.clientWidth) : 0
    destino.scrollTop = alto > 0 ? (origen.scrollTop / alto) * (destino.scrollHeight - destino.clientHeight) : 0
    requestAnimationFrame(() => {
      sincronizando.current = false
    })
  }

  return (
    <div className="grid min-h-0 gap-3 md:grid-cols-2">
      <Recuadro titulo="Antes" subtitulo="Original, tal como se escaneó">
        <div
          ref={antes}
          role="region"
          tabIndex={0}
          aria-label={`Antes: ${etiquetaPagina}`}
          onScroll={() => sincronizar(antes.current, despues.current)}
          className="h-[34rem] overflow-auto rounded-md border bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <img src={urlAntes} alt={`Original de ${etiquetaPagina}`} className="block max-w-none bg-white" style={{ width: `${zoom * 100}%` }} draggable={false} />
        </div>
      </Recuadro>
      <Recuadro titulo="Después" subtitulo={herramienta ? 'Marca sobre esta imagen' : 'Como quedó tras la limpieza'}>
        <div
          ref={despues}
          role="region"
          tabIndex={0}
          aria-label={`Después: ${etiquetaPagina}`}
          onScroll={() => sincronizar(despues.current, antes.current)}
          className="h-[34rem] overflow-auto rounded-md border bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {urlDespues ? (
            <div className="relative inline-block align-top" style={{ width: `${zoom * 100}%` }}>
              <img src={urlDespues} alt={`Versión limpia de ${etiquetaPagina}`} className="block w-full max-w-none bg-white" draggable={false} onLoad={onImagenCargada} />
              {herramienta && <Superposicion herramienta={herramienta} />}
            </div>
          ) : (
            <p className="p-6 text-sm text-muted-foreground">{sinDespues}</p>
          )}
        </div>
      </Recuadro>
    </div>
  )
}

function Recuadro({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 space-y-1.5">
      <h2 className="text-sm font-medium">
        {titulo} <span className="font-normal text-muted-foreground">· {subtitulo}</span>
      </h2>
      {children}
    </section>
  )
}

/** Capa transparente sobre la imagen: arrastrar para marcar un recorte, o un clic para marcar una mancha. */
function Superposicion({ herramienta }: { herramienta: NonNullable<HerramientaActiva> }) {
  const capa = useRef<HTMLDivElement>(null)
  const [inicio, setInicio] = useState<{ x: number; y: number } | null>(null)

  const posicion = (e: PointerEvent) => {
    const caja = capa.current?.getBoundingClientRect()
    if (!caja) return { x: 0, y: 0 }
    return { x: limitar((e.clientX - caja.left) / caja.width), y: limitar((e.clientY - caja.top) / caja.height) }
  }

  const abrir = (e: PointerEvent) => {
    const p = posicion(e)
    if (herramienta.tipo === 'mancha') return herramienta.alCambiar(p)
    capa.current?.setPointerCapture(e.pointerId)
    setInicio(p)
    herramienta.alCambiar({ x: p.x, y: p.y, ancho: 0, alto: 0 })
  }
  const mover = (e: PointerEvent) => {
    if (herramienta.tipo !== 'recortar' || !inicio) return
    const p = posicion(e)
    herramienta.alCambiar({ x: Math.min(inicio.x, p.x), y: Math.min(inicio.y, p.y), ancho: Math.abs(p.x - inicio.x), alto: Math.abs(p.y - inicio.y) })
  }
  const soltar = () => setInicio(null)

  return (
    <div
      ref={capa}
      data-herramienta={herramienta.tipo}
      className={cn('absolute inset-0 touch-none', herramienta.tipo === 'recortar' ? 'cursor-crosshair' : 'cursor-cell')}
      onPointerDown={abrir}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
      aria-hidden
    >
      {herramienta.tipo === 'recortar' && herramienta.zona && (
        <div
          data-zona="recorte"
          className="absolute border-2 border-primary bg-primary/10"
          style={{
            left: `${herramienta.zona.x * 100}%`,
            top: `${herramienta.zona.y * 100}%`,
            width: `${herramienta.zona.ancho * 100}%`,
            height: `${herramienta.zona.alto * 100}%`,
          }}
        />
      )}
      {herramienta.tipo === 'mancha' && herramienta.punto && (
        <div
          data-zona="mancha"
          className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/15"
          style={{ left: `${herramienta.punto.x * 100}%`, top: `${herramienta.punto.y * 100}%`, width: `${herramienta.radio * 200}%`, aspectRatio: '1' }}
        />
      )}
    </div>
  )
}
