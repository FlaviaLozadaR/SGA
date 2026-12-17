import type { Documento } from '@/modelo'

/**
 * Un documento principal y sus adjuntos son registros distintos (cada adjunto tiene su código de barras, su archivo y su propio
 * camino por Digitalización y Calidad), pero en la lista de la solicitud se ven juntos: el adjunto va justo debajo de su principal.
 */

/** Los documentos con cada principal seguido de sus adjuntos. Un adjunto cuyo principal no está en la lista va al final. */
export function ordenarPorFamilia<T extends Pick<Documento, 'id' | 'codigoBarras' | 'documentoPadreId'>>(documentos: readonly T[]): T[] {
  const porCodigo = (a: T, b: T) => a.codigoBarras.localeCompare(b.codigoBarras)
  const principales = documentos.filter((d) => d.documentoPadreId === null).sort(porCodigo)
  const ids = new Set(principales.map((d) => d.id))
  const resultado: T[] = []
  for (const principal of principales) {
    resultado.push(principal, ...documentos.filter((d) => d.documentoPadreId === principal.id).sort(porCodigo))
  }
  resultado.push(...documentos.filter((d) => d.documentoPadreId !== null && !ids.has(d.documentoPadreId)).sort(porCodigo))
  return resultado
}

export interface CuentaDeDocumentos {
  principales: number
  adjuntos: number
}

export function contarFamilias(documentos: readonly Pick<Documento, 'documentoPadreId'>[]): CuentaDeDocumentos {
  const adjuntos = documentos.filter((d) => d.documentoPadreId !== null).length
  return { principales: documentos.length - adjuntos, adjuntos }
}

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`

/** «2 documentos y 1 adjunto», o solo «2 documentos» si no hay adjuntos. */
export function textoDeCuenta({ principales, adjuntos }: CuentaDeDocumentos): string {
  const base = plural(principales, 'documento', 'documentos')
  return adjuntos > 0 ? `${base} y ${plural(adjuntos, 'adjunto', 'adjuntos')}` : base
}

/** El rótulo de la pestaña: «Documentos (2)», o «Documentos (2 + 1 adjunto)». */
export function rotuloDeLaPestana({ principales, adjuntos }: CuentaDeDocumentos): string {
  return adjuntos > 0 ? `Documentos (${principales} + ${plural(adjuntos, 'adjunto', 'adjuntos')})` : `Documentos (${principales})`
}

/** Cuántos adjuntos tiene un documento principal. */
export const adjuntosDe = (principalId: string, documentos: readonly Pick<Documento, 'documentoPadreId'>[]): number =>
  documentos.filter((d) => d.documentoPadreId === principalId).length
