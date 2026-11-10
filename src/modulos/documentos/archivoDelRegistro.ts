import type { Id } from '@/modelo'
import { eliminarValorIDB, guardarValorIDB, listarClavesIDB, obtenerValorIDB } from './lote-indexeddb'

/**
 * El archivo que se adjuntó al registrar un documento. Se guarda en este computador (IndexedDB, nada sale de él) para
 * que Digitalización lo tome tal cual, lo limpie sola y no tenga que pedir que se suba otra vez.
 *
 * Se guardan los bytes y los datos del archivo, no el `File`: un `File` guardado en IndexedDB queda apoyado en un
 * archivo temporal del navegador, y borrarlo mientras todavía se usa colgaba la página.
 */
const ESPACIO = 'registro'
const clave = (documentoId: Id) => `${ESPACIO}:${documentoId}`

interface ArchivoGuardado {
  nombre: string
  tipo: string
  ultimaModificacion: number
  datos: ArrayBuffer
}

export async function guardarArchivoDelRegistro(documentoId: Id, archivo: File): Promise<void> {
  const guardado: ArchivoGuardado = { nombre: archivo.name, tipo: archivo.type, ultimaModificacion: archivo.lastModified, datos: await archivo.arrayBuffer() }
  await guardarValorIDB(clave(documentoId), guardado)
}

export async function obtenerArchivoDelRegistro(documentoId: Id): Promise<File | null> {
  const guardado = await obtenerValorIDB<ArchivoGuardado>(clave(documentoId))
  return guardado ? new File([guardado.datos], guardado.nombre, { type: guardado.tipo, lastModified: guardado.ultimaModificacion }) : null
}

export const eliminarArchivoDelRegistro = (documentoId: Id) => eliminarValorIDB(clave(documentoId))

/** Los documentos que tienen un archivo adjunto del registro guardado. */
export async function idsConArchivoDelRegistro(): Promise<Set<Id>> {
  return new Set(await listarClavesIDB(ESPACIO))
}
