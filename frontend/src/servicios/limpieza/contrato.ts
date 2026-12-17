import type { Id } from '@/modelo'

/**
 * Contrato del servicio de limpieza de imágenes (`servicio-ocr/`, endpoints `/escaneos`, `/limpiar`, `/corregir`).
 * Corre solo en este computador: los escaneos no salen de él. Las pantallas y la cola solo conocen esta interfaz.
 */
export interface LimpiezaService {
  /** Si el servicio responde. Nunca falla. */
  disponible(): Promise<boolean>
  /** Guarda el escaneo (un PDF o varias imágenes) tal como llegó. No limpia: eso es página por página. */
  subirEscaneo(documentoId: Id, archivos: readonly File[], senal?: AbortSignal): Promise<EscaneoSubido>
  /** Limpia una página del escaneo guardado. El original no se toca. */
  limpiarPagina(documentoId: Id, indice: number, senal?: AbortSignal): Promise<PaginaLimpiada>
  /** Corrección a mano sobre la página. Parte de la limpia o de lo ya corregido; el original no se toca. */
  corregir(documentoId: Id, indice: number, operacion: OperacionCorreccion, senal?: AbortSignal): Promise<PaginaLimpiada>
  /**
   * Reemplaza el original de una página con un archivo de UNA SOLA hoja; lo limpia automáticamente.
   * El original anterior se conserva en el backend y se puede restaurar con `restaurarPaginaAnterior`.
   */
  reemplazarPagina(documentoId: Id, indice: number, archivo: File, senal?: AbortSignal): Promise<PaginaLimpiada>
  /** Restaura el original anterior de una página (deshace el último reemplazo). */
  restaurarPaginaAnterior(documentoId: Id, indice: number, senal?: AbortSignal): Promise<PaginaLimpiada>
  /**
   * Inserta una página nueva (una sola hoja) en la posición visual indicada.
   * Devuelve la página con su índice real en el almacén; el frontend mueve a la posición pedida.
   */
  insertarPagina(documentoId: Id, posicion: number, archivo: File, senal?: AbortSignal): Promise<PaginaInsertada>
  /** Dirección de la imagen de una página. `hash` evita mostrar una versión vieja guardada en la caché. */
  urlImagen(documentoId: Id, indice: number, version: VersionImagen, hash?: string | null): string
}

export interface PaginaInsertada extends PaginaLimpiada {
  /** Índice asignado en el almacén (siempre al final del escaneo). */
  indiceNuevo: number
  /** Posición visual pedida por el usuario. */
  posicionSolicitada: number
}

/** `actual` es la corregida si existe y, si no, la limpia. */
export type VersionImagen = 'original' | 'limpia' | 'actual'

export interface EscaneoSubido {
  escaneo: number
  nombreArchivo: string
  tipo: 'pdf' | 'imagenes'
  hashArchivo: string
  totalPaginas: number
}

export interface CorreccionRegistrada {
  operacion: string
  parametros: Record<string, unknown>
  fecha: string
}

/** Lo que el servicio sabe de una página: hashes, confianza de la limpieza y correcciones. */
export interface PaginaLimpiada {
  indice: number
  hashOriginal: string | null
  hashLimpia: string | null
  hashCorregida: string | null
  limpia: boolean
  corregida: boolean
  /** De 0 a 1. */
  confianza: number | null
  /** Confianza baja: conviene revisarla. */
  dudosa: boolean | null
  /** Por qué es dudosa, en palabras simples. */
  razones: string[]
  metricas: Record<string, number>
  correcciones: CorreccionRegistrada[]
}

/** Posiciones y medidas de 0 a 1 respecto al ancho y al alto de la imagen. */
export type OperacionCorreccion =
  | { operacion: 'girar'; grados: 90 | -90 | 180 }
  | { operacion: 'enderezar'; grados: number }
  | { operacion: 'recortar'; x: number; y: number; ancho: number; alto: number }
  | { operacion: 'quitar_mancha'; x: number; y: number; radio: number }
  | { operacion: 'volver_al_original' }
  | { operacion: 'volver_a_la_limpia' }

export const CODIGOS_ERROR_LIMPIEZA = [
  'servicio_no_disponible',
  'cancelado',
  'archivo_vacio',
  'archivo_ilegible',
  'archivo_muy_grande',
  'demasiadas_paginas',
  'escaneo_no_existe',
  'pagina_no_existe',
  'pagina_sin_limpiar',
  'original_alterado',
  'parametro_invalido',
  'operacion_invalida',
  'error_interno',
] as const
export type CodigoErrorLimpieza = (typeof CODIGOS_ERROR_LIMPIEZA)[number]

/** Un problema del servicio de limpieza, con un mensaje que se puede mostrar tal cual. */
export class ErrorLimpieza extends Error {
  readonly codigo: CodigoErrorLimpieza

  constructor(codigo: CodigoErrorLimpieza, mensaje: string) {
    super(mensaje)
    this.name = 'ErrorLimpieza'
    this.codigo = codigo
  }
}
