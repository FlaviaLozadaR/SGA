import {
  Activity,
  Archive,
  FolderDown,
  Box,
  Boxes,
  Building2,
  Eye,
  FolderOpen,
  HandHelping,
  BarChart3,
  FilePlus2,
  FileSearch,
  FileText,
  Files,
  Home,
  ListTree,
  Inbox,
  Layers,
  type LucideIcon,
  Printer,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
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
   * (por rol, si cambia según quién la ve). Por ejemplo, el detalle de una solicitud marca «Entrega documental».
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
    activaEn: 'entrega-documental',
    seccion: 'Solicitudes',
    icono: FilePlus2,
    parte: 3,
  },
  {
    id: 'registro',
    numero: 5,
    ruta: '/registro',
    // Ya no está en el menú: se llega desde «Crear registro» en Inicio y desde «Agregar documento» en cada solicitud.
    activaEn: { colaborador: 'entrega-documental', auxiliar: 'entrega-documental', administrador: 'nuevo-documento' },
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
    roles: [...ROLES_COLABORADORES, 'administrador'],
    // Oculta del menú por ahora: la digitalización se hace desde Operaciones (pestaña Imagen del documento).
    fueraDelMenu: true,
    activaEn: 'operaciones',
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
    roles: [...ROLES_COLABORADORES, 'administrador'],
    seccion: 'Digitalización',
    icono: Sparkles,
    // Se entra desde cada documento de la Cola de digitalización, no desde el menú.
    fueraDelMenu: true,
    activaEn: 'operaciones',
    anchoCompleto: true,
    parte: 6,
  },
  {
    id: 'busqueda',
    numero: 12,
    ruta: '/busqueda',
    titulo: 'Búsqueda',
    descripcion: 'Un solo cuadro de texto, filtros y contador de documentos por filtro.',
    roles: [...ROLES_COLABORADORES, 'usuario', 'administrador'],
    seccion: 'Consulta',
    icono: Search,
    parte: 8,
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
    // Se abre desde «Tipos Documentales»; no sale suelta en el menú.
    fueraDelMenu: true,
    activaEn: 'tipos-documentales',
    seccion: 'Sistema',
    icono: ListTree,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'tipos-documentales',
    numero: 20,
    ruta: '/configuracion/tipos-documentales',
    titulo: 'Tipos Documentales',
    descripcion: 'Tiempos de retención (AI / AC / CE), gerencias y campos de cada tipo documental.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Files,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'seguridad',
    numero: 21,
    ruta: '/configuracion/seguridad',
    titulo: 'Roles y Usuarios',
    descripcion: 'Usuarios: estado, rol, accesos (AC, AI, CE, DI, DII) y permisos por gerencia.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: ShieldCheck,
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
    roles: [...ROLES_COLABORADORES, 'gestor', 'administrador'],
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
    id: 'cajas',
    numero: 6,
    ruta: '/cajas',
    titulo: 'Cajas',
    descripcion: 'Las cajas y sus contenedores: crearlas, organizarlas y consultar Archivo Final.',
    roles: ['colaborador', 'auxiliar', 'administrador'],
    conReemplazo: true,
    anchoCompleto: true,
    seccion: 'Vista general',
    icono: Boxes,
    parte: 5,
  },
  {
    id: 'carpetas',
    numero: 27,
    ruta: '/vista-general/carpetas',
    titulo: 'Carpetas de proceso',
    tituloMenu: 'Carpetas',
    descripcion: 'Agrupan por asunto (contrato, obra, auditoría) los documentos de distintas solicitudes y cajas.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
    seccion: 'Vista general',
    icono: FolderOpen,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'prestamos',
    numero: 32,
    ruta: '/prestamos',
    titulo: 'Préstamos',
    descripcion: 'Solicitudes de préstamo de documentos físicos: se reúnen, se entregan y se recibe su devolución.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
    seccion: 'Vista general',
    icono: HandHelping,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'mis-prestamos',
    numero: 33,
    ruta: '/mis-prestamos',
    titulo: 'Préstamos',
    descripcion: 'Los documentos físicos que pediste prestados: cómo va cada pedido y, si te equivocaste, retirarlo.',
    roles: ['gestor', 'usuario'],
    fueraDelMenu: true,
    // Se llega con el botón «Histórico» de Búsqueda.
    activaEn: { gestor: 'busqueda-repositorio', usuario: 'busqueda' },
    seccion: 'Vista general',
    icono: HandHelping,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'descarga-masiva',
    numero: 34,
    ruta: '/vista-general/descarga-masiva',
    titulo: 'Descarga Masiva',
    descripcion: 'Elige documentos con filtros, arma carpetas y nombres y descárgalos en un paquete .ZIP con su índice en Excel.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
    seccion: 'Vista general',
    icono: FolderDown,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'archivo-final',
    numero: 25,
    ruta: '/vista-general/archivo-final',
    titulo: 'Archivo Final',
    descripcion: 'Documentos concluidos: ya despachados a Archivo Final, con su caja, contenedor, remesa y tiempo de proceso.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
    seccion: 'Vista general',
    icono: Archive,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'indicadores',
    numero: 25,
    ruta: '/vista-general/indicadores',
    titulo: 'Reportes',
    tituloMenu: 'Reportes',
    descripcion: 'Reporte de documentos con filtros, columnas a elegir (layouts) y descarga para Excel.',
    roles: ['administrador', 'colaborador', 'auxiliar'],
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
    tituloMenu: 'Configuración',
    descripcion: 'La dirección de antes: lleva a la opción que corresponda dentro de Configuración.',
    roles: ['administrador'],
    // Ya no es una pantalla: «Configuración» se despliega en el menú y cada opción tiene la suya.
    fueraDelMenu: true,
    activaEn: 'seguridad',
    seccion: 'Sistema',
    icono: Settings,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'permisos',
    numero: 28,
    ruta: '/configuracion/permisos',
    titulo: 'Permisos',
    descripcion: 'La dirección de antes: las gerencias que cada persona puede consultar se marcan al editar el usuario, en Roles y Usuarios.',
    roles: ['administrador'],
    fueraDelMenu: true,
    activaEn: 'seguridad',
    seccion: 'Sistema',
    icono: Eye,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'categorias',
    numero: 29,
    ruta: '/configuracion/categorias',
    titulo: 'Categorías',
    descripcion: 'Las categorías documentales con los tipos documentales que agrupan.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Layers,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'carpetas-de-proceso',
    numero: 30,
    ruta: '/configuracion/carpetas-de-proceso',
    titulo: 'Carpetas de Proceso',
    descripcion: 'Los tipos de carpeta de proceso: su nombre, su prefijo y cuántas carpetas tiene cada uno.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: FolderOpen,
    anchoCompleto: true,
    parte: 9,
  },
  {
    id: 'gerencias',
    numero: 31,
    ruta: '/configuracion/gerencias',
    titulo: 'Gerencias',
    descripcion: 'La estructura de siglas propietarias de documentación.',
    roles: ['administrador'],
    seccion: 'Sistema',
    icono: Building2,
    anchoCompleto: true,
    parte: 9,
  },
]

