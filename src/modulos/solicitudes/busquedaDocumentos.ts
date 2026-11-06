import type { Documento } from '@/modelo'

type DocumentoBuscable = Pick<Documento, 'codigoBarras' | 'titulo' | 'numeroPedido' | 'contenedor'>

/**
 * Todo lo que se puede escribir para encontrar un documento de una solicitud: su código de barras, título,
 * número de pedido, contenedor y el número de la caja donde está.
 */
export function textoBusquedaDocumento(documento: DocumentoBuscable, numeroCaja: string | null): string {
  return [documento.codigoBarras, documento.titulo, documento.numeroPedido, documento.contenedor, numeroCaja].filter(Boolean).join(' ')
}
