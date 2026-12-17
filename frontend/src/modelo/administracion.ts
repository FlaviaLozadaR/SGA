import type { TiempoEstandar } from './tiempos'
import type { FechaHoraISO, FechaISO, Id, ProcesoArchivo, Rol } from './comunes'
import type { CampoBase } from './documento'
import type { ClaseDocumento } from './flujo'

/** AC = Archivo Central, CE = Custodia Externa. El significado de DI, DII y «DOC. PRESTADO» está sin confirmar. */
export interface AccesosDeUsuario {
  archivoCentral: boolean
  /** «ninguno» se ve como «-»; «doc_prestado» como «DOC. PRESTADO». */
  archivoIntermedio: 'ninguno' | 'doc_prestado'
  custodiaExterna: boolean
  di: boolean
  dii: boolean
}

export interface Usuario {
  id: Id
  /** Con lo que la persona entra al sistema. La asigna el administrador al crear el usuario y no cambia. */
  llave: string
  nombre: string
  area: string
  /**
   * Un usuario puede tener varios roles: el equipo es chico. El primero es su rol principal, el que se ve y se cambia
   * en Configuración › Seguridad.
   */
  roles: Rol[]
  activo: boolean
  accesos: AccesosDeUsuario
  /** Solo para un Supervisor: los Auxiliares que lo ayudan. Entre ellos elige quién lo reemplaza. Los define el administrador. */
  auxiliaresIds?: Id[]
  /** El Supervisor lo eligió como reemplazo ahora: asigna y crea solicitudes. Pueden ser varios a la vez. */
  reemplazoDeAsignacion?: boolean
}

/** Un usuario tal como lo ve el administrador en Seguridad: su rol principal y su gerencia principal ya resueltos. */
export interface UsuarioAdministrado {
  id: Id
  llave: string
  nombre: string
  activo: boolean
  rol: Rol
  /** Roles adicionales (el equipo es chico y alguien puede tener dos). Solo se muestran; no se cambian desde la tabla. */
  otrosRoles: Rol[]
  gerenciaPrincipalId: Id | null
  /** Código de la gerencia principal, por ejemplo «FIN». */
  gerenciaPrincipal: string
  gerenciaIds: Id[]
  accesos: AccesosDeUsuario
  /** Solo para un Supervisor: sus Auxiliares. */
  auxiliaresIds: Id[]
  /** Un Auxiliar que algún Supervisor tiene en su lista. */
  puedeReemplazar: boolean
  /** Está reemplazando al Supervisor en este momento. */
  reemplazaAhora: boolean
}

/** Árbol de hasta cuatro niveles, por ejemplo PEB/CORP/CAS. */
export interface Gerencia {
  id: Id
  codigo: string
  nombre: string
  padreId: Id | null
  nivel: 1 | 2 | 3 | 4
}

export interface Permiso {
  usuarioId: Id
  gerenciaId: Id
  principal: boolean
  entregar: boolean
  buscar: boolean
  verImagen: boolean
  prestar: boolean
}

export interface Proveedor {
  id: Id
  codigo: string
  empresa: string
  nombre: string
}

export const TIPOS_CAMPO = ['texto', 'numero', 'casilla', 'lista', 'fecha'] as const
export type TipoCampo = (typeof TIPOS_CAMPO)[number]

// ---------- Administración de catálogos y campos ----------

/** T = Texto, N = Número, C = Casilla (sí/no), L = Lista de opciones, F = Fecha. */
export const TIPOS_DE_DATO = ['T', 'N', 'C', 'L', 'F'] as const
export type TipoDeDato = (typeof TIPOS_DE_DATO)[number]

export const NOMBRES_TIPO_DE_DATO: Record<TipoDeDato, string> = {
  T: 'Texto',
  N: 'Número',
  C: 'Casilla (sí/no)',
  L: 'Lista de opciones',
  F: 'Fecha',
}

/** Los catálogos del SGA real: grupos de campos. No son lo mismo que los tipos documentales. */
export const CATALOGOS_DE_CAMPOS = [
  'Actas',
  'Almacenes',
  'Calidad Seguridad Medio Ambientes Salud',
  'Capacitaciones',
  'Contabilidad',
  'Contrataciones de Bienes y Servicios',
  'Contrato',
  'Correspondencia y Comunicaciones',
  'CSMS Salud',
  'Documento Interno Petrobras',
  'Exploración',
  'Factura',
  'Fecha',
  'Fiscalización',
  'Genérico',
  'Importaciones',
  'Información Técnica',
  'Informes Externos_Iguales',
  'Periodicidad',
  'Poderes',
  'Procesos Legales',
  'ProcesosE',
  'Recursos Humanos',
  'Registro de Proveedores',
  'Temporal',
  'Tributos',
  'Viajes',
] as const

