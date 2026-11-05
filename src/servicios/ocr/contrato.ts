import type { Id } from '@/modelo'
import { ErrorServicio } from '../errores'

/**
 * Contrato del OCR. Las pantallas solo conocen esta interfaz.
 * La implementación se elige en `ocr/index.ts`, con `VITE_OCR`.
 */
export interface OcrService {
  analizar(archivo: File, opciones?: OpcionesOcr): Promise<ResultadoOcr>
  /** Con qué motor se está trabajando y si responde. Nunca falla. */
  estado(): Promise<EstadoOcr>
}

export interface OpcionesOcr {
  /** Si no se indica, el servicio intenta reconocer el tipo. */
  tipoDocumentalId?: Id
  /** Pide una imagen de cada página, para mostrar los campos resaltados. */
  incluirImagenes?: boolean
  signal?: AbortSignal
}

/** Dónde está algo en la página original. Coordenadas de 0 a 1 respecto a su ancho y alto. */
export interface PosicionOcr {
  /** Empieza en 1. */
  pagina: number
  /** Cuatro puntos [x, y]. Pueden no ser un rectángulo recto si la página venía girada. */
  poligono: number[][]
}

export interface CampoPropuesto {
  /** Clave del campo, igual a la del documento o al id del campo del tipo. */
  campo: string
  etiqueta: string
  /** Lo que se leyó, ya en el formato del sistema; vacío si no se encontró. La persona lo valida o lo corrige. */
  valor: string
  /** Nivel de confianza, de 0 a 1. */
  confianza: number
  /** El sistema no está seguro: la persona debe mirarlo con atención. */
  requiereRevision: boolean
  posicion: PosicionOcr | null
}

export interface CodigoBarrasLeido {
  codigo: string
  formato: string
  /** Si tiene los 9 dígitos que usa el sistema. */
  formatoValido: boolean
  posicion: PosicionOcr | null
}

export interface PaginaOcr {
  numero: number
  ancho: number
  alto: number
  anguloEnderezado: number
  ruidoEliminado: boolean
  texto: string
  duracionMs: number
  /** Imagen en data URL, si se pidió. */
  imagen: string | null
}

export interface ResultadoOcr {
  nombreArchivo: string
  /** Tipo documental usado; `null` si no se indicó y no se pudo reconocer. */
  tipoDocumentalId: Id | null
  /** El tipo lo reconoció el sistema, no lo indicó la persona. */
  tipoDetectado: boolean
  campos: CampoPropuesto[]
  codigoBarras: CodigoBarrasLeido | null
  paginas: PaginaOcr[]
  duracionMs: number
  /** Nombre del motor; lo muestra la pantalla para no presentar lo simulado como real. */
  motor: string
  simulado: boolean
  /** Algo que la persona debe saber, como que el servicio no está activo. */
  aviso: string | null
}

export interface EstadoOcr {
  modo: 'real' | 'simulado'
  disponible: boolean
  motor: string
  tiposDocumentales: { id: Id; nombre: string }[]
  aviso: string | null
}

export const CODIGOS_ERROR_OCR = [
  'formato_no_soportado',
  'archivo_muy_grande',
  'archivo_ilegible',
  'archivo_vacio',
  'demasiadas_paginas',
  'tipo_desconocido',
  'peticion_invalida',
  'servicio_no_disponible',
  'error_interno',
  'cancelado',
] as const
export type CodigoErrorOcr = (typeof CODIGOS_ERROR_OCR)[number]

export class ErrorOcr extends ErrorServicio {
  constructor(codigo: CodigoErrorOcr, mensaje: string) {
    super(codigo, mensaje)
    this.name = 'ErrorOcr'
  }
}
