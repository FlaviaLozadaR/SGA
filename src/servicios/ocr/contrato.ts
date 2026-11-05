import type { Id } from '@/modelo'
import { ErrorServicio } from '../errores'

/**
 * Contrato del OCR. Las pantallas solo conocen esta interfaz.
 * Parte 1: `OcrSimulado`. Parte 4: servicio real en FastAPI (Tesseract o PaddleOCR).
 * El reemplazo se hace en `servicios/index.ts`, sin tocar las pantallas.
 */
export interface OcrService {
  analizar(archivo: File, opciones?: OpcionesOcr): Promise<ResultadoOcr>
}

export interface OpcionesOcr {
  /** Si ya se conoce el tipo, ayuda a proponer sus campos. */
  tipoDocumentalId?: Id
  signal?: AbortSignal
}

export interface CampoPropuesto {
  /** Clave del campo, igual a la del documento o al id del campo del tipo. */
  campo: string
  etiqueta: string
  /** Lo que se leyó; la persona lo valida o lo corrige. */
  valor: string
  /** Nivel de confianza, de 0 a 1. */
  confianza: number
}

export interface ResultadoOcr {
  nombreArchivo: string
  /** Tipo documental que se reconoció, si se reconoció. */
  tipoDocumentalId: Id | null
  campos: CampoPropuesto[]
  /** Nombre del motor; lo muestra la pantalla para no presentar lo simulado como real. */
  motor: string
  simulado: boolean
}

export const CODIGOS_ERROR_OCR = ['formato_no_soportado', 'archivo_muy_grande', 'cancelado'] as const
export type CodigoErrorOcr = (typeof CODIGOS_ERROR_OCR)[number]

export class ErrorOcr extends ErrorServicio {
  constructor(codigo: CodigoErrorOcr, mensaje: string) {
    super(codigo, mensaje)
    this.name = 'ErrorOcr'
  }
}
