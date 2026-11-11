import { formatearContenedor, type Documento } from '@/modelo'
import { documentosDeLaEntrega } from '../solicitudes/avance'

/**
 * Cuántos documentos de la solicitud ya están registrados, sin importar con qué pantalla se registraron: los de la
 * entrega (sin los adjuntos) que ya no son borrador ni están anulados. Es el total real, no solo lo del lote.
 */
export function registradosDeLaSolicitud(documentos: readonly Documento[]): number {
  return documentosDeLaEntrega(documentos).filter((d) => d.estado !== 'borrador' && d.estado !== 'anulado').length
}

const plural = (n: number, singular: string, pluralTexto: string) => (n === 1 ? singular : pluralTexto)

/** «En este lote: 3 registrados». */
export const textoEnLote = (registradosEnElLote: number) =>
  `En este lote: ${registradosEnElLote} ${plural(registradosEnElLote, 'registrado', 'registrados')}`

/** «En la solicitud: 5 de 12 esperados». */
export const textoEnSolicitud = (registradosEnLaSolicitud: number, esperados: number) =>
  `En la solicitud: ${registradosEnLaSolicitud} de ${esperados} ${plural(esperados, 'esperado', 'esperados')}`

/**
 * El contenedor del lote, como en Crear documento: el tipo y el número juntos («Carpeta 01»). Sin número no hay
 * contenedor: un tipo solo no dice en cuál carpeta está el documento.
 */
export function contenedorDelLote(tipo: string, numero: string): string | null {
  return numero.trim() === '' ? null : formatearContenedor(tipo, numero)
}
