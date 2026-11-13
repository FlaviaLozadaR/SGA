import type { Rol } from './comunes'

/**
 * Quién puede hacer qué, en UNA sola tabla. El Colaborador puede hacer y ver todo el flujo; el Administrador solo administra
 * el sistema (configuración, usuarios, reportes), no hace trabajo operativo. Las pantallas, el menú y los servicios leen esta
 * tabla: para cambiar quién puede algo, basta cambiarla aquí.
 */
export const ACCIONES = [
  'recibir_solicitud',
  'asignar_responsable',
  'registrar_documentos',
  'digitalizar',
  'decidir_calidad',
  'gestionar_cajas',
  'gestionar_contenedores',
  'buscar',
  'pedir_prestamo',
  'administrar',
] as const
export type Accion = (typeof ACCIONES)[number]

const COLABORADOR: readonly Rol[] = ['colaborador', 'auxiliar']
const SOLO_COLABORADOR: readonly Rol[] = ['colaborador']
const ADMINISTRADOR: readonly Rol[] = ['administrador']

export const PERMISOS: Record<Accion, readonly Rol[]> = {
  recibir_solicitud: COLABORADOR,
  /** Solo el Colaborador asigna; un Auxiliar puede hacerlo si el Colaborador lo designó de reemplazo (ver `puedeAsignarSolicitudes`). */
  asignar_responsable: SOLO_COLABORADOR,
  registrar_documentos: COLABORADOR,
  digitalizar: COLABORADOR,
  decidir_calidad: COLABORADOR,
  gestionar_cajas: COLABORADOR,
  gestionar_contenedores: COLABORADOR,
  buscar: COLABORADOR,
  pedir_prestamo: COLABORADOR,
  administrar: ADMINISTRADOR,
}

export const puede = (accion: Accion, rol: Rol): boolean => PERMISOS[accion].includes(rol)

/** Los roles que hacen el trabajo del flujo (Colaborador y Auxiliares). Son los que pueden ser responsables de una solicitud. */
export const ROLES_COLABORADORES: readonly Rol[] = COLABORADOR

/** ¿Este rol hace el trabajo del flujo? */
export const esOperativo = (rol: Rol): boolean => ROLES_COLABORADORES.includes(rol)

/** Asigna solicitudes el Colaborador y, mientras dure, el Auxiliar que el Colaborador designó de reemplazo. */
export const puedeAsignarSolicitudes = (rol: Rol, esReemplazo = false): boolean => puede('asignar_responsable', rol) || (rol === 'auxiliar' && esReemplazo)

/**
 * Convierte un rol guardado con los nombres de antes al rol de hoy: Archivo Central pasa a Colaborador y Producción,
 * Digitalización, Control de calidad y Usuario final pasan a Auxiliar. Lo desconocido pasa a Auxiliar, que no asigna ni administra.
 */
export function convertirRol(rol: string): Rol {
  if (rol === 'administrador' || rol === 'colaborador' || rol === 'auxiliar') return rol
  return rol === 'archivo_central' ? 'colaborador' : 'auxiliar'
}

/** Convierte la lista de roles de una persona, sin repetidos y con al menos uno. */
export function convertirRoles(roles: readonly string[]): Rol[] {
  const convertidos = [...new Set(roles.map(convertirRol))]
  if (convertidos.includes('administrador')) return ['administrador']
  if (convertidos.includes('colaborador')) return ['colaborador']
  return convertidos.length > 0 ? convertidos : ['auxiliar']
}
