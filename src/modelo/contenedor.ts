import type { FechaISO, Id } from './comunes'
import type { Caja } from './flujo'

/**
 * El cocido (contenedor) de una caja: la carpeta física donde van las hojas de un documento y sus adjuntos. Tiene su propia
 * etiqueta con código de barras. El código lo asigna siempre el sistema; nunca se escribe a mano.
 *
 * Estado:
 * - temporal: creado en Producción, con un código provisional.
 * - definitivo: asignado en Archivo, con su código definitivo.
 * - libre: un temporal que ya no tiene documentos porque pasaron al definitivo (`unificadoEnId` dice a cuál).
 *
 * La pantalla que unifica temporales en definitivos todavía no existe; el modelo ya guarda lo que hará falta.
 */
export const ESTADOS_CONTENEDOR = ['temporal', 'definitivo', 'libre'] as const
export type EstadoContenedor = (typeof ESTADOS_CONTENEDOR)[number]

export const ETIQUETAS_ESTADO_CONTENEDOR: Record<EstadoContenedor, string> = {
  temporal: 'Temporal',
  definitivo: 'Definitivo',
  libre: 'Libre',
}

/** Los cocidos tienen su propio prefijo: al escanear, un cocido no se confunde con un documento (0142…) ni con una caja (013…, 023…). */
export const PREFIJO_CODIGO_CONTENEDOR = '043'
export const FORMATO_CODIGO_CONTENEDOR = /^043\d{6}$/

export interface Contenedor {
  /** Id interno: el código puede cambiar (de provisional a definitivo) y el número de cocido se repite entre cajas. */
  id: Id
  /** El código vigente, de 9 dígitos. */
  codigo: string
  cajaId: Id
  /** Tal como se ve, por ejemplo «Cocido 03». */
  texto: string
  estado: EstadoContenedor
  /** El código que tuvo mientras era temporal. Se conserva al pasar a definitivo, para no perder su historia. */
  codigoProvisional: string | null
  /** Solo en un cocido libre: el definitivo que recibió sus documentos. */
  unificadoEnId: Id | null
  fechaCreacion: FechaISO
}

/** Lo que se ve antes de imprimir: el cocido tal como está, o el código que recibiría si todavía no tiene registro. */
export interface VistaPreviaDeContenedor {
  /** `false`: todavía no tiene registro; el código se asigna al imprimir su etiqueta. */
  existe: boolean
  codigo: string
  estado: EstadoContenedor
  texto: string
  cajaId: Id
  documentos: number
}

/** El estado con el que nace un cocido, según la caja donde está: en una caja temporal es temporal; en una definitiva, definitivo. */
export const estadoInicialDeContenedor = (caja: Pick<Caja, 'tipo'>): EstadoContenedor => (caja.tipo === 'temporal' ? 'temporal' : 'definitivo')

/** El siguiente código libre: uno más que el mayor que exista. Nunca se reutiliza un código. */
export function siguienteCodigoContenedor(codigosExistentes: readonly string[]): string {
  const numeros = codigosExistentes.filter((c) => FORMATO_CODIGO_CONTENEDOR.test(c)).map((c) => Number(c.slice(PREFIJO_CODIGO_CONTENEDOR.length)))
  const siguiente = Math.max(0, ...numeros) + 1
  return `${PREFIJO_CODIGO_CONTENEDOR}${String(siguiente).padStart(6, '0')}`
}

/** Dos textos son el mismo cocido si, en la misma caja, solo se diferencian en mayúsculas, espacios o ceros de relleno («Cocido 3» y «cocido 03»). */
export function claveDeCocido(cajaId: Id, texto: string): string {
  const limpio = texto
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\d+$/, (m) => m.padStart(2, '0'))
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
  return `${cajaId}|${limpio}`
}
