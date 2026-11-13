import { normalizarTexto } from '@/lib/texto'
import type { Id, Reporte } from '@/modelo'

/**
 * Reglas de la administración de reportes, en un solo lugar: las consulta la pantalla (para avisar antes) y el repositorio (para
 * rechazar). Decisiones del prototipo, sin confirmar con el cliente.
 */

export const MAXIMO_NOMBRE_REPORTE = 100
export const MAXIMO_URL_REPORTE = 500

export function problemaDelNombreDelReporte(nombre: string, reportes: readonly Pick<Reporte, 'id' | 'nombre'>[], excluirId?: Id): string | null {
  const limpio = nombre.trim()
  if (limpio === '') return 'Escribe el nombre del reporte.'
  if (limpio.length > MAXIMO_NOMBRE_REPORTE) return `El nombre admite hasta ${MAXIMO_NOMBRE_REPORTE} letras.`
  const repetido = reportes.some((r) => r.id !== excluirId && normalizarTexto(r.nombre) === normalizarTexto(limpio))
  return repetido ? `Ya existe un reporte «${limpio}».` : null
}

/** Una dirección completa (http:// o https://) o una ruta propia del sistema (empieza con «/»), sin espacios. */
export function problemaDeLaUrlDelReporte(url: string): string | null {
  const limpia = url.trim()
  if (limpia === '') return 'Escribe la dirección URL del reporte.'
  if (limpia.length > MAXIMO_URL_REPORTE) return `La dirección admite hasta ${MAXIMO_URL_REPORTE} caracteres.`
  if (/\s/.test(limpia)) return 'La dirección no puede tener espacios.'
  if (!/^(https?:\/\/\S+|\/\S*)$/.test(limpia)) return 'La dirección debe empezar con http://, https:// o con «/».'
  return null
}

export function problemaDeLosRolesDelReporte(roles: readonly string[], validos: readonly string[]): string | null {
  if (roles.length === 0) return 'Marca al menos un rol que pueda ver el reporte.'
  if (roles.some((r) => !validos.includes(r))) return 'Marca solo roles de la lista.'
  return null
}

export interface DatosDeReporte {
  nombre: string
  url: string
  roles: string[]
}

export type ProblemasDeReporte = Partial<Record<keyof DatosDeReporte, string>>

export function problemasDelReporte(datos: DatosDeReporte, reportes: readonly Pick<Reporte, 'id' | 'nombre'>[], rolesValidos: readonly string[], excluirId?: Id): ProblemasDeReporte {
  const problemas: ProblemasDeReporte = {}
  const nombre = problemaDelNombreDelReporte(datos.nombre, reportes, excluirId)
  const url = problemaDeLaUrlDelReporte(datos.url)
  const roles = problemaDeLosRolesDelReporte(datos.roles, rolesValidos)
  if (nombre) problemas.nombre = nombre
  if (url) problemas.url = url
  if (roles) problemas.roles = roles
  return problemas
}

/** Los roles en el orden de la lista oficial, sin repetidos. */
export const ordenarRoles = (roles: readonly string[], lista: readonly string[]): string[] => lista.filter((r) => roles.includes(r))

export const resumenDeRoles = (roles: readonly string[]): string => roles.join(', ')
