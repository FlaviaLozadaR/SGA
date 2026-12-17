import type { Rol } from './comunes'
import { ROLES_COLABORADORES } from './permisos'

const SUPERVISORES: readonly Rol[] = ['colaborador', 'administrador']

/**
 * Quién puede hacer qué con las cajas, en UNA sola tabla. Las manejan el Supervisor y el Administrador; un Auxiliar solo mientras
 * el Supervisor lo tenga designado de reemplazante. Las pantallas, el menú y los servicios leen esta tabla: para cambiar quién
 * puede algo, basta cambiarla aquí.
 */

export const ACCIONES_DE_CAJAS = ['ver', 'crear', 'modificar', 'cerrar', 'imprimir_etiqueta'] as const
export type AccionDeCajas = (typeof ACCIONES_DE_CAJAS)[number]

export const PERMISOS_DE_CAJAS: Record<AccionDeCajas, readonly Rol[]> = {
  /** «Cajas y contenedores», el detalle de la caja y la pantalla Etiqueta. */
  ver: SUPERVISORES,
  /** Crear, organizar, editar y eliminar cajas y cosidos, y enviar a Archivo Final. */
  crear: SUPERVISORES,
  modificar: SUPERVISORES,
  /** Pasar los documentos de una caja temporal a una definitiva. */
  cerrar: SUPERVISORES,
  /** Imprimir etiquetas es trabajo de todo el equipo. */
  imprimir_etiqueta: [...ROLES_COLABORADORES, 'administrador'],
}

export const puedeEnCajas = (accion: AccionDeCajas, rol: Rol, esReemplazo = false): boolean =>
  PERMISOS_DE_CAJAS[accion].includes(rol) || (rol === 'auxiliar' && esReemplazo)
