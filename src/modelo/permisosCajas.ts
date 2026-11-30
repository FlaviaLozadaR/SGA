import type { Rol } from './comunes'
import { ROLES_COLABORADORES } from './permisos'

/**
 * Quién puede hacer qué con las cajas, en UNA sola tabla. Los Supervisores (los roles operativos) gestionan las cajas sin
 * importar a qué proceso esté asignada cada una (Producción, Digitalización o Archivo Central). Las pantallas, el menú y los
 * servicios leen esta tabla: para cambiar quién puede algo, basta cambiarla aquí.
 */

export const ACCIONES_DE_CAJAS = ['ver', 'crear', 'modificar', 'cerrar', 'imprimir_etiqueta'] as const
export type AccionDeCajas = (typeof ACCIONES_DE_CAJAS)[number]

export const PERMISOS_DE_CAJAS: Record<AccionDeCajas, readonly Rol[]> = {
  /** «Cajas y contenedores», el detalle de la caja y la pantalla Etiqueta. */
  ver: ROLES_COLABORADORES,
  /** El Supervisor y el Auxiliar crean, organizan, editan y eliminan cajas y cosidos. */
  crear: ROLES_COLABORADORES,
  modificar: ROLES_COLABORADORES,
  /** Pasar los documentos de una caja temporal a una definitiva. */
  cerrar: ROLES_COLABORADORES,
  /** También el administrador: la pantalla Etiquetas está en su menú. */
  imprimir_etiqueta: [...ROLES_COLABORADORES, 'administrador'],
}

export const puedeEnCajas = (accion: AccionDeCajas, rol: Rol): boolean => PERMISOS_DE_CAJAS[accion].includes(rol)
