import { datos } from '@/datos'
import { conEtapasCoherentes } from '@/datos/coherencia'
import { sinDatosDeTrabajo } from '@/datos/datosDeUso'
import type { Almacenamiento } from './mock/almacen'
import { crearServiciosMock } from './mock'
import { conClaveDeDatos } from './mock/almacenConClave'
import { LimpiezaReal } from './limpieza/limpieza-real'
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
  tipos: datos.tiposDocumentales,
})

/**
 * Punto único de conexión. La app arranca sin solicitudes ni documentos (solo personas, roles y configuración). Para pasar a la API real, reemplazar `crearServiciosMock`
 * por una implementación HTTP de `Servicios`. El OCR se elige con `VITE_OCR`.
 */
const datosDeUso = sinDatosDeTrabajo(datos)

export const servicios = crearServiciosMock(ocr, { ...datosDeUso, ...conEtapasCoherentes(datosDeUso.solicitudes, datosDeUso.documentos) }, {
  // Los datos del navegador van bajo una clave propia: lo guardado cuando la app traía datos de ejemplo queda aparte.
  almacenamiento: conClaveDeDatos(almacenamientoDelNavegador(), 'archivo-digital.datos.desde-cero'),
  // La limpieza de imágenes siempre usa el servicio local; si no responde, la cola lo dice con claridad.
  limpieza: new LimpiezaReal({ url: import.meta.env.VITE_OCR_URL || undefined }),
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
export type { CocidoPedido, DatosDeRecuperacion, RepositorioContenedores, RepositorioRecuperaciones } from './contratos'
export type { DatosEscaneo, CorreccionPagina, RepositorioDigitalizacion, ResultadoPagina } from './contratos'
export type { DatosDeCampoNuevo, RepositorioCamposAdministrados, DatosDevolucion, RepositorioCalidad, ResultadoAprobacion, ResultadoAprobacionLote } from './contratos'
export { ErrorLimpieza } from './limpieza/contrato'
export type {
  EscaneoSubido,
  LimpiezaService,
  OperacionCorreccion,
  PaginaLimpiada,
  VersionImagen,
} from './limpieza/contrato'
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
export { leerRespetandoElTipo, type LecturaConTipo } from './ocr/lectura-con-tipo'
