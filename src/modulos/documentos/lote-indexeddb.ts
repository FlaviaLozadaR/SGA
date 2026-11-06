/**
 * Persistencia de los archivos del lote en IndexedDB.
 *
 * Los File objects no son serializables: no van a localStorage. Esta capa los
 * guarda en IndexedDB con clave `${solicitudId}:${itemId}`, lo que permite
 * recuperarlos tras recargar la página mientras el lote sigue abierto.
 *
 * La DB se abre de forma perezosa en la primera llamada. Todas las funciones
 * son seguras ante contextos sin IndexedDB (SSR, pruebas en Node) y resuelven
 * con `null` / silencio cuando no está disponible.
 */

const DB_NOMBRE = 'archivo-digital'
const STORE = 'archivos-lote'
const VERSION_DB = 1

function disponible(): boolean {
  return typeof indexedDB !== 'undefined'
}

let dbPromesa: Promise<IDBDatabase> | null = null

function abrirDB(): Promise<IDBDatabase> {
  if (dbPromesa) return dbPromesa
  dbPromesa = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NOMBRE, VERSION_DB)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromesa = null
      reject(req.error)
    }
  })
  return dbPromesa
}

/** Persiste un archivo. No lanza: si falla, se ignora silenciosamente. */
export async function guardarArchivoIDB(solicitudId: string, itemId: string, archivo: File): Promise<void> {
  if (!disponible()) return
  try {
    const db = await abrirDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(archivo, `${solicitudId}:${itemId}`)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // Sin almacenamiento: el OCR fallará y el item irá a error, que es el comportamiento esperado.
  }
}

/** Recupera un archivo guardado, o `null` si no existe o falla. */
export async function obtenerArchivoIDB(solicitudId: string, itemId: string): Promise<File | null> {
  if (!disponible()) return null
  try {
    const db = await abrirDB()
    return await new Promise<File | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(`${solicitudId}:${itemId}`)
      req.onsuccess = () => resolve((req.result as File | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

/** Elimina un archivo de la BD. No lanza. */
export async function eliminarArchivoIDB(solicitudId: string, itemId: string): Promise<void> {
  if (!disponible()) return
  try {
    const db = await abrirDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(`${solicitudId}:${itemId}`)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ok
  }
}

/** Elimina todos los archivos de un lote (al cerrar o descartar). No lanza. */
export async function eliminarArchivosLoteIDB(solicitudId: string, itemIds: readonly string[]): Promise<void> {
  if (!disponible() || itemIds.length === 0) return
  try {
    const db = await abrirDB()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      for (const itemId of itemIds) {
        store.delete(`${solicitudId}:${itemId}`)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ok
  }
}
