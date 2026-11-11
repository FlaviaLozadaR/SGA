import { useCallback, useEffect, useRef, useState } from 'react'
import { leerRespetandoElTipo, servicios, type ResultadoOcr } from '@/servicios'
import {
  CLAVE_LOTE,
  VERSION_LOTE,
  esperaRevision,
  ordenRevision,
  type AjustesCompartidosLote,
  type AvisoDuplicadoLote,
  type EstadoLotePersistido,
  type FaseLote,
  type ItemLote,
} from './lote-tipos'
import {
  eliminarArchivosLoteIDB,
  guardarArchivoIDB,
  obtenerArchivoIDB,
} from './lote-indexeddb'

const PARALLELISM = 2

// ---------- Persistencia ----------

function cargarDesdLocalStorage(solicitudId: string): EstadoLotePersistido | null {
  try {
    const texto = localStorage.getItem(CLAVE_LOTE(solicitudId))
    if (!texto) return null
    const guardado = JSON.parse(texto) as { version?: number }
    if (guardado.version !== VERSION_LOTE) return null
    return guardado as EstadoLotePersistido
  } catch {
    return null
  }
}

/** Los ajustes compartidos del lote guardado, para no perderlos al volver de revisar un documento. */
export function ajustesGuardados(solicitudId: string): AjustesCompartidosLote | null {
  return cargarDesdLocalStorage(solicitudId)?.ajustes ?? null
}

function guardarEnLocalStorage(estado: EstadoLotePersistido) {
  try {
    localStorage.setItem(CLAVE_LOTE(estado.solicitudId), JSON.stringify(estado))
  } catch {
    // Sin almacenamiento: se pierde la sesión pero no se rompe la app.
  }
}

function borrarDeLocalStorage(solicitudId: string) {
  try {
    localStorage.removeItem(CLAVE_LOTE(solicitudId))
  } catch {
    // ok
  }
}

// ---------- Hash del archivo ----------

async function hashArchivo(archivo: File): Promise<string> {
  try {
    const buffer = await archivo.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', buffer)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  } catch {
    return ''
  }
}

// ---------- ID único para un item ----------

let siguiente = 1
function nuevoIdItem() {
  return `item-${String(siguiente++).padStart(4, '0')}`
}

// ---------- Hook ----------

export interface UseColaOcrReturn {
  items: ItemLote[]
  fase: FaseLote
  avisosDuplicados: AvisoDuplicadoLote[]
  /** Items que esperan revisión (con_dudas primero, luego listo). */
  itemsParaRevisar: ItemLote[]
  /** El siguiente a revisar, según la prioridad. */
  siguienteParaRevisar: ItemLote | null
  /** Progreso del OCR. */
  progreso: { completados: number; total: number }

  agregarArchivos: (archivos: File[]) => void
  quitarArchivo: (id: string) => void
  iniciarCola: () => void
  cancelar: () => void
  /** Marca el item como registrado tras pasar por la pantalla de revisión. */
  marcarRegistrado: (id: string, documentoId: string, codigoBarras: string) => void
  /** Descarta el aviso de duplicado. */
  descartarAviso: (id: string) => void
  /** Elimina el lote del localStorage y limpia el estado. */
  descartarLote: () => void
  /** Cierra el lote y guarda el resumen final. */
  cerrarLote: () => void
  /** Recupera el archivo en memoria de un item. */
  obtenerArchivo: (id: string) => File | null
}

