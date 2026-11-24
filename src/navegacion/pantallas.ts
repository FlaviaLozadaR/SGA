import {
  Archive,
  BarChart3,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  FileSearch,
  FileText,
  Files,
  Home,
  ListTree,
  ListTodo,
  FileSpreadsheet,
  Inbox,
  Layers,
  Settings2,
  type LucideIcon,
  PackageCheck,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Timer,
  Truck,
  Upload,
} from 'lucide-react'
import { PERMISOS_DE_CAJAS, ROLES, ROLES_COLABORADORES, type Rol } from '@/modelo'

export type SeccionMenu = 'General' | 'Vista general' | 'Configuración' | 'Documentos' | 'Solicitudes' | 'Registro' | 'Digitalización' | 'Calidad' | 'Consulta' | 'Archivo' | 'Sistema'

export const ORDEN_SECCIONES: SeccionMenu[] = [
  'General',
  'Vista general',
  'Configuración',
  'Documentos',
  'Solicitudes',
  'Registro',
  'Digitalización',
  'Calidad',
  'Consulta',
  'Archivo',
  'Sistema',
]

export interface Pantalla {
  id: string
  /** Número en la tabla de pantallas de `docs/contexto.md`. */
  numero: number
  /** Ruta de React Router. */
  ruta: string
  /** No aparece en el menú: se llega desde otra pantalla. */
  fueraDelMenu?: boolean
  /** Roles para los que la pantalla existe pero no sale en el menú: se llega desde otra pantalla. */
  ocultaEnMenu?: readonly Rol[]
  /** Para el Auxiliar solo existe mientras el Supervisor lo tenga designado de reemplazo. */
  conReemplazo?: boolean
  /**
   * Para una pantalla fuera del menú: el id de la opción del menú que se marca como activa mientras se está aquí
   * (por rol, si cambia según quién la ve). Por ejemplo, el detalle de una solicitud marca «Mis solicitudes».
   */
  activaEn?: string | Partial<Record<Rol, string>>
  /** Usa todo el ancho disponible, para pantallas de dos columnas como el registro. */
  anchoCompleto?: boolean
  titulo: string
  /** Texto corto para el menú, si el título no cabe o no se entiende fuera de contexto. */
  tituloMenu?: string
  descripcion: string
  roles: readonly Rol[]
  seccion: SeccionMenu
  icono: LucideIcon
  /** Parte del orden de construcción en la que se implementa. */
  parte: number
}

/**
 * Catálogo único de pantallas: de aquí salen el menú por rol, las rutas y el
 * control de acceso. Dar o quitar una pantalla a un rol se hace solo editando `roles`.
 */
