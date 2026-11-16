import type { Rol } from './comunes'

/**
 * Quién puede hacer qué, en UNA sola tabla. El Colaborador puede hacer y ver todo el flujo; el Administrador solo administra
 * el sistema (configuración, usuarios), no hace trabajo operativo. Las pantallas, el menú y los servicios leen esta
 * tabla: para cambiar quién puede algo, basta cambiarla aquí.
 */
export const ACCIONES = [
  'recibir_solicitud',
  'asignar_responsable',
  'registrar_documentos',
  'crear_documentos',
  'digitalizar',
  'decidir_calidad',
  'gestionar_cajas',
  'gestionar_contenedores',
  'buscar',
  'pedir_documentos',
  'pedir_prestamo',
  'administrar',
] as const
export type Accion = (typeof ACCIONES)[number]

const COLABORADOR: readonly Rol[] = ['colaborador', 'auxiliar']
const SOLO_COLABORADOR: readonly Rol[] = ['colaborador']
const USUARIO: readonly Rol[] = ['usuario']
const ADMINISTRADOR: readonly Rol[] = ['administrador']

export const PERMISOS: Record<Accion, readonly Rol[]> = {
  recibir_solicitud: COLABORADOR,
  /** Asignan el Colaborador y el Administrador; un Auxiliar puede hacerlo si el Colaborador lo designó de reemplazo (ver `puedeAsignarSolicitudes`). */
  asignar_responsable: [...SOLO_COLABORADOR, ...ADMINISTRADOR],
  registrar_documentos: COLABORADOR,
  /** Crear y editar los documentos de una solicitud. El Administrador también puede; el resto del registro es de quien trabaja el flujo. */
  crear_documentos: [...COLABORADOR, ...ADMINISTRADOR],
  digitalizar: COLABORADOR,
  decidir_calidad: COLABORADOR,
  gestionar_cajas: COLABORADOR,
  gestionar_contenedores: COLABORADOR,
  /** El Usuario también consulta el archivo. */
  buscar: [...COLABORADOR, ...USUARIO],
  /** Crear una solicitud que queda «enviada» hasta que un Colaborador la recibe. */
  pedir_documentos: USUARIO,
  pedir_prestamo: COLABORADOR,
  administrar: ADMINISTRADOR,
}

export const puede = (accion: Accion, rol: Rol): boolean => PERMISOS[accion].includes(rol)

/** Los roles que hacen el trabajo del flujo (Colaborador y Auxiliares). Son los que pueden ser responsables de una solicitud. */
export const ROLES_COLABORADORES: readonly Rol[] = COLABORADOR

/** ¿Este rol hace el trabajo del flujo? */
export const esOperativo = (rol: Rol): boolean => ROLES_COLABORADORES.includes(rol)

/**
 * Crea solicitudes («Nuevo documento») el Colaborador, el Administrador y, mientras dure, el Auxiliar que el Colaborador designó
 * de reemplazo. Sin reemplazo, un Auxiliar no puede. El Usuario pide documentos por su propia vía («Nueva entrega»).
 */
export const puedeCrearSolicitud = (rol: Rol, esReemplazo = false): boolean => rol === 'colaborador' || rol === 'administrador' || (rol === 'auxiliar' && esReemplazo)

/** Recibe solicitudes (y cambia su vagón) quien trabaja el flujo y el Administrador. */
export const puedeRecibirSolicitudes = (rol: Rol): boolean => puede('recibir_solicitud', rol) || rol === 'administrador'

/** Asigna solicitudes el Colaborador y, mientras dure, el Auxiliar que el Colaborador designó de reemplazo. */
export const puedeAsignarSolicitudes = (rol: Rol, esReemplazo = false): boolean => puede('asignar_responsable', rol) || (rol === 'auxiliar' && esReemplazo)

/**
 * Convierte un rol guardado con los nombres de antes al rol de hoy: Archivo Central pasa a Colaborador, Usuario final pasa a
 * Usuario y Producción, Digitalización y Control de calidad pasan a Auxiliar. Lo desconocido pasa a Auxiliar, que no asigna ni administra.
 */
export function convertirRol(rol: string): Rol {
  if (rol === 'administrador' || rol === 'colaborador' || rol === 'auxiliar' || rol === 'usuario') return rol
  if (rol === 'usuario_final') return 'usuario'
  return rol === 'archivo_central' ? 'colaborador' : 'auxiliar'
}

/** Convierte la lista de roles de una persona, sin repetidos y con al menos uno. */
export function convertirRoles(roles: readonly string[]): Rol[] {
  const convertidos = [...new Set(roles.map(convertirRol))]
  if (convertidos.includes('administrador')) return ['administrador']
  if (convertidos.includes('colaborador')) return ['colaborador']
  return convertidos.length > 0 ? convertidos : ['auxiliar']
}
