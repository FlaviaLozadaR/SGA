import {
  CODIGOS_ERROR_OCR,
  ErrorOcr,
  type CodigoErrorOcr,
  type EstadoOcr,
  type OcrService,
  type OpcionesOcr,
  type ResultadoOcr,
} from './contrato'

export const URL_OCR_POR_DEFECTO = 'http://127.0.0.1:8765'

/** Un PDF largo tarda varios segundos por página. */
const TIEMPO_MAXIMO_LECTURA_MS = 5 * 60 * 1000
const TIEMPO_MAXIMO_SALUD_MS = 2500

const MENSAJE_SIN_SERVICIO = 'El servicio de OCR no está activo. Inícialo con «npm run dev:todo».'

interface OpcionesOcrReal {
  url?: string
  /** Se puede reemplazar en las pruebas. */
  fetch?: typeof globalThis.fetch
  tiempoMaximoMs?: number
}

/** Cliente del servicio local de OCR (`servicio-ocr/`). Ningún documento sale de este computador. */
export class OcrReal implements OcrService {
  private readonly url: string
  private readonly pedir: typeof globalThis.fetch
  private readonly tiempoMaximoMs: number

  constructor({ url = URL_OCR_POR_DEFECTO, fetch: pedir, tiempoMaximoMs = TIEMPO_MAXIMO_LECTURA_MS }: OpcionesOcrReal = {}) {
    this.url = url.replace(/\/$/, '')
    this.pedir = pedir ?? ((...argumentos) => globalThis.fetch(...argumentos))
    this.tiempoMaximoMs = tiempoMaximoMs
  }

  async analizar(archivo: File, opciones: OpcionesOcr = {}): Promise<ResultadoOcr> {
    const formulario = new FormData()
    formulario.append('archivo', archivo, archivo.name)
    if (opciones.tipoDocumentalId) formulario.append('tipoDocumentalId', opciones.tipoDocumentalId)
    if (opciones.incluirImagenes) formulario.append('incluirImagenes', 'true')
    if (opciones.listas) formulario.append('listas', JSON.stringify(opciones.listas))

    const limite = AbortSignal.timeout(this.tiempoMaximoMs)
    const senal = opciones.signal ? AbortSignal.any([opciones.signal, limite]) : limite

    let respuesta: Response
    try {
      respuesta = await this.pedir(`${this.url}/ocr`, { method: 'POST', body: formulario, signal: senal })
    } catch {
      if (opciones.signal?.aborted) throw new ErrorOcr('cancelado', 'Se canceló la lectura del documento.')
      // Sin conexión o sin respuesta a tiempo: en ambos casos, el servicio no está disponible.
      throw new ErrorOcr('servicio_no_disponible', MENSAJE_SIN_SERVICIO)
    }

    if (!respuesta.ok) throw await errorDe(respuesta)
    const cuerpo = (await respuesta.json().catch(() => null)) as Omit<ResultadoOcr, 'aviso'> | null
    if (!cuerpo || !Array.isArray(cuerpo.campos) || !Array.isArray(cuerpo.paginas)) {
      throw new ErrorOcr('error_interno', 'El servicio de OCR devolvió una respuesta que no se puede interpretar.')
    }
    return { ...cuerpo, aviso: null }
  }

  async estado(): Promise<EstadoOcr> {
    try {
      const respuesta = await this.pedir(`${this.url}/salud`, { signal: AbortSignal.timeout(TIEMPO_MAXIMO_SALUD_MS) })
      if (!respuesta.ok) return this.sinServicio()
      const salud = (await respuesta.json()) as Pick<EstadoOcr, 'motor' | 'tiposDocumentales'>
      return { modo: 'real', disponible: true, motor: salud.motor, tiposDocumentales: salud.tiposDocumentales, aviso: null }
    } catch {
      return this.sinServicio()
    }
  }

  private sinServicio(): EstadoOcr {
    return { modo: 'real', disponible: false, motor: 'Sin conexión', tiposDocumentales: [], aviso: MENSAJE_SIN_SERVICIO }
  }
}

async function errorDe(respuesta: Response): Promise<ErrorOcr> {
  const cuerpo = (await respuesta.json().catch(() => null)) as { codigo?: string; mensaje?: string } | null
  const conocido = (CODIGOS_ERROR_OCR as readonly string[]).includes(cuerpo?.codigo ?? '')
  return new ErrorOcr(
    conocido ? (cuerpo?.codigo as CodigoErrorOcr) : 'error_interno',
    cuerpo?.mensaje ?? 'El servicio de OCR tuvo un problema al leer este archivo.',
  )
}
