import type { Id } from '@/modelo'
import {
  ErrorOcr,
  type CampoPropuesto,
  type OcrService,
  type OpcionesOcr,
  type ResultadoOcr,
} from './contrato'

export interface EjemploOcr {
  id: Id
  tipoDocumentalId: Id
  campos: CampoPropuesto[]
}

const TIPOS_ACEPTADOS = ['application/pdf', 'image/png', 'image/jpeg', 'image/tiff']
const TAMANO_MAXIMO_BYTES = 50 * 1024 * 1024

/**
 * No lee el archivo: devuelve un ejemplo fijo elegido por el nombre, de modo que
 * el mismo archivo da siempre el mismo resultado. Valida formato y tamaño para
 * que las pantallas ya manejen los errores que dará el servicio real.
 */
export class OcrSimulado implements OcrService {
  private readonly ejemplos: EjemploOcr[]
  private readonly demoraMs: number

  constructor(ejemplos: EjemploOcr[], demoraMs = 900) {
    if (ejemplos.length === 0) throw new Error('OcrSimulado necesita al menos un ejemplo')
    this.ejemplos = ejemplos
    this.demoraMs = demoraMs
  }

  async analizar(archivo: File, opciones: OpcionesOcr = {}): Promise<ResultadoOcr> {
    if (!TIPOS_ACEPTADOS.includes(archivo.type)) {
      throw new ErrorOcr('formato_no_soportado', 'Este formato no se puede leer. Sube un PDF o una imagen PNG, JPG o TIFF.')
    }
    if (archivo.size > TAMANO_MAXIMO_BYTES) {
      throw new ErrorOcr('archivo_muy_grande', 'El archivo pesa más de 50 MB. Sube una versión más liviana.')
    }

    await esperar(this.demoraMs, opciones.signal)

    const ejemplo = this.elegirEjemplo(archivo.name, opciones.tipoDocumentalId)
    return {
      nombreArchivo: archivo.name,
      tipoDocumentalId: ejemplo.tipoDocumentalId,
      campos: ejemplo.campos.map((campo) => ({ ...campo })),
      motor: 'Simulado (datos de ejemplo)',
      simulado: true,
    }
  }

  private elegirEjemplo(nombreArchivo: string, tipoDocumentalId?: Id): EjemploOcr {
    const delTipo = this.ejemplos.filter((ejemplo) => ejemplo.tipoDocumentalId === tipoDocumentalId)
    const candidatos = delTipo.length > 0 ? delTipo : this.ejemplos
    const indice = sumarCaracteres(nombreArchivo) % candidatos.length
    return candidatos[indice] as EjemploOcr
  }
}

function sumarCaracteres(texto: string): number {
  return [...texto].reduce((suma, letra) => suma + letra.charCodeAt(0), 0)
}

function esperar(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancelar = () => {
      clearTimeout(temporizador)
      reject(new ErrorOcr('cancelado', 'Se canceló la lectura del documento.'))
    }
    const temporizador = setTimeout(() => {
      signal?.removeEventListener('abort', cancelar)
      resolve()
    }, ms)
    if (signal?.aborted) cancelar()
    else signal?.addEventListener('abort', cancelar, { once: true })
  })
}
