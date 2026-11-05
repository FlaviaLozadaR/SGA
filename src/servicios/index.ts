import { datos } from '@/datos'
import { crearServiciosMock } from './mock'
import { OcrSimulado } from './ocr/ocr-simulado'

/**
 * Punto único de conexión. Para pasar a la API real solo cambia esta fábrica:
 * - OCR (parte 4): reemplazar `OcrSimulado` por el cliente del servicio FastAPI.
 * - Datos: reemplazar `crearServiciosMock` por una implementación HTTP de `Servicios`.
 */
export const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr))

export { listarTodo } from './contratos'
export type { Catalogos, Filtros, Paginado, ParametrosLista, Repositorio, Servicios } from './contratos'
export { ErrorServicio } from './errores'
export type { CampoPropuesto, OcrService, OpcionesOcr, ResultadoOcr } from './ocr/contrato'
export { ErrorOcr } from './ocr/contrato'