/** Una opción del menú: la pantalla, el paso del proceso al que pertenece (si lo tiene) y si va separada al final. */
export interface ItemMenu extends Pantalla {
  /** 1 Entrega · 2 Registro · 3 Digitalización · 4 Calidad · 5 Publicado. */
  paso?: 1 | 2 | 3 | 4 | 5
  separada?: boolean
  /** Va dentro del desplegable «Operaciones», con este nombre. */
  enOperaciones?: string
  /** Va dentro del desplegable «Configuración» (solo el administrador). */
  enConfiguracion?: boolean
  /** Dentro de «Configuración», el grupo en que va (por ejemplo «Documentos»); sin él, va directo. */
  subgrupo?: string
}

type EntradaMenu = { id: string; paso?: ItemMenu['paso']; separada?: boolean; enOperaciones?: string; enConfiguracion?: boolean; subgrupo?: string; icono?: LucideIcon }

/**
 * El menú de cada rol, en una sola lista y en el orden acordado para el sidebar. Lo que no está aquí no sale en el menú de
 * ese rol, aunque pueda abrirse desde otra pantalla. El acceso a cada pantalla sigue dependiendo de `roles`.
 */
const MENU_DEL_FLUJO: EntradaMenu[] = [
  { id: 'inicio' },
  { id: 'entrega-documental' },
  { id: 'busqueda-repositorio' },
  { id: 'nuevo-documento', paso: 2, separada: true },
  // Las cuatro van dentro del desplegable «Operaciones».
  { id: 'operaciones', enOperaciones: 'Seguimiento', icono: Activity },
  { id: 'etiqueta', paso: 2, enOperaciones: 'Etiquetas', icono: Printer },
  { id: 'cajas', enOperaciones: 'Cajas', icono: Box },
  { id: 'carpetas', enOperaciones: 'Carpetas', icono: FolderOpen },
  { id: 'prestamos', enOperaciones: 'Préstamos', icono: HandHelping },
  { id: 'archivo-final' },
  { id: 'indicadores' },
  { id: 'descarga-masiva' },
]