export const PANTALLAS: readonly Pantalla[] = [
  {
    id: 'inicio',
    numero: 1,
    ruta: '/',
    titulo: 'Inicio',
    descripcion: 'Bandeja con lo pendiente de cada persona y contadores.',
    roles: ROLES,
    seccion: 'General',
    icono: Home,
    parte: 2,
  },
  {
    id: 'nueva-solicitud',
    numero: 2,
    ruta: '/solicitudes/nueva',
    titulo: 'Nueva entrega',
    descripcion: 'Registra una entrega digital (con sus PDF) o física (con su ubicación). El código y la fecha los genera el sistema.',
    roles: [...ROLES_COLABORADORES, 'gestor', 'usuario', 'administrador'],
    // Se llega desde el botón «Nueva entrega» de Entrega documental, de Solicitudes y del Inicio.
    fueraDelMenu: true,
    conReemplazo: true,
    activaEn: 'entrega-documental',
    seccion: 'Solicitudes',
    icono: FilePlus2,
    parte: 3,
  },
  {
    id: 'solicitudes',
    numero: 3,
    ruta: '/solicitudes',
    titulo: 'Solicitudes',
    descripcion: 'Todas las solicitudes, con filtro Todas, Mías o Por asignar: recíbelas, asígnalas y organiza sus vagones.',
    roles: ROLES_COLABORADORES,
    seccion: 'Solicitudes',
    icono: ClipboardList,
    parte: 3,
  },
  {
    id: 'detalle-solicitud',
    numero: 4,
    ruta: '/solicitudes/:id',
    activaEn: { colaborador: 'solicitudes', auxiliar: 'solicitudes', administrador: 'nuevo-documento' },
    fueraDelMenu: true,
    titulo: 'Detalle de solicitud',
    descripcion: 'Documentos de la solicitud y el estado de cada uno.',
    roles: [...ROLES_COLABORADORES, 'administrador'],
    seccion: 'Solicitudes',
    icono: ListTodo,
    parte: 3,
  },
  {
    id: 'registro',
    numero: 5,
    ruta: '/registro',
    // Ya no está en el menú: se llega desde «Crear registro» en Inicio y desde «Agregar documento» en cada solicitud.
    activaEn: { colaborador: 'solicitudes', auxiliar: 'solicitudes', administrador: 'nuevo-documento' },
    fueraDelMenu: true,
    titulo: 'Crear documento',
    descripcion: 'Formulario con campos sugeridos por OCR para validar; caja temporal o definitiva en la misma pantalla.',
    roles: [...ROLES_COLABORADORES, 'administrador'],
    seccion: 'Registro',
    icono: FileSearch,
    anchoCompleto: true,
    parte: 4,
  },
  {
    id: 'registro-lote',
    numero: 5,
    ruta: '/registro-lote',
    activaEn: { colaborador: 'solicitudes', auxiliar: 'solicitudes', administrador: 'nuevo-documento' },
    fueraDelMenu: true,
    anchoCompleto: true,
    titulo: 'Registro en lote',
    descripcion: 'Carga múltiple de archivos con OCR en paralelo y revisión guiada.',
    roles: [...ROLES_COLABORADORES, 'administrador'],
    seccion: 'Registro',
    icono: Boxes,
    parte: 4,
  },
  {
    id: 'cajas',
    numero: 6,
    ruta: '/cajas',
    titulo: 'Cajas y contenedores',
    descripcion: 'Crear o elegir caja, ver quién la trabaja y mover varios documentos a la vez.',
    roles: [...PERMISOS_DE_CAJAS.ver],
    seccion: 'Registro',
    icono: Boxes,
    parte: 5,
  },
  {
    id: 'detalle-caja',
    numero: 6,
    ruta: '/cajas/:id',
    activaEn: 'cajas',
    fueraDelMenu: true,
    titulo: 'Detalle de caja',
    descripcion: 'Datos de la caja, contenedores agrupados y cierre de caja temporal.',
    roles: [...PERMISOS_DE_CAJAS.ver],
    seccion: 'Registro',
    icono: Boxes,
    parte: 5,
  },
  {
    id: 'etiqueta',
    numero: 7,
    ruta: '/etiquetas',
    titulo: 'Etiqueta',
    descripcion: 'Vista previa e impresión de la etiqueta con código de barras.',
    roles: [...PERMISOS_DE_CAJAS.imprimir_etiqueta],
    seccion: 'Registro',
    icono: Tag,
    parte: 5,
  },
  {
    id: 'cola-digitalizacion',
    numero: 8,
    ruta: '/digitalizacion',
    titulo: 'Cola de digitalización',
    descripcion: 'Documentos con su escaneo: el sistema los limpia solo y los pasa a Calidad. Producción y Archivo Central ven el estado.',
    // Producción y Archivo Central solo ven cómo va cada documento; subir y corregir es de Digitalización.
    roles: ROLES_COLABORADORES,
    seccion: 'Digitalización',
    icono: ScanLine,
    parte: 6,
  },
  {
    id: 'limpieza',
    numero: 9,
    ruta: '/digitalizacion/limpieza',
    titulo: 'Limpieza y revisión',
    descripcion: 'Antes y después de la limpieza automática. Solo por si quedó mal: corregir a mano, eliminar o reordenar páginas.',
    roles: ROLES_COLABORADORES,
    seccion: 'Digitalización',
    icono: Sparkles,
    // Se entra desde cada documento de la Cola de digitalización, no desde el menú.
    fueraDelMenu: true,
    activaEn: 'cola-digitalizacion',
    anchoCompleto: true,
    parte: 6,
  },
  {
    id: 'subida',
    numero: 10,
    ruta: '/digitalizacion/subida',
    titulo: 'Subida a caja',
    descripcion: 'Cargar los archivos de una caja (sustituye a la migración): verde si está bien, rojo con observación.',
    roles: ROLES_COLABORADORES,
    seccion: 'Digitalización',
    icono: Upload,
    parte: 6,
  },
  {
    id: 'calidad',
    numero: 11,
    ruta: '/calidad',
    titulo: 'Control de calidad',
    descripcion: 'Lotes pendientes de aprobar (una sola aprobación por lote) y documentos devueltos o sueltos.',
    // Se mantiene la matriz existente: solo Calidad entra. Los demás roles ven el estado del documento en sus pantallas.
    roles: ROLES_COLABORADORES,
    seccion: 'Calidad',
    icono: ClipboardCheck,
    parte: 7,
  },
  {
    id: 'lote-calidad',
    numero: 11,
    ruta: '/calidad/lotes/:id',
    titulo: 'Lote en calidad',
    descripcion: 'Resumen del lote, sus documentos y una sola aprobación; o revisión documento por documento.',
    roles: ROLES_COLABORADORES,
    seccion: 'Calidad',
    icono: ClipboardCheck,
    activaEn: 'calidad',
    fueraDelMenu: true,
    parte: 7,
  },
  {
    id: 'revision-calidad',
    numero: 11,
    ruta: '/calidad/:id',
    titulo: 'Revisión de calidad',
    descripcion: 'Páginas antes y después de la limpieza, datos registrados y la decisión: aprobar o devolver con motivo.',
    roles: ROLES_COLABORADORES,
    seccion: 'Calidad',
    icono: ClipboardCheck,
    activaEn: 'calidad',
    fueraDelMenu: true,
    parte: 7,
  },
  {
    id: 'busqueda',
    numero: 12,
    ruta: '/busqueda',
    titulo: 'Búsqueda',
    descripcion: 'Un solo cuadro de texto, filtros y contador de documentos por filtro.',
    roles: [...ROLES_COLABORADORES, 'gestor', 'usuario'],
    seccion: 'Consulta',
    icono: Search,
    parte: 8,
  },
  {
    id: 'retencion',
    numero: 15,
    ruta: '/retencion',
    titulo: 'Tabla de retención',
    descripcion: 'Tiempos AI/AC/CE por tipo documental y documentos próximos a pasar de proceso.',
    // Se quitó del menú de Archivo Central: ningún rol la ve por ahora.
    roles: [],
    seccion: 'Archivo',
    icono: Timer,
    parte: 10,
  },
  {
    id: 'ordenes',
    numero: 17,
    ruta: '/ordenes',
    titulo: 'Órdenes de recogida y transporte',
    tituloMenu: 'Órdenes',
    descripcion: 'Generar, transferir, anular y verificar órdenes de movimiento de cajas.',
    // Se quitó del menú de Archivo Central: ningún rol la ve por ahora.
    roles: [],
    seccion: 'Archivo',
    icono: Truck,
    parte: 10,
  },
  {
    id: 'administracion',
    numero: 16,
    ruta: '/administracion',
    // Ya no está en el menú del administrador (sección «Sistema»). Sigue existiendo: las tarjetas del Inicio del administrador la abren.
    activaEn: 'inicio',
    fueraDelMenu: true,
    titulo: 'Administración',
    descripcion: 'Resumen de usuarios, gerencias y permisos. Los catálogos y campos están en Configuración › Catálogo de campos.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Settings,
    parte: 10,
  },
  {
    id: 'catalogo-campos',
    numero: 19,
    ruta: '/configuracion/catalogo-campos',
    titulo: 'Catálogo de campos',
    descripcion: 'Catálogos y sus campos: tipo de dato, listas de opciones y cuánto se usa cada campo.',
    roles: ['administrador'],
    // Ahora vive dentro de «Configuración del sistema», como una pestaña: ya no sale suelta en el menú.
    fueraDelMenu: true,
    activaEn: 'configuracion-sistema',
    seccion: 'Sistema',
    icono: ListTree,
    parte: 9,
  },
  {
    id: 'tipos-documentales',
    numero: 20,
    ruta: '/configuracion/tipos-documentales',
    titulo: 'Tipos documentales',
    descripcion: 'Tiempos de retención (AI / AC / CE), gerencias y campos de cada tipo documental.',
    roles: ['administrador'],
    // Ahora vive dentro de «Configuración del sistema», como una pestaña: ya no sale suelta en el menú.
    fueraDelMenu: true,
    activaEn: 'configuracion-sistema',
    seccion: 'Sistema',
    icono: Files,
    parte: 9,
  },
  {
    id: 'seguridad',
    numero: 21,
    ruta: '/configuracion/seguridad',
    titulo: 'Roles y usuarios',
    descripcion: 'Usuarios: estado, rol, accesos (AC, AI, CE, DI, DII) y permisos por gerencia.',
    roles: ['administrador'],
    // Ahora vive dentro de «Configuración del sistema», como una pestaña: ya no sale suelta en el menú.
    fueraDelMenu: true,
    activaEn: 'configuracion-sistema',
    seccion: 'Sistema',
    icono: ShieldCheck,
    parte: 9,
  },
  {
    id: 'entrega-documentos',
    numero: 23,
    ruta: '/documentos/entrega',
    titulo: 'Entrega de documentos',
    descripcion: 'Documentos por estado (Borrador, Pendientes, Verificados, Rechazados, Aprobado) y por gerencia.',
    // La sección «Documentos» es solo del administrador.
    roles: ['administrador'],
    seccion: 'Documentos',
    icono: PackageCheck,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'busqueda-repositorio',
    numero: 25,
    ruta: '/documentos/busqueda',
    titulo: 'Búsqueda',
    tituloMenu: 'Búsqueda',
    descripcion: 'Documentos archivados o en proceso, por código de documento, código de solicitud, gerencia o tipo documental.',
    roles: ['administrador'],
    seccion: 'Documentos',
    icono: Search,
    parte: 9,
  },
  {
    id: 'entrega-documental',
    numero: 25,
    ruta: '/vista-general/entrega-documental',
    titulo: 'Entrega documental',
    descripcion: 'Historial de entregas digitales y solicitudes de recolección física, con su etapa actual.',
    roles: [...ROLES],
    seccion: 'Vista general',
    icono: Inbox,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'detalle-documento-entrega',
    numero: 25,
    ruta: '/vista-general/entrega-documental/documentos/:documentoId',
    titulo: 'Entrega Documental',
    descripcion: 'Consulta de solo lectura de un documento vinculado a una entrega.',
    roles: ROLES,
    fueraDelMenu: true,
    activaEn: 'entrega-documental',
    seccion: 'Vista general',
    icono: FileText,
    parte: 9,
  },
  {
    id: 'nuevo-documento',
    numero: 5,
    ruta: '/vista-general/nuevo-documento',
    titulo: 'Nuevo documento',
    descripcion: 'Cataloga un documento de una solicitud: se elige el tipo documental y se llenan sus campos de búsqueda.',
    roles: [...ROLES_COLABORADORES, 'administrador'],
    seccion: 'Vista general',
    icono: FilePlus2,
    parte: 9,
  },
  {
    id: 'operaciones',
    numero: 25,
    ruta: '/vista-general/operaciones',
    titulo: 'Operaciones',
    descripcion: 'Todas las solicitudes activas por etapa, con su responsable y cuánto llevan así. El responsable se puede cambiar desde aquí.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
    seccion: 'Vista general',
    icono: Layers,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'indicadores',
    numero: 25,
    ruta: '/vista-general/indicadores',
    titulo: 'Reportes e indicadores de gestión',
    tituloMenu: 'Indicadores',
    descripcion: 'Volumen documental por gerencia, tiempos por etapa, origen físico vs digital y carga por responsable. Se descargan en Excel o CSV.',
    roles: ['administrador', 'colaborador'],
    seccion: 'Vista general',
    icono: BarChart3,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'configuracion-sistema',
    numero: 26,
    ruta: '/vista-general/configuracion',
    titulo: 'Configuración del sistema',
    descripcion: 'Seguridad, catálogo de campos y tipos documentales, en pestañas.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Settings2,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'registro-masivo',
    numero: 5,
    ruta: '/registro-masivo',
    titulo: 'Registro masivo',
    descripcion: 'Registra muchos documentos de una vez, pegándolos desde Excel y corrigiendo lo que se marque en rosado.',
    roles: ROLES_COLABORADORES,
    seccion: 'Registro',
    icono: FileSpreadsheet,
    anchoCompleto: true,
    parte: 9,
  },
]

