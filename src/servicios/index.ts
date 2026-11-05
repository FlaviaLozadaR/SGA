import { datos } from '@/datos'
import type { Almacenamiento } from './mock/almacen'
import { crearServiciosMock } from './mock'
import { crearOcr } from './ocr'

function almacenamientoDelNavegador(): Almacenamiento | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

const ocr = crearOcr({
  modo: import.meta.env.VITE_OCR,
  url: import.meta.env.VITE_OCR_URL,
  ejemplos: datos.ejemplosOcr,
})

/**
 * Punto único de conexión. Para pasar a la API real, reemplazar `crearServiciosMock`
 * por una implementación HTTP de `Servicios`. El OCR se elige con `VITE_OCR`.
 */
export const servicios = crearServiciosMock(ocr, datos, {
  almacenamiento: almacenamientoDelNavegador(),
})

export { listarTodo } from './contratos'
export type {
  Catalogos,
  Filtros,
  NuevaSolicitud,
  Paginado,
  ParametrosLista,
  Repositorio,
  RepositorioCajas,
  RepositorioDocumentos,
  RepositorioSolicitudes,
  Servicios,
} from './contratos'
export { ErrorServicio } from './errores'
export type {
  CampoPropuesto,
  CodigoBarrasLeido,
  EstadoOcr,
  OcrService,
  OpcionesOcr,
  PaginaOcr,
  PosicionOcr,
  ResultadoOcr,
} from './ocr/contrato'
export { ErrorOcr } from './ocr/contrato'
