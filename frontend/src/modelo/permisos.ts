import type { Rol } from './comunes'

/**
 * Quién puede hacer qué, en UNA sola tabla. El Supervisor puede hacer y ver todo el flujo; el Administrador puede todo lo del
 * Supervisor y además administra el sistema (configuración, usuarios). Las pantallas, el menú y los servicios leen esta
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
  'administrar',
] as const
export type Accion = (typeof ACCIONES)[number]

const COLABORADOR: readonly Rol[] = ['colaborador', 'auxiliar']
const SUPERVISORES: readonly Rol[] = ['colaborador', 'administrador']
/** Quien trabaja el flujo y el Administrador, que puede todo lo que puede el Supervisor. */
const DEL_FLUJO: readonly Rol[] = ['colaborador', 'auxiliar', 'administrador']
const ROLES_GESTION_OPERACIONES: readonly Rol[] = ['colaborador', 'auxiliar', 'administrador']
const USUARIO: readonly Rol[] = ['usuario']
const GESTOR: readonly Rol[] = ['gestor']
const ADMINISTRADOR: readonly Rol[] = ['administrador']

export const PERMISOS: Record<Accion, readonly Rol[]> = {
  recibir_solicitud: DEL_FLUJO,
  /** Asignan el Supervisor y el Administrador; un Auxiliar puede hacerlo únicamente si el Supervisor lo designó de reemplazo (ver `puedeAsignarSolicitudes`). */
  asignar_responsable: SUPERVISORES,
  registrar_documentos: DEL_FLUJO,
  /** Crear y editar los documentos de una solicitud. */
  crear_documentos: DEL_FLUJO,
  digitalizar: DEL_FLUJO,
  decidir_calidad: DEL_FLUJO,
  gestionar_cajas: DEL_FLUJO,
  gestionar_contenedores: DEL_FLUJO,
  /** El Usuario y el Gestor también consultan el archivo. */
  buscar: [...DEL_FLUJO, ...USUARIO, ...GESTOR],
  /** Crear una solicitud que queda «enviada» hasta que un Supervisor la recibe. */
  pedir_documentos: [...USUARIO, ...GESTOR],
  administrar: ADMINISTRADOR,
}

/** Los roles que piden documentos y consultan el archivo sin trabajar el flujo: el Usuario y el Gestor. */
export const esSolicitante = (rol: Rol): boolean => rol === 'usuario' || rol === 'gestor'

export const puede = (accion: Accion, rol: Rol): boolean => PERMISOS[accion].includes(rol)

/** En Operaciones, Supervisor, Auxiliar y Administrador pueden gestionar etapas y responsables. */
export const puedeGestionarOperaciones = (rol: Rol): boolean => ROLES_GESTION_OPERACIONES.includes(rol)

/** Los roles que hacen el trabajo del flujo (Supervisor y Auxiliares). Son los que pueden ser responsables de una solicitud. */
export const ROLES_COLABORADORES: readonly Rol[] = COLABORADOR

/** ¿Este rol hace el trabajo del flujo? */
export const esOperativo = (rol: Rol): boolean => ROLES_COLABORADORES.includes(rol)

/**
 * Crea solicitudes («Nueva entrega») el Supervisor, el Auxiliar y el Administrador. El Usuario y el Gestor las piden por su
 * propia vía, con el mismo botón.
 */
export const puedeCrearSolicitud = (rol: Rol): boolean => rol === 'colaborador' || rol === 'auxiliar' || rol === 'administrador'

/** Recibe solicitudes (y cambia su vagón) quien trabaja el flujo y el Administrador. */
export const puedeRecibirSolicitudes = (rol: Rol): boolean => puede('recibir_solicitud', rol)

/** El Supervisor, o el Administrador, que puede todo lo que puede el Supervisor. */
export const esSupervisor = (rol: Rol): boolean => SUPERVISORES.includes(rol)

/**
 * A quiénes puede designar de reemplazo: el Supervisor, a los Auxiliares de su lista; el Administrador, a los Supervisores
 * (no a los Auxiliares).
 */
export function posiblesReemplazos(actor: { usuarioId: string; rol: Rol }, usuarios: readonly { id: string; activo: boolean; roles: readonly string[]; auxiliaresIds?: readonly string[] }[]): string[] {
  const activos = usuarios.filter((u) => u.activo)
  if (actor.rol === 'administrador') return activos.filter((u) => u.roles.includes('colaborador') && u.id !== actor.usuarioId).map((u) => u.id)
  const suyos = usuarios.find((u) => u.id === actor.usuarioId)?.auxiliaresIds ?? []
  return activos.filter((u) => u.roles.includes('auxiliar') && suyos.includes(u.id)).map((u) => u.id)
}

/** Asigna solicitudes el Supervisor (y el Administrador) y, mientras dure, el Auxiliar que el Supervisor designó de reemplazo. */
export const puedeAsignarSolicitudes = (rol: Rol, esReemplazo = false): boolean => puede('asignar_responsable', rol) || (rol === 'auxiliar' && esReemplazo)

/**
 * Convierte un rol guardado con los nombres de antes al rol de hoy: Archivo Central pasa a Supervisor, Usuario final pasa a
 * Usuario y Producción, Digitalización y Control de calidad pasan a Auxiliar. Lo desconocido pasa a Auxiliar, que no asigna ni administra.
 */
export function convertirRol(rol: string): Rol {
  if (rol === 'administrador' || rol === 'colaborador' || rol === 'auxiliar' || rol === 'usuario' || rol === 'gestor') return rol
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