/** Una opción del menú: la pantalla, el paso del proceso al que pertenece (si lo tiene) y si va separada al final. */
export interface ItemMenu extends Pantalla {
  /** 1 Entrega · 2 Registro · 3 Digitalización · 4 Calidad · 5 Publicado. */
  paso?: 1 | 2 | 3 | 4 | 5
  separada?: boolean
}

type EntradaMenu = { id: string; paso?: ItemMenu['paso']; separada?: boolean }

/**
 * El menú de cada rol, en una sola lista ordenada como avanza el trabajo (sin secciones). Lo que no está aquí no sale en el menú de
 * ese rol, aunque pueda abrirse desde otra pantalla. El acceso a cada pantalla sigue dependiendo de `roles`.
 */
const MENU_DEL_FLUJO: EntradaMenu[] = [
  { id: 'inicio' },
  { id: 'entrega-documental' },
  { id: 'solicitudes', paso: 1 },
  { id: 'nuevo-documento', paso: 2 },
  { id: 'registro-masivo', paso: 2 },
  { id: 'cajas', paso: 2 },
  { id: 'etiqueta', paso: 2 },
  { id: 'cola-digitalizacion', paso: 3 },
  { id: 'subida', paso: 3 },
  { id: 'calidad', paso: 4 },
  { id: 'busqueda', paso: 5 },
  { id: 'operaciones' },
  { id: 'indicadores' },
]

