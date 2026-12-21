import type {
  Carpeta,
  Prestamo,
  EstadoItemDePrestamo,
  EstadoCarpeta,
  TipoDeCarpeta,
  AccesosDeUsuario,
  Actor,
  Caja,
  Campo,
  CampoAdministrado,
  CampoBase,
  ConfiguracionEjemplo,
  Contenedor,
  DatosCaja,
  ActividadMedida,
  TiempoEstandar,
  DatosDocumento,
  Documento,
  Escaneo,
  EventoHistorial,
  Gerencia,
  Id,
  Lote,
  Observacion,
  OrdenRecogida,
  OrdenTransporte,
  Pagina,
  Permiso,
  Proveedor,
  RegistroError,
  DestinoDeArchivo,
  DisposicionFinal,
  PdfDelDocumento, TranscripcionDelPdf,
  RecoleccionFisica,
  Solicitud,
  TablaRetencion,
  TipoAdministrado,
  TipoDeDato,
  TipoDocumental,
  CategoriaDocumental,
  Rol,
  Usuario,
  UsuarioAdministrado,
  VistaPreviaDeContenedor,
  Vinculo,
} from '@/modelo'
import type { LimpiezaService } from './limpieza/contrato'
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

/** Lo que se escribe para agregar un campo a un catálogo. */
export interface DatosDeCampoNuevo {
  catalogo: string
  nombre: string
  tipoDato: TipoDeDato
  /** Solo si es una lista: las opciones separadas por punto y coma. */
  lista: string
}

/** Catálogos y campos de la administración. Solo el administrador cambia algo; los cambios se rechazan con un mensaje claro. */
export interface RepositorioCamposAdministrados extends Repositorio<CampoAdministrado> {
  crear(datos: DatosDeCampoNuevo, actor: Actor): Promise<CampoAdministrado>
  /** Cambia el nombre y el tipo. Un campo con valores guardados en documentos no cambia de tipo. */
  actualizar(id: Id, cambios: { nombre: string; tipoDato: TipoDeDato; lista?: string }, actor: Actor): Promise<CampoAdministrado>
  actualizarLista(id: Id, lista: string, actor: Actor): Promise<CampoAdministrado>
  /** Solo si no lo usa ningún tipo documental ni ningún documento. */
  eliminar(id: Id, actor: Actor): Promise<void>
}

export interface RepositorioGerencias extends Repositorio<Gerencia> {
  /** Solo el administrador. La sigla no se repite dentro de su dependencia superior. */
  crear(datos: { padreId: Id; sigla: string; nombre?: string }, actor: Actor): Promise<Gerencia>
  /** Cambia la sigla y el nombre; la dependencia superior no cambia. Los documentos, usuarios y tipos la siguen por su id. */
  editar(id: Id, datos: { sigla: string; nombre?: string }, actor: Actor): Promise<Gerencia>
  /** Solo si nada cuelga de ella (subáreas, documentos, solicitudes, cajas, permisos o tipos). La raíz no se elimina. */
  eliminar(id: Id, actor: Actor): Promise<void>
}

/** Lo que se escribe para agregar un tipo documental. Empieza sin campos propios. */
export interface DatosDeTipoNuevo {
  nombre: string
  /** La categoría documental del tipo y su nombre dentro de ella (el nombre completo es «Categoría › Subtipo»). */
  categoria?: string
  subtipo?: string
  descripcion?: string
  requiereDigitalizacion?: boolean
  gerenciaIds: Id[]
  tiempoAI: number
  tiempoAC: number
  tiempoCE: number
}

/** Una fila de la lista de campos de un tipo, en el orden del formulario: un dato fijo del documento o un campo del catálogo. */
export type FilaDeCamposDeTipo = { campo: CampoBase } | { campoId: Id; obligatorio: boolean; cargaMasiva: boolean }

/**
 * Tipos documentales de la administración (tiempos de retención, gerencias y campos). Solo el administrador cambia algo;
 * los cambios se rechazan con un mensaje claro y dejan su evento de auditoría.
 */