/** Lo que se despliega bajo «Configuración», en el orden del menú: Roles y Usuarios, Gerencias y Documentos (con su grupo). */
const MENU_DE_CONFIGURACION: EntradaMenu[] = [
  { id: 'seguridad', enConfiguracion: true },
  { id: 'gerencias', enConfiguracion: true },
  { id: 'categorias', enConfiguracion: true, subgrupo: 'Documentos' },
  { id: 'tipos-documentales', enConfiguracion: true, subgrupo: 'Documentos' },
  { id: 'carpetas-de-proceso', enConfiguracion: true, subgrupo: 'Documentos' },
]

const MENU_POR_ROL: Record<Rol, EntradaMenu[]> = {
  gestor: [{ id: 'inicio' }, { id: 'entrega-documental' }, { id: 'busqueda-repositorio' }],
  usuario: [{ id: 'inicio' }, { id: 'entrega-documental' }, { id: 'busqueda' }],
  colaborador: MENU_DEL_FLUJO,
  auxiliar: MENU_DEL_FLUJO,
  administrador: [...MENU_DEL_FLUJO, ...MENU_DE_CONFIGURACION],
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
  return MENU_POR_ROL[rol].flatMap(({ id, paso, separada, enOperaciones, enConfiguracion, subgrupo, icono }): ItemMenu[] => {
    const pantalla = PANTALLAS.find((p) => p.id === id)
    if (!pantalla || pantalla.fueraDelMenu || pantalla.ocultaEnMenu?.includes(rol) || !pantalla.roles.includes(rol)) return []
    if (pantalla.conReemplazo && rol === 'auxiliar' && !esReemplazo) return []
    return [{ ...pantalla, paso, separada, enOperaciones, enConfiguracion, subgrupo, icono: icono ?? pantalla.icono }]
  })
}

/** El nombre con el que la pantalla sale en el menú: es el que se escribe arriba, después de «SGA». */
export function nombreEnElMenu(pantalla: Pantalla): string {
  return MENU_DEL_FLUJO.find((e) => e.id === pantalla.id)?.enOperaciones ?? pantalla.tituloMenu ?? pantalla.titulo
}

/** Lo que va arriba, después de «SGA»: la opción, y antes «Configuración» si cuelga de ese desplegable. */
export function migasDeLaPantalla(pantalla: Pantalla): string[] {
  const enConfiguracion = pantalla.id === 'catalogo-campos' || MENU_DE_CONFIGURACION.some((e) => e.id === pantalla.id)
  return enConfiguracion ? ['Configuración', pantalla.titulo] : [nombreEnElMenu(pantalla)]
}

export const ICONO_MARCA = Archive
export const NOMBRE_PRODUCTO = 'Archivo Digital'
