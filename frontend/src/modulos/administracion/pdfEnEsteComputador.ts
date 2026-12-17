import type { Id, PdfDelDocumento } from '@/modelo'
import { eliminarValorIDB, guardarValorIDB, obtenerValorIDB } from '../documentos/lote-indexeddb'

/**
 * El PDF cargado en la pestaña Imagen se conserva en este computador (IndexedDB, nada sale de él) para poder volver a verlo:
 * la demostración no tiene un servidor donde guardarlo.
 */
const clave = (documentoId: Id) => `pdf:${documentoId}`

interface Guardado {
  nombre: string
  datos: ArrayBuffer
}

export async function guardarPdfEnEsteComputador(documentoId: Id, archivo: File): Promise<void> {
  const guardado: Guardado = { nombre: archivo.name, datos: await archivo.arrayBuffer() }
  await guardarValorIDB(clave(documentoId), guardado)
}

export const eliminarPdfDeEsteComputador = (documentoId: Id) => eliminarValorIDB(clave(documentoId))

/** Solo si es el mismo que figura en el documento: tras restablecer los datos puede quedar uno viejo. */
export async function obtenerPdfDeEsteComputador(documentoId: Id, esperado: Pick<PdfDelDocumento, 'nombre' | 'tamano'>): Promise<Blob | null> {
  const guardado = await obtenerValorIDB<Guardado>(clave(documentoId))
  if (!guardado || guardado.nombre !== esperado.nombre || guardado.datos.byteLength !== esperado.tamano) return null
  return new Blob([guardado.datos], { type: 'application/pdf' })
}
