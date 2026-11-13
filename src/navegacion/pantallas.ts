import {
  Archive,
  BarChart3,
  BookmarkCheck,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  FileBarChart,
  FilePlus2,
  FileSearch,
  Files,
  FolderDown,
  FolderSymlink,
  Handshake,
  Home,
  ListTree,
  ListTodo,
  Inbox,
  Settings2,
  type LucideIcon,
  PackageCheck,
  PackageSearch,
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
    titulo: 'Nueva solicitud',
    descripcion: 'Agrupa los documentos que llegan juntos bajo un solo código, que el sistema genera.',
    roles: ROLES_COLABORADORES,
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
    activaEn: 'solicitudes',
    fueraDelMenu: true,
    titulo: 'Detalle de solicitud',
    descripcion: 'Documentos de la solicitud y el estado de cada uno.',
    roles: ROLES_COLABORADORES,
    seccion: 'Solicitudes',
    icono: ListTodo,
    parte: 3,
  },
  {
    id: 'registro',
    numero: 5,
    ruta: '/registro',
    // Ya no está en el menú: se llega desde «Crear registro» en Inicio y desde «Agregar documento» en cada solicitud.
    activaEn: 'solicitudes',
    fueraDelMenu: true,
    titulo: 'Crear documento',
    descripcion: 'Formulario con campos sugeridos por OCR para validar; caja temporal o definitiva en la misma pantalla.',
    roles: ROLES_COLABORADORES,
    seccion: 'Registro',
    icono: FileSearch,
    anchoCompleto: true,
    parte: 4,
  },
  {
    id: 'registro-lote',
    numero: 5,
    ruta: '/registro-lote',
    activaEn: 'solicitudes',
    fueraDelMenu: true,
    anchoCompleto: true,
    titulo: 'Registro en lote',
    descripcion: 'Carga múltiple de archivos con OCR en paralelo y revisión guiada.',
    roles: ROLES_COLABORADORES,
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
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: Search,
    parte: 8,
  },
  {
    id: 'busqueda-operativa',
    numero: 12,
    ruta: '/busqueda-operativa',
    titulo: 'Búsqueda operativa',
    descripcion: 'Campos exactos; lista de trabajo con estado y acción siguiente.',
    // Se quitó del menú de Archivo Central.
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: PackageSearch,
    parte: 8,
  },
  {
    id: 'auditoria',
    numero: 12,
    ruta: '/auditoria',
    titulo: 'Recuperación para auditoría',
    tituloMenu: 'Auditoría',
    descripcion: 'Sube un Excel o CSV con pedidos o cajas y descarga todos sus documentos de un golpe.',
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: FolderDown,
    parte: 8,
  },
  {
    id: 'panel',
    numero: 12,
    ruta: '/panel',
    titulo: 'Panel de productividad',
    descripcion: 'Lotes, documentos, páginas y días desde la recepción hasta la aprobación.',
    // Se quitó del menú de Archivo Central y de Digitalización.
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: BarChart3,
    parte: 9,
  },
  {
    id: 'prestamos',
    numero: 13,
    ruta: '/prestamos',
    titulo: 'Préstamos y solicitudes',
    descripcion: 'Pedir un documento físico, ver su estado y pedir la devolución; Archivo ve las canceladas.',
    // Se quitó del menú de Archivo Central.
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: Handshake,
    parte: 10,
  },
  {
    id: 'vinculos',
    numero: 14,
    ruta: '/vinculos',
    titulo: 'Vínculos',
    descripcion: 'Carpetas virtuales: grupos de documentos con nombre y descripción.',
    // Se quitó del menú de Archivo Central y de Digitalización.
    roles: ROLES_COLABORADORES,
    seccion: 'Consulta',
    icono: FolderSymlink,
    parte: 10,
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
    id: 'estado-cajas',
    numero: 18,
    ruta: '/estado-cajas',
    titulo: 'Estado de cajas y resumen',
    descripcion: 'Cajas por proceso y estado, con contadores y gráficos dentro del sistema.',
    // Se quitó del menú de Archivo Central; Calidad la sigue viendo.
    roles: ROLES_COLABORADORES,
    seccion: 'Archivo',
    icono: BookmarkCheck,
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
    seccion: 'Configuración',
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
    seccion: 'Configuración',
    icono: Files,
    parte: 9,
  },
  {
    id: 'seguridad',
    numero: 21,
    ruta: '/configuracion/seguridad',
    titulo: 'Seguridad',
    descripcion: 'Usuarios: estado, rol, accesos (AC, AI, CE, DI, DII) y permisos por gerencia.',
    roles: ['administrador'],
    seccion: 'Configuración',
    icono: ShieldCheck,
    parte: 9,
  },
  {
    id: 'reportes',
    numero: 22,
    ruta: '/configuracion/reportes',
    titulo: 'Administración de reportes',
    tituloMenu: 'Reportes',
    descripcion: 'Reportes del sistema: nombre, dirección y qué roles los pueden ver.',
    roles: ['administrador'],
    seccion: 'Configuración',
    icono: FileBarChart,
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
    id: 'mis-prestamos',
    numero: 24,
    ruta: '/documentos/mis-solicitudes-de-prestamos',
    titulo: 'Mis solicitudes de préstamos',
    descripcion: 'Documentos que pediste en préstamo: por enviar, en proceso y en tu poder.',
    // La sección «Documentos» es solo del administrador.
    roles: ['administrador'],
    seccion: 'Documentos',
    icono: Handshake,
    parte: 9,
  },
  {
    id: 'entrega-documental',
    numero: 25,
    ruta: '/vista-general/entrega-documental',
    titulo: 'Entrega documental',
    descripcion: 'Historial de entregas digitales y solicitudes de recolección física, con su etapa actual.',
    roles: ['administrador'],
    seccion: 'Vista general',
    icono: Inbox,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'configuracion-sistema',
    numero: 26,
    ruta: '/vista-general/configuracion',
    titulo: 'Configuración del sistema',
    descripcion: 'Roles y usuarios, tipos documentales con sus campos y estructura de gerencias, en tres pestañas.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Settings2,
    anchoCompleto: true,
    parte: 9,
  },
]

export interface SeccionConPantallas {
  seccion: SeccionMenu
  pantallas: Pantalla[]
}

/** El id de la opción del menú que se marca como activa en esta pantalla, para este rol. */
export function idDelMenuActivo(pantalla: Pantalla | undefined, rol: Rol): string | undefined {
  if (!pantalla) return undefined
  if (!pantalla.fueraDelMenu) return pantalla.id
  const { activaEn } = pantalla
  return typeof activaEn === 'string' ? activaEn : activaEn?.[rol]
}

export function menuParaRol(rol: Rol): SeccionConPantallas[] {
  return ORDEN_SECCIONES.map((seccion) => ({
    seccion,
    pantallas: PANTALLAS.filter(
      (pantalla) => !pantalla.fueraDelMenu && pantalla.seccion === seccion && pantalla.roles.includes(rol),
    ),
  })).filter((grupo) => grupo.pantallas.length > 0)
}

export const ICONO_MARCA = Archive
export const NOMBRE_PRODUCTO = 'Archivo Digital'
