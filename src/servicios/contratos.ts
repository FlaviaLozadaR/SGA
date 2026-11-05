import type {
  Caja,
  Campo,
  ConfiguracionEjemplo,
  Documento,
  EventoHistorial,
  Gerencia,
  Id,
  Lote,
  Observacion,
  OrdenRecogida,
  OrdenTransporte,
  Pagina,
  Permiso,
  Prestamo,
  Proveedor,
  Solicitud,
  TablaRetencion,
  TipoDocumental,
  Usuario,
  Vinculo,
} from '@/modelo'
import type { OcrService } from './ocr/contrato'

export const TAMANO_PAGINA_POR_DEFECTO = 25

export interface ParametrosLista<T> {
  /** Empieza en 1. */
  pagina?: number
  tamanoPagina?: number
  /** Igualdad exacta por campo; en la API serán parámetros de consulta. */
  filtros?: Partial<T>
}

/** Las listas siempre vienen paginadas. */
export interface Paginado<T> {
  elementos: T[]
  total: number
  pagina: number
  tamanoPagina: number
}

export interface Repositorio<T> {
  listar(parametros?: ParametrosLista<T>): Promise<Paginado<T>>
  /** Rechaza con `ErrorServicio` si no existe. */
  obtener(id: Id): Promise<T>
}

/**
 * Lo único que las pantallas conocen del origen de los datos. Hoy lo implementa
 * `mock/`; para conectar la API basta otra implementación de esta interfaz.
 * Las operaciones de escritura se agregan en la parte que las necesita.
 */
export interface Servicios {
  usuarios: Repositorio<Usuario>
  gerencias: Repositorio<Gerencia>
  permisos: Repositorio<Permiso & { id: Id }>
  proveedores: Repositorio<Proveedor>
  campos: Repositorio<Campo>
  tiposDocumentales: Repositorio<TipoDocumental>
  retencion: Repositorio<TablaRetencion & { id: Id }>
  solicitudes: Repositorio<Solicitud>
  documentos: Repositorio<Documento>
  cajas: Repositorio<Caja>
  paginas: Repositorio<Pagina>
  lotes: Repositorio<Lote>
  observaciones: Repositorio<Observacion>
  historial: Repositorio<EventoHistorial>
  prestamos: Repositorio<Prestamo>
  vinculos: Repositorio<Vinculo>
  ordenesRecogida: Repositorio<OrdenRecogida>
  ordenesTransporte: Repositorio<OrdenTransporte>
  obtenerCatalogos(): Promise<Catalogos>
  ocr: OcrService
}

/** Datos pequeños y comunes a casi todas las pantallas; se cargan una vez al entrar. */
export interface Catalogos {
  usuarios: Usuario[]
  gerencias: Gerencia[]
  proveedores: Proveedor[]
  campos: Campo[]
  tiposDocumentales: TipoDocumental[]
  configuracion: ConfiguracionEjemplo
}
