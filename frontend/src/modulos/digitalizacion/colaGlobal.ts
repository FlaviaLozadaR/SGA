import { useSyncExternalStore } from 'react'
import { servicios } from '@/servicios'
import { ColaLimpieza, type ProgresoDeDocumento } from './cola'

/**
 * La única cola de la aplicación. Vive fuera de las pantallas para que la limpieza siga mientras se navega:
 * cambiar de pantalla no la detiene. Recargar la página sí (el trabajo está en memoria).
 */
export const colaGlobal = new ColaLimpieza({
  limpieza: servicios.limpieza,
  digitalizacion: servicios.digitalizacion,
  paginas: servicios.paginas,
})

/** El avance de cada documento que se está limpiando o espera turno. */
export const useProgresoCola = (): readonly ProgresoDeDocumento[] => useSyncExternalStore(colaGlobal.suscribir, colaGlobal.obtenerInstantanea)
