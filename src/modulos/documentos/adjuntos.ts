import type { DatosDocumento, Documento } from '@/modelo'

/** Adjuntos directos de un documento (sin incluir adjuntos de adjuntos). */
export function adjuntosDelDocumento(documentos: readonly Documento[], padreId: string): Documento[] {
  return documentos.filter((d) => d.documentoPadreId === padreId)
}

/** Código de barras del documento principal, o null si no es adjunto o no se encontró en la lista. */
export function codigoPadre(doc: Documento, documentos: readonly Documento[]): string | null {
  if (!doc.documentoPadreId) return null
  return documentos.find((d) => d.id === doc.documentoPadreId)?.codigoBarras ?? null
}

/** Un documento puede tener adjuntos solo si no es él mismo un adjunto (máximo 1 nivel). */
export function puedeAgregarAdjunto(doc: Documento): boolean {
  return doc.documentoPadreId === null
}

/** Campos que el sistema hereda automáticamente del documento principal al crear un adjunto. */
export function datosHeredadosDePadre(
  padre: Documento,
): Pick<DatosDocumento, 'gerenciaId' | 'cajaId' | 'contenedor' | 'nivelSeguridad' | 'formato'> {
  return {
    gerenciaId: padre.gerenciaId,
    cajaId: padre.cajaId,
    contenedor: padre.contenedor,
    nivelSeguridad: padre.nivelSeguridad,
    formato: padre.formato,
  }
}
