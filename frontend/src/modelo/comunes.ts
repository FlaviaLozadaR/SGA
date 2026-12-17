/** Identificador interno. Nunca se muestra como código de negocio. */
export type Id = string

/** Fecha sin hora, `AAAA-MM-DD`. Se muestra en día/mes/año con `lib/fechas`. */
export type FechaISO = string

/** Fecha y hora, `AAAA-MM-DDTHH:mm:ss`. */
export type FechaHoraISO = string

/**
 * El Supervisor (hoy, Juan Carlos) y los Auxiliares hacen y ven todo el flujo (recibir, registrar, digitalizar, aprobar). Solo el
 * Supervisor asigna solicitudes, y puede designar a un Auxiliar de reemplazo para cuando no esté. El Administrador solo administra
 * el sistema. El Usuario pide documentos y consulta el archivo: ve solo sus solicitudes y no trabaja el flujo. El Gestor es el
 * enlace de una Gerencia: pide documentos y consulta el archivo como el Usuario, pero ve las entregas de toda su Gerencia. Los roles de antes
 * se convierten al cargar los datos.
 */
export const ROLES = ['colaborador', 'auxiliar', 'gestor', 'usuario', 'administrador'] as const
export type Rol = (typeof ROLES)[number]

export const ETIQUETAS_ROL: Record<Rol, string> = {
  colaborador: 'Supervisor',
  auxiliar: 'Auxiliar',
  gestor: 'Gestor',
  usuario: 'Usuario',
  administrador: 'Administrador',
}

export const NIVELES_SEGURIDAD = [
  'publica',
  'corporativa',
  'reservada',
  'confidencial',
  'secreta',
] as const
export type NivelSeguridad = (typeof NIVELES_SEGURIDAD)[number]

/** Procesos de archivo: Archivo Intermedio, Archivo Central y Custodia Externa. */
export const PROCESOS_ARCHIVO = ['AI', 'AC', 'CE'] as const
export type ProcesoArchivo = (typeof PROCESOS_ARCHIVO)[number]
