/** Identificador interno. Nunca se muestra como código de negocio. */
export type Id = string

/** Fecha sin hora, `AAAA-MM-DD`. Se muestra en día/mes/año con `lib/fechas`. */
export type FechaISO = string

/** Fecha y hora, `AAAA-MM-DDTHH:mm:ss`. */
export type FechaHoraISO = string

export const ROLES = [
  'archivo_central',
  'produccion',
  'digitalizacion',
  'calidad',
  'usuario_final',
  'administrador',
] as const
export type Rol = (typeof ROLES)[number]

export const ETIQUETAS_ROL: Record<Rol, string> = {
  archivo_central: 'Archivo Central',
  produccion: 'Producción',
  digitalizacion: 'Digitalización',
  calidad: 'Control de calidad',
  usuario_final: 'Usuario final',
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
