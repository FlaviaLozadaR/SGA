import type { TipoDocumental } from '@/modelo'

type ConNombres = Pick<TipoDocumental, 'nombre' | 'grupo' | 'subtipo' | 'visibleEnSelector'>

const ORDEN_DE_TIPOS_DOCUMENTALES = [
  'Administración Tributaria',
  'Proceso de Contratación',
  'Correspondencia',
  'Información Técnica',
  'Fiscalización de Contrato',
  'Respaldos Magnéticos',
  'Información Administrativa',
  'Comprobante RT y EPP',
  'Entrada de Material',
  'Información Confidencial',
  'Asiento Contable',
  'Biblioteca JUR',
  'Salida de Mercancía',
]
const POSICION_DE_TIPO = new Map(ORDEN_DE_TIPOS_DOCUMENTALES.map((nombre, indice) => [nombre, indice] as const))

/** Las tres letras con las que empieza el código de un documento de cada Tipo documental: DOC-ATR-0915. */
const SIGLAS_DE_TIPO: Record<string, string> = {
  'Administración Tributaria': 'ATR',
  'Proceso de Contratación': 'PRC',
  'Respaldos Magnéticos': 'RMG',
  Correspondencia: 'COR',
  'Información Técnica': 'ITE',
  'Información Confidencial': 'ICO',
  'Fiscalización de Contrato': 'FSC',
  'Información Administrativa': 'IAD',
  'Comprobante RT y EPP': 'CRE',
  'Entrada de Material': 'EMA',
  'Proceso de enajenación': 'PEN',
  'Asiento Contable': 'ACO',
  'Recepción de Materiales': 'RMA',
  'Biblioteca JUR': 'BJU',
  'Salida de Mercancía': 'SMA',
}

/** La sigla del Tipo documental. Un tipo creado a mano usa las tres primeras letras de su nombre. */
export function siglaDelTipo(tipo: ConNombres): string {
  const grupo = tipo.grupo ?? tipo.nombre
  return SIGLAS_DE_TIPO[grupo] ?? (grupo.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X') || 'DOC')
}

/** El código que sigue en esa sigla: `DOC-ATR-0916` si el último era `DOC-ATR-0915`. Empieza en 0001. */
export function siguienteCodigoDeDocumento(sigla: string, codigosExistentes: readonly (string | null)[]): string {
  const patron = new RegExp(`^DOC-${sigla}-(\\d+)$`)
  const mayor = Math.max(0, ...codigosExistentes.map((c) => Number(patron.exec(c ?? '')?.[1] ?? 0)))
  return `DOC-${sigla}-${String(mayor + 1).padStart(4, '0')}`
}

/** El Tipo documental al que pertenece (el primer desplegable). Un tipo creado a mano, sin subtipos, es su propio tipo. */
export const grupoDe = (tipo: ConNombres): string => tipo.grupo ?? tipo.nombre

/** El Subtipo documental (el segundo desplegable). Los campos dependen de él. */
export const subtipoDe = (tipo: ConNombres): string => tipo.subtipo ?? tipo.nombre

export interface GrupoDeTipos<T extends ConNombres> {
  grupo: string
  /** Sus subtipos, en el orden en que vienen. */
  tipos: T[]
}

/** Agrupa por Tipo documental, en el orden en que aparece cada tipo por primera vez. */
export function gruposDeTipos<T extends ConNombres>(tipos: readonly T[]): GrupoDeTipos<T>[] {
  const grupos: GrupoDeTipos<T>[] = []
  for (const tipo of tipos) {
    const nombre = grupoDe(tipo)
    const existente = grupos.find((g) => g.grupo === nombre)
    if (existente) existente.tipos.push(tipo)
    else grupos.push({ grupo: nombre, tipos: [tipo] })
  }
  return grupos
}

/** Agrupa los tipos disponibles para el selector, respetando el orden solicitado en el catálogo visible. */
export function gruposVisiblesDeTipos<T extends ConNombres>(tipos: readonly T[]): GrupoDeTipos<T>[] {
  return gruposDeTipos(tipos.filter((tipo) => tipo.visibleEnSelector !== false)).sort(
    (a, b) => (POSICION_DE_TIPO.get(a.grupo) ?? Number.MAX_SAFE_INTEGER) - (POSICION_DE_TIPO.get(b.grupo) ?? Number.MAX_SAFE_INTEGER),
  )
}
