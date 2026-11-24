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
  'INFORMACION CONFIDENCIAL',
  'ASIENTO CONTABLE',
  'Biblioteca JUR',
  'Salida de Mercancía',
]
const POSICION_DE_TIPO = new Map(ORDEN_DE_TIPOS_DOCUMENTALES.map((nombre, indice) => [nombre, indice] as const))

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