export interface RepositorioTiposAdministrados extends Repositorio<TipoAdministrado> {
  crear(datos: DatosDeTipoNuevo, actor: Actor): Promise<TipoAdministrado>
  actualizarTipo(id: Id, cambios: { nombre: string; categoria?: string; subtipo?: string; tiempoAI: number; tiempoAC: number; tiempoCE: number; descripcion?: string; requiereDigitalizacion?: boolean }, actor: Actor): Promise<TipoAdministrado>
  actualizarGerencias(id: Id, gerenciaIds: readonly Id[], actor: Actor): Promise<TipoAdministrado>
  /** Deja una sola gerencia responsable y fija los años en Archivo Activo y Central y la disposición final. */
  actualizarResponsableYTemporalidad(id: Id, datos: { gerenciaId: Id; aniosActivo: number; aniosCentral: number; disposicionFinal: DisposicionFinal }, actor: Actor): Promise<TipoAdministrado>
  /** Reemplaza la lista de campos. Los datos fijos del documento deben seguir en ella, solo cambian de lugar. */
  actualizarCampos(id: Id, filas: readonly FilaDeCamposDeTipo[], actor: Actor): Promise<TipoAdministrado>
  /** Solo si el tipo no tiene documentos ni solicitudes. */
  eliminar(id: Id, actor: Actor): Promise<void>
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
  | 'archivosEntregados'
  | 'prioridad'
>

/**
 * Las escrituras validan permiso y estado, y dejan su evento de auditoría.
 * Las acciones en grupo se aplican enteras o no se aplican. Rechazan con
 * `ErrorServicio` si la acción no está permitida.
 */
export interface RepositorioSolicitudes extends Repositorio<Solicitud> {
  crear(nueva: NuevaSolicitud, actor: Actor): Promise<Solicitud>
  recibir(ids: readonly Id[], datos: { ubicacionTemporal: string | null; recoleccion?: RecoleccionFisica }, actor: Actor): Promise<Solicitud[]>
  /** El Supervisor corrige la fecha y hora en que se recogieron los documentos físicos; queda en el historial. */
  corregirRecoleccion(id: Id, fechaHora: string, actor: Actor): Promise<Solicitud>
  /** En una digital, reemplaza el folio automático por el escrito; con `null` vuelve a ser la cantidad de documentos. */
  corregirFolio(id: Id, folio: string | null, actor: Actor): Promise<Solicitud>
  /** Los minutos por documento que se esperan de cada actividad. */
  tiemposEstandar(): Promise<TiempoEstandar[]>
  guardarTiemposEstandar(tiempos: readonly TiempoEstandar[], actor: Actor): Promise<TiempoEstandar[]>
  /** Cambia el estándar de una etapa solo para esta solicitud; con `null` vuelve al calculado. */
  fijarEstandar(id: Id, actividad: ActividadMedida, minutos: number | null, actor: Actor): Promise<Solicitud>
  /** Anota una incidencia en la etapa actual o, si se indica, en una por la que ya pasó. */
  anotarObservacion(id: Id, observacion: { motivo: string; texto: string; etapa?: string }, actor: Actor): Promise<Solicitud>
  /** Un Supervisor devuelve la solicitud completa de Control de Calidad a Producción, diciendo por qué. */
  devolverAProduccion(id: Id, motivo: string, actor: Actor, atendieronIds?: readonly Id[]): Promise<Solicitud>
  /** Un Supervisor marca (o desmarca) la solicitud completa como conforme en Control de Calidad. */
  verificarCalidad(id: Id, conforme: boolean, actor: Actor): Promise<Solicitud>
  asignar(ids: readonly Id[], responsableId: Id, actor: Actor): Promise<Solicitud[]>
  /** Asigna o reasigna desde Operaciones a Supervisor, Auxiliar o Administrador, sin el requisito de reemplazo. */
  asignarDesdeOperaciones(ids: readonly Id[], responsableId: Id, actor: Actor): Promise<Solicitud[]>
  /**
   * El Supervisor elige quiénes lo reemplazan ahora para asignar solicitudes (una lista vacía es «nadie»). Solo vale
   * elegir Auxiliares activos de su lista, la que define el administrador. Devuelve los elegidos.
   */
  designarReemplazos(ids: readonly Id[], actor: Actor): Promise<Usuario[]>
  cambiarUbicacion(ids: readonly Id[], ubicacionTemporal: string, actor: Actor): Promise<Solicitud[]>
  cancelar(id: Id, motivo: string, actor: Actor): Promise<Solicitud>
  comenzarRegistro(id: Id, actor: Actor): Promise<Solicitud>
  /**
   * Producción → Control de Calidad. La pasa quien la trabajó (el responsable) o el Supervisor, y la revisa el Supervisor elegido, que
   * pasa a ser su responsable. Exige al menos un documento, todos completos (y, si es física, con la caja de Producción).
   */
  /** Con `documentoIds` pasan solo esos y la solicitud queda repartida; el historial dice quién los sacó. */
  /** El Supervisor corrige cuántos documentos tiene la entrega. */
  corregirCantidad(id: Id, cantidad: number, actor: Actor): Promise<Solicitud>
  enviarACalidad(id: Id, actor: Actor, documentoIds?: readonly Id[]): Promise<Solicitud>
  /**
   * Control de Calidad → Digitalización. La pasa el Supervisor que la revisó y elige quién digitaliza. Exige los datos completos y,
   * si es física, la caja de Control de Calidad.
   */
  /** Con `documentoIds` pasan solo esos, a cargo de `responsableId`. */
  enviarADigitalizacion(id: Id, responsableId: Id, actor: Actor, atendieronIds?: readonly Id[], documentoIds?: readonly Id[]): Promise<Solicitud>
  /**
   * Digitalización → Archivo. La pasa quien digitalizó o el Supervisor, y elige el responsable y el destino (Archivo Intermedio o
   * Custodia Externa). Exige el PDF de cada documento y, si es física, la caja de Digitalización. Los documentos quedan publicados.
   */
  /** Con `documentoIds` pasan solo esos: la solicitud sigue en Digitalización hasta que pase el último. Sin ellos, pasa toda. */
  enviarAlArchivo(id: Id, responsableId: Id, destino: DestinoDeArchivo, actor: Actor, caja?: { caja: string; contenedor: string }, documentoIds?: readonly Id[]): Promise<Solicitud>
  /**
   * El responsable de Producción cierra la fase de registro. Los documentos
   * quedan en estado `por_digitalizar`, listos para Digitalización.
   * La solicitud pasa a `en_digitalizacion`.
   */
  completarRegistro(id: Id, actor: Actor): Promise<Solicitud>
  /** Vuelve a «En proceso» una solicitud ya finalizada que todavía no está completada, para registrar más documentos. */
  reabrirRegistro(id: Id, actor: Actor): Promise<Solicitud>
}

/**
 * Guardar y registrar crean el documento si no se indica `id`, o actualizan el que se indica. El código de
 * barras, el gestor y la fecha de registro los pone el sistema. Validan permiso, estado y datos, y dejan su
 * evento de auditoría. Rechazan con `ErrorServicio`.
 */
export interface RepositorioDocumentos extends Repositorio<Documento> {
  /** Lo que dice cada documento por dentro, por id. Hoy es texto de ejemplo; mañana saldrá del OCR. */
  contenidos(): Promise<Record<Id, string>>
  /** Guarda como borrador (o actualiza uno): pide lo mínimo. */
  guardar(datos: DatosDocumento, actor: Actor, id?: Id): Promise<Documento>
  /** Guarda y lo pasa a su siguiente estado: pide todo lo obligatorio, caja y contenedor incluidos. */
  registrar(datos: DatosDocumento, actor: Actor, id?: Id): Promise<Documento>
  /** Otros documentos del mismo tipo que coinciden en todos sus campos identificadores. Solo avisa. */
  buscarDuplicados(datos: DatosDocumento, excluirId?: Id): Promise<Documento[]>
  /** Deja constancia en el historial de que se imprimió la etiqueta. */
  imprimirEtiqueta(id: Id, actor: Actor): Promise<void>
  /** Digitalización: anota el PDF cargado (solo PDF). Con el primero, el documento pasa a «en digitalización». */
  /** Quita el PDF cargado por error: el documento sigue y vuelve a quedar por digitalizar. */
  quitarPdf(id: Id, actor: Actor): Promise<Documento>
  cargarPdf(id: Id, pdf: Pick<PdfDelDocumento, 'nombre' | 'tamano' | 'paginas'>, actor: Actor): Promise<Documento>
  /** Guarda el texto leído de un PDF. Si mientras tanto se quitó o se reemplazó ese PDF, no guarda nada. */
  guardarTranscripcion(id: Id, pdf: Pick<PdfDelDocumento, 'nombre' | 'fecha'>, transcripcion: TranscripcionDelPdf, actor: Actor): Promise<void>
  /**
   * Archivo Intermedio → Archivo Final (Archivo Final): salen solo los documentos indicados, con la misma remesa. Sin `cajaExterna`
   * viajan en su propia caja; sin `contenedor`, cada uno conserva su cosido. Lo hacen el Supervisor, los Auxiliares o el administrador.
   */
  despacharAArchivoExterno(ids: readonly Id[], datos: { cajaExterna?: string; contenedor?: string; responsableId?: Id }, actor: Actor): Promise<Documento[]>
  /**
   * Organizar las cajas en Archivo Intermedio: pone documentos en una caja y un cosido, o con `null` los saca de su caja.
   * La caja tiene que ser de la gerencia de los documentos.
   */
  moverEnArchivoIntermedio(ids: readonly Id[], destino: { cajaId: Id; contenedor: string } | null, actor: Actor): Promise<Documento[]>
}

export interface MovimientoDocumento {
  documentoId: Id
  contenedor: string
}

export type CambiosDeCaja = Partial<Pick<Caja, 'gerenciaId' | 'codigoAnterior' | 'proceso' | 'ubicacion' | 'descripcion' | 'precinto1' | 'precinto2'>>

export interface RepositorioCajas extends Repositorio<Caja> {
  /** El número de 9 dígitos lo genera el sistema. */
  crear(datos: DatosCaja, actor: Actor): Promise<Caja>
  actualizar(id: Id, datos: CambiosDeCaja, actor: Actor): Promise<Caja>
  /** Marca la caja como llena: no se le meten documentos hasta reabrirla. Solo con documentos de Archivo Intermedio. */
  marcarCerrada(id: Id, actor: Actor): Promise<Caja>
  reabrir(id: Id, actor: Actor): Promise<Caja>
  /** Solo una caja vacía: con documentos se perdería dónde están. */
  eliminar(id: Id, actor: Actor): Promise<void>
  cerrar(params: { cajaOrigenId: Id; cajaDestinoId: Id; movimientos: MovimientoDocumento[] }, actor: Actor): Promise<{ cajaOrigen: Caja; cajaDestino: Caja; documentos: Documento[] }>
  /** Deja constancia en el historial de que se imprimió la etiqueta. */
  imprimirEtiqueta(id: Id, actor: Actor): Promise<void>
}

/** El escaneo que subió Digitalización para un documento. */
export interface DatosEscaneo {
  numero: number
  nombreArchivo: string
  tipo: Escaneo['tipo']
  hashArchivo: string
  totalPaginas: number
}

/** Cómo salió la limpieza de una página. Con `estado: 'error'`, `motivoError` dice por qué. */
export interface ResultadoPagina {
  indice: number
  estado: 'limpia' | 'dudosa' | 'error'
  confianza?: number | null
  razones?: string[]
  hashOriginal?: string | null
  hashLimpia?: string | null
  motivoError?: string
}

/** Una página corregida a mano: qué se hizo y cómo quedó. */
export interface CorreccionPagina {
  indice: number
  /** En palabras: «Giró 90° a la derecha». Va al historial. */
  descripcion: string
  hashCorregida: string | null
}

/**
 * Las escrituras de la digitalización. Validan permiso (solo Digitalización) y estado, aplican el cambio de
 * estado automático (por digitalizar → en digitalización → en calidad, sin aprobación manual) y dejan su
 * evento de auditoría. Rechazan con `ErrorServicio`.
 */
export interface RepositorioDigitalizacion {
  /** Registra el escaneo subido, crea sus páginas pendientes y pone el documento en limpieza. */
  iniciarLimpieza(documentoId: Id, escaneo: DatosEscaneo, actor: Actor): Promise<Documento>
  registrarPagina(documentoId: Id, resultado: ResultadoPagina, actor: Actor): Promise<Pagina>
  /**
   * Cierra la limpieza: «limpio», «limpio con avisos» o «con error». Si no hubo error, el documento pasa solo a
   * Calidad.
   */
  terminarLimpieza(documentoId: Id, actor: Actor): Promise<Documento>
  cancelarLimpieza(documentoId: Id, actor: Actor, motivo?: string): Promise<Documento>
  reintentarLimpieza(documentoId: Id, actor: Actor): Promise<Documento>
  /** Marca la página y el documento como «corregido a mano» y lo deja en el historial. */
  registrarCorreccion(documentoId: Id, correccion: CorreccionPagina, actor: Actor): Promise<Documento>
  eliminarPagina(documentoId: Id, paginaId: Id, actor: Actor): Promise<Documento>
  restaurarPagina(documentoId: Id, paginaId: Id, actor: Actor): Promise<Documento>
  moverPagina(documentoId: Id, paginaId: Id, posicion: number, actor: Actor): Promise<Documento>
  /** Un documento que Calidad devolvió por la imagen y se corrigió a mano no avanza solo: lo envía la persona. */
  enviarACalidad(documentoId: Id, actor: Actor): Promise<Documento>
  /** La misma transición desde Operaciones; permite Supervisor, Auxiliar o Administrador y conserva la validación del estado. */
  enviarACalidadDesdeOperaciones(documentoId: Id, actor: Actor): Promise<Documento>
  /**
   * Vuelve el documento a «Por digitalizar» para que se suba un escaneo nuevo.
   * El escaneo anterior y sus originales quedan intactos en el almacén.
   * El motivo (y la página, si se indica) quedan visibles en la cola.
   */
  marcarReescanear(documentoId: Id, actor: Actor, motivo?: string | null): Promise<Documento>
  /**
   * Registra que una página fue reemplazada con un nuevo escaneo.
   * El original anterior y su limpia quedan guardados; se puede deshacer con `restaurarPaginaAnterior`.
   */
  reemplazarPagina(documentoId: Id, paginaId: Id, resultado: ResultadoPagina, actor: Actor, motivo?: string | null): Promise<Pagina>
  /** Deshace el último reemplazo de página, restaurando el original anterior. */
  restaurarPaginaAnterior(documentoId: Id, paginaId: Id, resultado: ResultadoPagina, actor: Actor): Promise<Pagina>
  /**
   * Inserta una página nueva en la posición indicada (renumerando las siguientes).
   * El nuevo índice del almacén se indica en `resultado.indice`.
   */
  insertarPagina(documentoId: Id, posicion: number, resultado: ResultadoPagina, actor: Actor): Promise<Documento>
}

/** Lo que se pide al devolver un documento a Digitalización. */
export interface DatosDevolucion {
  /** Obligatorio: qué debe corregir Digitalización. */
  motivo: string
  /** Página con el problema, si se puede señalar una. */
  paginaNumero: number | null
}

/** Lo que cambió al aprobar: el documento y, si avanzaron con él, su caja y su solicitud (`null` si no cambiaron). */
export interface ResultadoAprobacion {
  documento: Documento
  caja: Caja | null
  solicitud: Solicitud | null
}

/**
 * Las decisiones de Calidad: una sola por documento, sin segundas aprobaciones. Validan permiso (solo Calidad) y
 * estado, aplican el cambio de estado y dejan su evento de auditoría. Rechazan con `ErrorServicio`.
 */
/** Lo que cambia al aprobar un lote completo. */
export interface ResultadoAprobacionLote {
  lote: Lote
  /** Los documentos que se publicaron con el lote. */
  documentos: Documento[]
  /** Las cajas y solicitudes que quedaron aprobadas o completadas por este motivo. */
  cajas: Caja[]
  solicitudes: Solicitud[]
}

export interface RepositorioCalidad {
  /** Una sola aprobación: publica todos los documentos «En calidad» del lote. Los devueltos quedan fuera del lote. */
  aprobarLote(loteId: Id, actor: Actor): Promise<ResultadoAprobacionLote>
  /** Aprueba desde Operaciones con los mismos requisitos del lote, para Supervisor, Auxiliar o Administrador. */
  aprobarLoteDesdeOperaciones(loteId: Id, actor: Actor): Promise<ResultadoAprobacionLote>
  /** El documento pasa a «publicado»: queda visible para la búsqueda. Su caja y su solicitud avanzan si corresponde. */
  aprobar(documentoId: Id, actor: Actor): Promise<ResultadoAprobacion>
  /** El documento pasa a «observado por imagen» y vuelve a Digitalización, con una observación abierta con el motivo. */
  devolver(documentoId: Id, datos: DatosDevolucion, actor: Actor): Promise<{ documento: Documento; observacion: Observacion }>
}

/** Lo que se escribe para agregar un usuario: lo demás (estado, permisos de su gerencia principal) lo pone el servicio. */
export interface DatosDeUsuarioNuevo {
  llave: string
  nombre: string
  /** Su gerencia principal. */
  gerenciaId: Id
  rol: Rol
  accesos: AccesosDeUsuario
}

/** Los permisos de un usuario en una gerencia. */
export type PermisoDeGerencia = Omit<Permiso, 'usuarioId'>

/**
 * Usuarios de Configuración › Seguridad. Solo el administrador cambia algo; los cambios se rechazan con un mensaje claro y
 * dejan su evento de auditoría. Inhabilitar solo cambia el estado: el usuario y su historia siguen existiendo.
 */
/** Todo lo que se puede cambiar de un usuario desde la ventana «Editar usuario». */
export interface DatosDeUsuarioEditado {
  llave: string
  nombre: string
  gerenciaPrincipalId: Id
  /** Si se manda, reemplaza todas las gerencias de la persona con sus permisos (una sola principal) y manda sobre `gerenciaPrincipalId`. */
  gerencias?: readonly PermisoDeGerencia[]
  rol: Rol
  activo: boolean
  /** Solo para un Supervisor: los Auxiliares que lo ayudan. Si no se manda, queda como estaba. */
  auxiliaresIds?: readonly Id[]
}

export interface RepositorioUsuariosAdministrados extends Repositorio<UsuarioAdministrado> {
  crear(datos: DatosDeUsuarioNuevo, actor: Actor): Promise<UsuarioAdministrado>
  /** Cambia el rol principal y los accesos. Para cambiar también la llave, los nombres, la gerencia principal y el estado, de un solo paso, `editar`. */
  actualizar(id: Id, cambios: { rol: Rol; accesos: AccesosDeUsuario }, actor: Actor): Promise<UsuarioAdministrado>
  /** Reemplaza las gerencias del usuario con sus permisos. Exactamente una es la principal. */
  /** Cambia llave, nombres, gerencia principal, rol y estado de una vez: o se aplica todo o nada. Cada cambio deja su evento. */
  editar(id: Id, datos: DatosDeUsuarioEditado, actor: Actor): Promise<UsuarioAdministrado>
  actualizarGerencias(id: Id, filas: readonly PermisoDeGerencia[], actor: Actor): Promise<UsuarioAdministrado>
  /** Las gerencias que, además de la principal, puede consultar la persona. */
  cambiarVisualizacion(id: Id, adicionales: readonly Id[], actor: Actor): Promise<UsuarioAdministrado>
  /** Inhabilita (`false`) o habilita (`true`). Un usuario inhabilitado ya no se puede elegir para entrar a la demo. */
  cambiarEstado(id: Id, activo: boolean, actor: Actor): Promise<UsuarioAdministrado>
}

/**
 * La lista de tipos de contenedor que se ofrece al registrar un documento («Cosido» siempre está). Solo es la lista de
 * opciones: cada documento guarda su contenedor como texto, así que cambiar la lista no cambia lo ya guardado.
 */
export interface RepositorioTiposContenedor {
  listar(): Promise<string[]>
  /** Agrega el nombre si no está (sin distinguir mayúsculas ni tildes). Devuelve la lista y el nombre tal como quedó en ella. */
  agregar(nombre: string, actor: Actor): Promise<{ lista: string[]; nombre: string }>
  /** Reemplaza la lista con los valores separados por «;». «Cosido» no se puede quitar. */
  reemplazar(valores: string, actor: Actor): Promise<string[]>
}

/**
 * Los cosidos (contenedores) de las cajas, con su código de barras. El código lo asigna el sistema. Un cosido recibe su
 * registro al guardar un documento con caja y cosido, o la primera vez que se imprime su etiqueta.
 */
/** Un cosido que se pide por su caja y su texto («Cosido 03»). */
export interface CocidoPedido {
  cajaId: Id
  texto: string
}

/** Lo que se escribe al crear una carpeta de proceso. */
export interface NuevaCarpeta {
  /** El `id` del tipo de carpeta. */
  tipo: Id
  numeroProceso: string
  nombre: string
  descripcion: string
}

/** Lo que se escribe al crear o editar un tipo de carpeta. */
export type DatosDeTipoDeCarpeta = Pick<TipoDeCarpeta, 'nombre' | 'prefijo' | 'descripcion' | 'tiposPermitidos'>

/** Los tipos de carpeta de proceso (plantillas): los administra el administrador. */
export interface RepositorioTiposDeCarpeta extends Repositorio<TipoDeCarpeta> {
  crear(datos: DatosDeTipoDeCarpeta, actor: Actor): Promise<TipoDeCarpeta>
  editar(id: Id, datos: DatosDeTipoDeCarpeta, actor: Actor): Promise<TipoDeCarpeta>
  /** Solo se elimina un tipo que ninguna carpeta usa. */
  eliminar(id: Id, actor: Actor): Promise<void>
}

/** Las categorías documentales: se crean, se editan y se eliminan solo si ningún tipo documental las usa. Solo el administrador. */
export interface RepositorioCategorias extends Repositorio<CategoriaDocumental> {
  crear(datos: Pick<CategoriaDocumental, 'nombre' | 'descripcion'>, actor: Actor): Promise<CategoriaDocumental>
  /** Si cambia el nombre, los tipos de la categoría pasan a llamarse con el nombre nuevo. Los documentos no se tocan. */
  editar(id: Id, datos: Pick<CategoriaDocumental, 'nombre' | 'descripcion'>, actor: Actor): Promise<CategoriaDocumental>
  eliminar(id: Id, actor: Actor): Promise<void>
}

/** Lo que se escribe al pedir prestados uno o varios documentos. */
export interface NuevoPrestamo {
  documentoIds: Id[]
  /** Para qué se necesitan; opcional. */
  motivo?: string
  /** Para cuándo los necesita; opcional. */
  fechaRequerida?: string | null
}

/** Los préstamos de documentos físicos: se piden desde Búsqueda y Archivo los atiende en Operaciones. */
export interface RepositorioPrestamos extends Repositorio<Prestamo> {
  /** Cualquier persona pide; los documentos deben ser físicos y estar en Archivo Intermedio. */
  solicitar(datos: NuevoPrestamo, actor: Actor): Promise<Prestamo>
  /** El Supervisor (o el Administrador) decide quién del equipo atiende el pedido; `null` lo deja sin asignar. */
  asignar(id: Id, responsableId: Id | null, actor: Actor): Promise<Prestamo>
  /** Archivo toma el pedido y empieza a reunir los documentos. */
  tomar(id: Id, actor: Actor, responsableId?: Id): Promise<Prestamo>
  /** Archivo anota cómo va cada documento: hallado y completo, o no (con el motivo). */
  marcarDocumento(id: Id, documentoId: Id, estado: EstadoItemDePrestamo, motivo: string | undefined, actor: Actor): Promise<Prestamo>
  /** Entrega los documentos listos; los no disponibles quedan fuera del préstamo. Exige indicar adónde van. */
  entregar(id: Id, datos: { destino: string; recibidoPor: string; fechaLimite?: string | null; fechaEntrega?: string | null }, actor: Actor): Promise<Prestamo>
  /** Archivo recibe de vuelta lo prestado. */
  registrarDevolucion(id: Id, actor: Actor): Promise<Prestamo>
  /** Quien pidió (o Archivo) cancela un pedido que todavía no se entregó. */
  cancelar(id: Id, actor: Actor): Promise<Prestamo>
}

/** Las carpetas de proceso: agrupan por asunto documentos de distintas solicitudes y cajas, sin moverlos. */
export interface RepositorioCarpetas extends Repositorio<Carpeta> {
  /** El código `EXP-000000` lo asigna el sistema. */
  crear(datos: NuevaCarpeta, actor: Actor): Promise<Carpeta>
  /** Activa, en auditoría o cerrada. */
  cambiarEstado(id: Id, estado: EstadoCarpeta, actor: Actor): Promise<Carpeta>
  /** Corrige el tipo, el número de proceso, el nombre o la descripción. El código EXP- no cambia. */
  editar(id: Id, datos: NuevaCarpeta, actor: Actor): Promise<Carpeta>
  /** Elimina la carpeta. Sus documentos no se borran: quedan sin carpeta. Queda constancia en el historial. */
  eliminar(id: Id, actor: Actor): Promise<void>
  /**
   * Agrega documentos a la carpeta. Un documento está en una sola carpeta: si ya está en otra, solo pasa con `mover`.
   * Devuelve cuántos se agregaron.
   */
  agregarDocumentos(id: Id, documentoIds: readonly Id[], actor: Actor, opciones?: { mover?: boolean }): Promise<number>
  /** Saca el documento de la carpeta; el documento no se borra ni se mueve. */
  quitarDocumento(id: Id, documentoId: Id, actor: Actor): Promise<void>
}

export interface RepositorioContenedores extends Repositorio<Contenedor> {
  /** El Supervisor crea un contenedor (cosido) dentro de una caja; el número lo escribe él. */
  crear(datos: { cajaId: Id; texto: string }, actor: Actor): Promise<Contenedor>
  /** Quita un cosido de una caja; solo si está vacío. */
  eliminar(cajaId: Id, texto: string, actor: Actor): Promise<void>
  /**
   * Cada cosido tal como está o, si aún no tiene registro, con el código que recibiría al imprimirlo. Con varios cosidos
   * nuevos, los códigos son consecutivos y salen en el mismo orden en que se asignarán al imprimir.
   */
  previsualizar(cocidos: readonly CocidoPedido[]): Promise<VistaPreviaDeContenedor[]>
  /** Asigna el código a los que todavía no lo tienen, en el mismo orden, y deja los eventos en la bitácora. */
  imprimirEtiquetas(cocidos: readonly CocidoPedido[], actor: Actor): Promise<Contenedor[]>
}

/** Lo que se anota al descargar documentos para una auditoría. */
export interface DatosDeRecuperacion {
  /** La planilla que se subió. */
  archivo: string
  valores: number
  /** Documentos que salieron en el ZIP. */
  documentos: number
  /** Valores que no encontraron nada. */
  sinResultados: number
  /** Documentos que salieron como ficha de texto, sin PDF. */
  fichas: number
}

/** La recuperación de documentos para auditoría deja constancia de quién descargó qué. */
export interface RepositorioRecuperaciones {
  registrar(datos: DatosDeRecuperacion, actor: Actor): Promise<void>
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
  usuariosAdministrados: RepositorioUsuariosAdministrados
  gerencias: RepositorioGerencias
  permisos: Repositorio<Permiso & { id: Id }>
  proveedores: Repositorio<Proveedor>
  campos: Repositorio<Campo>
  camposAdministrados: RepositorioCamposAdministrados
  tiposDocumentales: Repositorio<TipoDocumental>
  tiposAdministrados: RepositorioTiposAdministrados
  tiposContenedor: RepositorioTiposContenedor
  retencion: Repositorio<TablaRetencion & { id: Id }>
  solicitudes: RepositorioSolicitudes
  documentos: RepositorioDocumentos
  cajas: RepositorioCajas
  contenedores: RepositorioContenedores
  carpetas: RepositorioCarpetas
  prestamos: RepositorioPrestamos
  tiposDeCarpeta: RepositorioTiposDeCarpeta
  categorias: RepositorioCategorias
  recuperaciones: RepositorioRecuperaciones
  paginas: Repositorio<Pagina>
  escaneos: Repositorio<Escaneo>
  digitalizacion: RepositorioDigitalizacion
  calidad: RepositorioCalidad
  lotes: Repositorio<Lote>
  observaciones: Repositorio<Observacion>
  historial: Repositorio<EventoHistorial>
  errores: Repositorio<RegistroError>
  vinculos: Repositorio<Vinculo>
  ordenesRecogida: Repositorio<OrdenRecogida>
  ordenesTransporte: Repositorio<OrdenTransporte>
  obtenerCatalogos(): Promise<Catalogos>
  /** Vuelve a los datos de ejemplo iniciales. Solo existe en el mockup. */
  restablecerDatos(): Promise<void>
  ocr: OcrService
  /** El servicio local que limpia las imágenes: lo usa la cola de digitalización. */
  limpieza: LimpiezaService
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
