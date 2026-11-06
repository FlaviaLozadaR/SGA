import type {
  Actor,
  Caja,
  Campo,
  ConfiguracionEjemplo,
  DatosCaja,
  DatosDocumento,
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
  RegistroError,
  Solicitud,
  TablaRetencion,
  TipoDocumental,
  Usuario,
  Vinculo,
} from '@/modelo'
import type { OcrService } from './ocr/contrato'

export const TAMANO_PAGINA_POR_DEFECTO = 25

/** Por campo: un valor exacto o una lista de valores admitidos. */
export type Filtros<T> = { [K in keyof T]?: T[K] | readonly T[K][] }

export interface ParametrosLista<T> {
  /** Empieza en 1. */
  pagina?: number
  tamanoPagina?: number
  /** En la API serán parámetros de consulta. */
  filtros?: Filtros<T>
  orden?: { campo: keyof T & string; direccion: 'asc' | 'desc' }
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

/** Lo que escribe quien crea una solicitud. El resto lo decide el sistema. */
export type NuevaSolicitud = Pick<
  Solicitud,
  | 'fechaRecepcion'
  | 'gerenciaId'
  | 'solicitante'
  | 'solicitanteId'
  | 'tipoDocumentalIds'
  | 'cantidadDocumentos'
  | 'formato'
  | 'nivelSeguridad'
  | 'ubicacionTemporal'
  | 'observaciones'
>

/**
 * Las escrituras validan permiso y estado, y dejan su evento de auditoría.
 * Las acciones en grupo se aplican enteras o no se aplican. Rechazan con
 * `ErrorServicio` si la acción no está permitida.
 */
export interface RepositorioSolicitudes extends Repositorio<Solicitud> {
  crear(nueva: NuevaSolicitud, actor: Actor): Promise<Solicitud>
  recibir(ids: readonly Id[], datos: { ubicacionTemporal: string | null }, actor: Actor): Promise<Solicitud[]>
  asignar(ids: readonly Id[], responsableId: Id, actor: Actor): Promise<Solicitud[]>
  cambiarUbicacion(ids: readonly Id[], ubicacionTemporal: string, actor: Actor): Promise<Solicitud[]>
  cancelar(id: Id, motivo: string, actor: Actor): Promise<Solicitud>
  comenzarRegistro(id: Id, actor: Actor): Promise<Solicitud>
  /**
   * El responsable de Producción cierra la fase de registro. Los documentos
   * quedan en estado `por_digitalizar`, listos para Digitalización.
   * La solicitud pasa a `en_digitalizacion`.
   */
  completarRegistro(id: Id, actor: Actor): Promise<Solicitud>
}

/**
 * Guardar y registrar crean el documento si no se indica `id`, o actualizan el que se indica. El código de
 * barras, el gestor y la fecha de registro los pone el sistema. Validan permiso, estado y datos, y dejan su
 * evento de auditoría. Rechazan con `ErrorServicio`.
 */
export interface RepositorioDocumentos extends Repositorio<Documento> {
  /** Guarda como borrador (o actualiza uno): pide lo mínimo. */
  guardar(datos: DatosDocumento, actor: Actor, id?: Id): Promise<Documento>
  /** Guarda y lo pasa a su siguiente estado: pide todo lo obligatorio, caja y contenedor incluidos. */
  registrar(datos: DatosDocumento, actor: Actor, id?: Id): Promise<Documento>
  /** Otros documentos del mismo tipo que coinciden en todos sus campos identificadores. Solo avisa. */
  buscarDuplicados(datos: DatosDocumento, excluirId?: Id): Promise<Documento[]>
  /** Deja constancia en el historial de que se imprimió la etiqueta. */
  imprimirEtiqueta(id: Id, actor: Actor): Promise<void>
}

export interface MovimientoDocumento {
  documentoId: Id
  contenedor: string
}

export interface RepositorioCajas extends Repositorio<Caja> {
  /** El número de 9 dígitos lo genera el sistema. */
  crear(datos: DatosCaja, actor: Actor): Promise<Caja>
  actualizar(id: Id, datos: Partial<Pick<Caja, 'ubicacion' | 'precinto1' | 'precinto2' | 'descripcion'>>, actor: Actor): Promise<Caja>
  cerrar(params: { cajaOrigenId: Id; cajaDestinoId: Id; movimientos: MovimientoDocumento[] }, actor: Actor): Promise<{ cajaOrigen: Caja; cajaDestino: Caja; documentos: Documento[] }>
  /** Deja constancia en el historial de que se imprimió la etiqueta. */
  imprimirEtiqueta(id: Id, actor: Actor): Promise<void>
}

/** Recorre todas las páginas. Pensado para conjuntos acotados, como un total o una bandeja. */
export async function listarTodo<T>(
  repositorio: Repositorio<T>,
  parametros: Omit<ParametrosLista<T>, 'pagina' | 'tamanoPagina'> = {},
): Promise<T[]> {
  const tamanoPagina = 500
  const elementos: T[] = []
  let pagina = 1
  while (true) {
    const resultado = await repositorio.listar({ ...parametros, pagina, tamanoPagina })
    elementos.push(...resultado.elementos)
    if (elementos.length >= resultado.total || resultado.elementos.length === 0) return elementos
    pagina += 1
  }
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
  solicitudes: RepositorioSolicitudes
  documentos: RepositorioDocumentos
  cajas: RepositorioCajas
  paginas: Repositorio<Pagina>
  lotes: Repositorio<Lote>
  observaciones: Repositorio<Observacion>
  historial: Repositorio<EventoHistorial>
  errores: Repositorio<RegistroError>
  prestamos: Repositorio<Prestamo>
  vinculos: Repositorio<Vinculo>
  ordenesRecogida: Repositorio<OrdenRecogida>
  ordenesTransporte: Repositorio<OrdenTransporte>
  obtenerCatalogos(): Promise<Catalogos>
  /** Vuelve a los datos de ejemplo iniciales. Solo existe en el mockup. */
  restablecerDatos(): Promise<void>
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