/**
 * Un campo tal como lo ve el administrador. El mismo nombre puede repetirse en catálogos distintos. Las cantidades
 * no se guardan: se calculan a partir de los tipos documentales y de los documentos.
 */
export interface CampoAdministrado {
  id: Id
  catalogoId: Id
  catalogo: string
  nombre: string
  tipoDato: TipoDeDato
  /** Solo si es una lista (L). */
  opciones?: string[]
  tiposQueLoUsan: number
  documentos: number
}

/**
 * Un tipo documental como lo ve el administrador: sus campos, sus tiempos de retención (AI / AC / CE) y cuánto se usa.
 * Las cantidades no se guardan: se calculan a partir de los documentos y de las solicitudes.
 */
/** Qué se hace con el documento cuando cumple sus plazos. */
export const DISPOSICIONES_FINALES = ['Conservación Permanente', 'Eliminación Controlada', 'Transferencia Histórica'] as const
export type DisposicionFinal = (typeof DISPOSICIONES_FINALES)[number]

export interface TipoAdministrado {
  disposicionFinal: DisposicionFinal
  id: Id
  nombre: string
  descripcion: string
  /** Si sus documentos físicos exigen PDF en Digitalización. */
  requiereDigitalizacion: boolean
  /** Cuántos de sus documentos están hoy en cada etapa. */
  enEtapa: { ingreso: number; produccion: number; calidad: number; digitalizacion: number }
  gerenciaIds: Id[]
  /** Campos propios del tipo, con su orden, obligatoriedad y marca «G». */
  campos: CampoDeTipo[]
  /** Datos fijos del documento (pedido, proveedor, fechas…) que el tipo pide. */
  camposBase: CampoBaseDeTipo[]
  tiempoAI: number
  tiempoAC: number
  tiempoCE: number
  unidad: string
  /** Campos propios más datos fijos: todo lo que pide el formulario. */
  cantidadCampos: number
  documentos: number
  solicitudes: number
}

/** Cómo se dibuja en el formulario cada tipo de dato. */
export const CONTROL_DE_TIPO_DE_DATO: Record<TipoDeDato, TipoCampo> = { T: 'texto', N: 'numero', C: 'casilla', L: 'lista', F: 'fecha' }
export const TIPO_DE_DATO_DE_CONTROL: Record<TipoCampo, TipoDeDato> = { texto: 'T', numero: 'N', casilla: 'C', lista: 'L', fecha: 'F' }

/** Un catálogo es un grupo de campos (no es lo mismo que un tipo documental). */
export interface Catalogo {
  id: Id
  nombre: string
}

/** Pieza reutilizable de formulario: pertenece a un catálogo y puede usarse en varios tipos documentales. */
export interface Campo {
  id: Id
  nombre: string
  tipoDato: TipoDeDato
  catalogoId: Id
  /** Si el dato también es uno de los datos fijos del documento (pedido, contrato marco, proveedor, fechas). */
  base?: CampoBase
  /** Solo para campos de tipo `lista`. */
  opciones?: string[]
  /** Valor con el que aparece el campo en un documento nuevo (por ejemplo, «Documento» en Nivel PTD). */
  porDefecto?: string
  /** Claves con las que el OCR entrega este dato, si no es el propio id del campo. */
  clavesOcr?: string[]
}

export interface CampoDeTipo {
  campoId: Id
  orden: number
  obligatorio: boolean
  /** Sirve para carga masiva. Lectura de la columna "G" del SGA, sin confirmar. */
  cargaMasiva: boolean
  /** El administrador lo marca para avisar de posibles duplicados. */
  identificador: boolean
}

/** Uno de los datos que todo documento puede tener (pedido, boletín, HES…): el tipo decide cuáles pide. */
export interface CampoBaseDeTipo {
  campo: CampoBase
  obligatorio: boolean
  /** Si coinciden en todos los campos identificadores, se avisa de un posible duplicado. */
  identificador: boolean
  /** Cómo lo llama este tipo («Solicitud de Pedido» en vez de «Número de pedido»). */
  etiqueta?: string
  /** Lugar entre todos los campos del tipo, base y propios. Sin él, va antes de los propios. */
  orden?: number
}

