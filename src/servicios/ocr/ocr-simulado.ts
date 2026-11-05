import type { Id } from '@/modelo'
import {
  ErrorOcr,
  type CampoPropuesto,
  type EstadoOcr,
  type OcrService,
  type OpcionesOcr,
  type ResultadoOcr,
} from './contrato'

export interface EjemploOcr {
  id: Id
  tipoDocumentalId: Id
  campos: Pick<CampoPropuesto, 'campo' | 'etiqueta' | 'valor' | 'confianza'>[]
}

const TIPOS_ACEPTADOS = ['application/pdf', 'image/png', 'image/jpeg', 'image/tiff']
const TAMANO_MAXIMO_BYTES = 50 * 1024 * 1024
export const UMBRAL_REVISION = 0.8
const MOTOR = 'Simulado (datos de ejemplo)'

/**
 * No lee el archivo: devuelve un ejemplo fijo elegido por el nombre, de modo que
 * el mismo archivo da siempre el mismo resultado. Valida formato y tamaño para
 * que las pantallas ya manejen los errores que da el servicio real.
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
      tipoDetectado: !opciones.tipoDocumentalId,
      campos: ejemplo.campos.map((campo) => ({
        ...campo,
        requiereRevision: campo.confianza < UMBRAL_REVISION,
        posicion: null,
      })),
      codigoBarras: null,
      paginas: [
        {
          numero: 1,
          ancho: 0,
          alto: 0,
          anguloEnderezado: 0,
          ruidoEliminado: false,
          texto: 'Texto no disponible: estos datos son de ejemplo y no se leyeron del documento.',
          duracionMs: this.demoraMs,
          imagen: null,
        },
      ],
      duracionMs: this.demoraMs,
      motor: MOTOR,
      simulado: true,
      aviso: null,
    }
  }

  async estado(): Promise<EstadoOcr> {
    const tipos = [...new Set(this.ejemplos.map((ejemplo) => ejemplo.tipoDocumentalId))]
    return {
      modo: 'simulado',
      disponible: true,
      motor: MOTOR,
      tiposDocumentales: tipos.map((id) => ({ id, nombre: id })),
      aviso: null,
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
