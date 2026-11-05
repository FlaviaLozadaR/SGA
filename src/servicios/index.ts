import { datos } from '@/datos'
import type { Almacenamiento } from './mock/almacen'
import { crearServiciosMock } from './mock'
import { OcrSimulado } from './ocr/ocr-simulado'

function almacenamientoDelNavegador(): Almacenamiento | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Punto único de conexión. Para pasar a la API real solo cambia esta fábrica:
 * - OCR (parte 4): reemplazar `OcrSimulado` por el cliente del servicio FastAPI.
 * - Datos: reemplazar `crearServiciosMock` por una implementación HTTP de `Servicios`.
 */
export const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr), datos, {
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
  RepositorioSolicitudes,
  Servicios,
} from './contratos'
export { ErrorServicio } from './errores'
export type { CampoPropuesto, OcrService, OpcionesOcr, ResultadoOcr } from './ocr/contrato'
export { ErrorOcr } from './ocr/contrato'