/** Define qué campos pide un documento: el formulario de registro es dinámico. */
/** ¿Hay que cargarle el PDF? Lo digital siempre; lo físico, salvo que su tipo diga que no requiere digitalizarse. */
export const exigePdf = (tipo: { requiereDigitalizacion?: boolean } | undefined, formato: 'fisico' | 'digital' | string): boolean =>
  formato === 'digital' || tipo?.requiereDigitalizacion !== false

export interface TipoDocumental {
  disposicionFinal?: DisposicionFinal
  id: Id
  descripcion?: string
  /** Sin indicarlo, sí requiere. */
  requiereDigitalizacion?: boolean
  /** Cómo se lee en las listas: «Tipo › Subtipo», o solo el nombre si el tipo no tiene subtipos aparte. */
  nombre: string
  /** El Tipo documental (primer desplegable). Si falta, el tipo es el propio nombre. */
  grupo?: string
  /** El Subtipo documental (segundo desplegable): de él dependen los campos. Si falta, es el propio nombre. */
  subtipo?: string
  /** Si se muestra como opción al crear documentos. Los tipos ocultos siguen disponibles para datos históricos. */
  visibleEnSelector?: boolean
  /** `null` en tipos que no son fiscalización ni contrato, como "Libro contable". */
  clase: ClaseDocumento | null
  gerenciaIds: Id[]
  /** Datos de la contratación (pedido, boletín, HES…) que pide este tipo. */
  camposBase: CampoBaseDeTipo[]
  /** Campos propios del tipo. */
  campos: CampoDeTipo[]
  /** Id de la plantilla del servicio de OCR que lee este tipo. Sin ella, el tipo no se lee con OCR. */
  plantillaOcr?: string | null
  /** Nota del catálogo, por ejemplo «PENDIENTE: campos reales de este tipo». */
  comentario?: string
}

/**
 * Tiempos de cada proceso por tipo documental. Un tiempo de 0 en CE significa
 * que el tipo no llega a custodia externa. La unidad está sin confirmar: por eso
 * vive en los datos y no en el código.
 */
export interface TablaRetencion {
  tipoDocumentalId: Id
  tiempoAI: number
  tiempoAC: number
  tiempoCE: number
  unidad: string
}

export const ENTIDADES_AUDITADAS = [
  'solicitud',
  'documento',
  'caja',
  'lote',
  'orden',
  'vinculo',
  'tipo_documental',
  'gerencia',
  'usuario',
  'contenedor',
  'recuperacion',
  'carpeta',
  'prestamo',
  'tipo_carpeta',
  'categoria',
] as const
export type EntidadAuditada = (typeof ENTIDADES_AUDITADAS)[number]

/** Bitácora de solo agregar: quién, qué, cuándo, sobre qué, valor antes y después. */
export interface EventoHistorial {
  id: Id
  entidad: EntidadAuditada
  entidadId: Id
  usuarioId: Id
  accion: string
  fecha: FechaHoraISO
  valorAnterior: string | null
  valorNuevo: string | null
  /** Información adicional en lenguaje claro, como el motivo de una cancelación. */
  detalle?: string
}

export const ESTADOS_ERROR = ['abierto', 'resuelto'] as const
export type EstadoError = (typeof ESTADOS_ERROR)[number]

/** Error registrado por el sistema, con el número de seguimiento que ve el usuario. */
export interface RegistroError {
  id: Id
  numeroSeguimiento: string
  fecha: FechaHoraISO
  modulo: string
  mensaje: string
  /** `null` si no ocurrió durante el trabajo de una persona. */
  usuarioId: Id | null
  estado: EstadoError
}

/** Valores que el contexto deja sin confirmar: se editan en `datos/configuracion.json`. */
export interface ConfiguracionEjemplo {
  /** Minutos por documento de cada actividad; sin definir, valen los de ejemplo. */
  tiemposEstandar?: TiempoEstandar[]
  tiposContenedor: string[]
  ubicacionesTemporales: string[]
  unidadRetencionPorDefecto: string
  procesos: ProcesoArchivo[]
  /** El "hoy" de la demo, fijo para que las cifras no cambien con el calendario. */
  fechaReferencia: FechaISO
  /** Con cuántos días de anticipación se avisa que un documento debe pasar de proceso. */
  ventanaRetencionDias: number
  /** Cuántos días cuentan como "reciente" en los contadores. */
  ventanaActividadDias: number
  semanasGrafico: number
}

/** Una categoría documental: agrupa tipos documentales parecidos. Cada tipo la nombra en su campo `grupo`. */
export interface CategoriaDocumental {
  id: Id
  nombre: string
  descripcion: string
}