const MENU_POR_ROL: Record<Rol, EntradaMenu[]> = {
  gestor: [{ id: 'inicio' }, { id: 'entrega-documental' }, { id: 'busqueda' }],
  usuario: [{ id: 'inicio' }, { id: 'entrega-documental' }, { id: 'busqueda' }],
  colaborador: MENU_DEL_FLUJO,
  auxiliar: MENU_DEL_FLUJO,
  administrador: [
    { id: 'inicio' },
    { id: 'entrega-documental' },
    { id: 'busqueda-repositorio' },
    { id: 'nuevo-documento' },
    { id: 'operaciones' },
    { id: 'indicadores' },
    { id: 'configuracion-sistema', separada: true },
  ],
}

/** El id de la opción del menú que se marca como activa en esta pantalla, para este rol. */
export function idDelMenuActivo(pantalla: Pantalla | undefined, rol: Rol): string | undefined {
  if (!pantalla) return undefined
  // Una pantalla oculta solo para este rol marca la opción de la que cuelga, igual que las que están fuera del menú.
  if (!pantalla.fueraDelMenu && !pantalla.ocultaEnMenu?.includes(rol)) return pantalla.id
  const { activaEn } = pantalla
  return typeof activaEn === 'string' ? activaEn : activaEn?.[rol]
}

export function menuParaRol(rol: Rol, esReemplazo = false): ItemMenu[] {
  return MENU_POR_ROL[rol].flatMap(({ id, paso, separada }): ItemMenu[] => {
    const pantalla = PANTALLAS.find((p) => p.id === id)
    if (!pantalla || pantalla.fueraDelMenu || pantalla.ocultaEnMenu?.includes(rol) || !pantalla.roles.includes(rol)) return []
    if (pantalla.conReemplazo && rol === 'auxiliar' && !esReemplazo) return []
    return [{ ...pantalla, paso, separada }]
  })
}

export const ICONO_MARCA = Archive
export const NOMBRE_PRODUCTO = 'Archivo Digital'