export function useLoteOcr(solicitudId: string, ajustesIniciales: AjustesCompartidosLote): UseColaOcrReturn {
  // Inicializar desde localStorage si existe un lote guardado.
  const [items, setItems] = useState<ItemLote[]>(() => {
    const guardado = cargarDesdLocalStorage(solicitudId)
    if (!guardado) return []
    // Los items en 'leyendo' vuelven a 'en_cola' (el OCR no persiste entre sesiones).
    return guardado.items.map((item) =>
      item.estado === 'leyendo' ? { ...item, estado: 'en_cola' as const } : item,
    )
  })

  const [fase, setFase] = useState<FaseLote>(() => {
    const guardado = cargarDesdLocalStorage(solicitudId)
    if (!guardado || guardado.items.length === 0) return 'carga'
    // Si había items, se asume que el lote ya empezó.
    return guardado.fase === 'resumen' ? 'resumen' : 'cola'
  })

  const [avisosDuplicados, setAvisosDuplicados] = useState<AvisoDuplicadoLote[]>([])

  // Los archivos solo viven en memoria: no se persisten.
  const archivos = useRef<Map<string, File>>(new Map())
  const activos = useRef<Map<string, AbortController>>(new Map())
  const cancelado = useRef(false)
  const avisoCounter = useRef(0)
  // Siempre el último tipo elegido, aunque cambie mientras la cola trabaja.
  const ajustesRef = useRef(ajustesIniciales)
  ajustesRef.current = ajustesIniciales

  // ---------- Persistencia automática ----------

  const persistir = useCallback(
    (nuevosItems: ItemLote[], nuevaFase: FaseLote) => {
      guardarEnLocalStorage({
        version: VERSION_LOTE,
        solicitudId,
        items: nuevosItems,
        fase: nuevaFase,
        ajustes: ajustesIniciales,
      })
    },
    [solicitudId, ajustesIniciales],
  )

  // ---------- Detección de duplicados ----------

  const verificarDuplicados = useCallback((id: string, hash: string | null, codigoBarrasOcr: string | null) => {
    setItems((prev) => {
      const duplicadosPorHash: AvisoDuplicadoLote[] = []
      const duplicadosPorCodigo: AvisoDuplicadoLote[] = []

      for (const otro of prev) {
        if (otro.id === id) continue
        if (hash && otro.archivoHash && hash === otro.archivoHash) {
          duplicadosPorHash.push({
            id: `dup-${avisoCounter.current++}`,
            tipo: 'hash',
            itemIds: [otro.id, id],
            descartado: false,
          })
        }
        if (codigoBarrasOcr && otro.resultadoOcr?.codigoBarras?.codigo && codigoBarrasOcr === otro.resultadoOcr.codigoBarras.codigo) {
          duplicadosPorCodigo.push({
            id: `dup-${avisoCounter.current++}`,
            tipo: 'codigoBarras',
            itemIds: [otro.id, id],
            descartado: false,
          })
        }
      }

      if (duplicadosPorHash.length > 0 || duplicadosPorCodigo.length > 0) {
        setAvisosDuplicados((prevAvisos) => {
          const nuevos = [...duplicadosPorHash, ...duplicadosPorCodigo].filter(
            (nuevo) =>
              !prevAvisos.some(
                (a) =>
                  a.tipo === nuevo.tipo &&
                  a.itemIds[0] === nuevo.itemIds[0] &&
                  a.itemIds[1] === nuevo.itemIds[1],
              ),
          )
          return [...prevAvisos, ...nuevos]
        })
      }
      return prev
    })
  }, [])

  // ---------- Procesamiento de un solo item ----------

  const procesarItem = useCallback(
    async (item: ItemLote) => {
      // Primero memoria; si no está (recarga de página), intentar IndexedDB.
      let archivo = archivos.current.get(item.id)
      if (!archivo) {
        const desdeIdb = await obtenerArchivoIDB(solicitudId, item.id)
        if (desdeIdb) {
          archivos.current.set(item.id, desdeIdb)
          archivo = desdeIdb
        }
      }
      if (!archivo) {
        setItems((prev) => {
          const actualizados = prev.map((i) =>
            i.id === item.id ? { ...i, estado: 'error' as const, errorMensaje: 'Archivo no disponible: vuelve a agregarlo.' } : i,
          )
          return actualizados
        })
        return
      }

      const abortador = new AbortController()
      activos.current.set(item.id, abortador)

      // Marcar como leyendo
      setItems((prev) => {
        const actualizados = prev.map((i) => (i.id === item.id ? { ...i, estado: 'leyendo' as const } : i))
        return actualizados
      })

      // Calcular hash en paralelo con el OCR
      const promesaHash = hashArchivo(archivo)

      let resultado: ResultadoOcr | null = null
      let tipoSugerido: string | null = null
      let sinLectura = false
      let errorMsg: string | null = null
      try {
        // El tipo documental elegido para el lote manda: se pasa al servicio. Si el servicio cree que el archivo es de
        // otro tipo, no se cambia nada: queda como sugerencia para la revisión.
        const lectura = await leerRespetandoElTipo(servicios.ocr, archivo, ajustesRef.current.tipoDocumentalId, { signal: abortador.signal })
        resultado = lectura.resultado
        tipoSugerido = lectura.tipoSugerido
        // El tipo elegido no tiene plantilla de lectura: no es un error, los campos se llenan a mano.
        sinLectura = resultado === null
      } catch (error) {
        if (abortador.signal.aborted) {
          activos.current.delete(item.id)
          return
        }
        const msg = error instanceof Error ? error.message : 'Error al leer el archivo.'
        errorMsg = msg
      }

      activos.current.delete(item.id)
      const hash = await promesaHash

      setItems((prev) => {
        let nuevoEstado: ItemLote['estado']
        if (errorMsg) {
          nuevoEstado = 'error'
        } else if (resultado) {
          const tieneDudas =
            resultado.campos.some((c) => c.requiereRevision) ||
            resultado.simulado || // Los datos simulados siempre se revisan
            tipoSugerido !== null // Si parece de otro tipo, se mira primero
          nuevoEstado = tieneDudas ? 'con_dudas' : 'listo'
        } else if (sinLectura) {
          nuevoEstado = tipoSugerido ? 'con_dudas' : 'listo'
        } else {
          nuevoEstado = 'error'
          errorMsg = 'No se pudo leer el archivo.'
        }

        const actualizados = prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                estado: nuevoEstado,
                archivoHash: hash || null,
                resultadoOcr: resultado,
                tipoSugerido,
                errorMensaje: errorMsg,
              }
            : i,
        )
        return actualizados
      })

      if (hash) verificarDuplicados(item.id, hash, resultado?.codigoBarras?.codigo ?? null)
    },
    [solicitudId, verificarDuplicados],
  )

  // ---------- Cola: arranca el siguiente cuando hay capacidad ----------

  const arrancarSiguientes = useCallback(
    (itemsActuales: ItemLote[]) => {
      if (cancelado.current) return
      const enCola = itemsActuales.filter((i) => i.estado === 'en_cola')
      const leyendo = activos.current.size
      const disponible = PARALLELISM - leyendo
      if (disponible <= 0 || enCola.length === 0) return
      enCola.slice(0, disponible).forEach((i) => void procesarItem(i))
    },
    [procesarItem],
  )

  // Cuando los items cambian, intentar arrancar más
  useEffect(() => {
    if (fase !== 'cola') return
    arrancarSiguientes(items)
    // Verificar si todos terminaron para pasar al resumen automáticamente
    const hayPendientes = items.some((i) => i.estado === 'en_cola' || i.estado === 'leyendo')
    const hayParaRevisar = items.some((i) => esperaRevision(i.estado))
    if (!hayPendientes && !hayParaRevisar && items.length > 0) {
      setFase('resumen')
      persistir(items, 'resumen')
    }
  }, [items, fase, arrancarSiguientes, persistir])

  // Persistir cuando cambia el estado
  useEffect(() => {
    if (items.length > 0) persistir(items, fase)
  }, [items, fase, persistir])

  // ---------- Acciones públicas ----------

  const agregarArchivos = useCallback((nuevos: File[]) => {
    const itemsNuevos: ItemLote[] = nuevos.map((archivo) => ({
      id: nuevoIdItem(),
      archivoNombre: archivo.name,
      archivoTamano: archivo.size,
      archivoHash: null,
      estado: 'en_cola',
      resultadoOcr: null,
      documentoId: null,
      codigoBarras: null,
      errorMensaje: null,
    }))
    for (let i = 0; i < nuevos.length; i++) {
      const archivo = nuevos[i]
      const id = itemsNuevos[i]?.id
      if (archivo && id) {
        archivos.current.set(id, archivo)
        void guardarArchivoIDB(solicitudId, id, archivo)
      }
    }
    setItems((prev) => [...prev, ...itemsNuevos])
  }, [solicitudId])

  const quitarArchivo = useCallback((id: string) => {
    // Solo se puede quitar mientras está en cola (antes de que empiece el OCR)
    activos.current.get(id)?.abort()
    activos.current.delete(id)
    archivos.current.delete(id)
    void eliminarArchivosLoteIDB(solicitudId, [id])
    setItems((prev) => prev.filter((i) => i.id !== id))
  }, [solicitudId])

  const iniciarCola = useCallback(() => {
    cancelado.current = false
    setFase('cola')
  }, [])

  const cancelar = useCallback(() => {
    cancelado.current = true
    for (const ctrl of activos.current.values()) ctrl.abort()
    activos.current.clear()
    // Los items en 'leyendo' vuelven a 'en_cola' para poder reanudar.
    setItems((prev) =>
      prev.map((i) =>
        i.estado === 'leyendo' ? { ...i, estado: 'en_cola' as const } : i,
      ),
    )
    setFase('carga')
  }, [])

  const marcarRegistrado = useCallback(
    (id: string, documentoId: string, codigoBarras: string) => {
      setItems((prev) => {
        const actualizados = prev.map((i) =>
          i.id === id ? { ...i, estado: 'registrado' as const, documentoId, codigoBarras } : i,
        )
        return actualizados
      })
    },
    [],
  )

  const descartarAviso = useCallback((id: string) => {
    setAvisosDuplicados((prev) => prev.map((a) => (a.id === id ? { ...a, descartado: true } : a)))
  }, [])

  const descartarLote = useCallback(() => {
    for (const ctrl of activos.current.values()) ctrl.abort()
    activos.current.clear()
    const idsActuales = [...archivos.current.keys()]
    archivos.current.clear()
    void eliminarArchivosLoteIDB(solicitudId, idsActuales)
    borrarDeLocalStorage(solicitudId)
    setItems([])
    setFase('carga')
    setAvisosDuplicados([])
  }, [solicitudId])

  const cerrarLote = useCallback(() => {
    // Los archivos ya no se necesitan: limpiar IndexedDB al cerrar el lote.
    const idsActuales = [...archivos.current.keys()]
    void eliminarArchivosLoteIDB(solicitudId, idsActuales)
    archivos.current.clear()
    setFase('resumen')
  }, [solicitudId])

  const obtenerArchivo = useCallback((id: string) => archivos.current.get(id) ?? null, [])

  // Limpiar al desmontar
  useEffect(
    () => () => {
      for (const ctrl of activos.current.values()) ctrl.abort()
    },
    [],
  )

  // ---------- Derivados ----------

  const itemsParaRevisar = items.filter((i) => esperaRevision(i.estado)).sort(ordenRevision)
  const siguienteParaRevisar = itemsParaRevisar[0] ?? null
  const progreso = { completados: items.filter((i) => !['en_cola', 'leyendo'].includes(i.estado)).length, total: items.length }

  return {
    items,
    fase,
    avisosDuplicados,
    itemsParaRevisar,
    siguienteParaRevisar,
    progreso,
    agregarArchivos,
    quitarArchivo,
    iniciarCola,
    cancelar,
    marcarRegistrado,
    descartarAviso,
    descartarLote,
    cerrarLote,
    obtenerArchivo,
  }
}
