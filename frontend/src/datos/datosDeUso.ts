import type { DatosEjemplo } from '@/datos'

/**
 * Lo que se va generando al trabajar: solicitudes, documentos, cajas, carpetas, préstamos y todo lo que cuelga de ellos.
 * La app empieza SIN esto (se crea al usar el sistema); las pruebas siguen usando los datos de ejemplo completos.
 */
export const TABLAS_DE_TRABAJO = [
  'cajas',
  'carpetas',
  'contenedores',
  'documentos',
  'errores',
  'escaneos',
  'historial',
  'lotes',
  'observaciones',
  'ordenesRecogida',
  'ordenesTransporte',
  'paginas',
  'prestamos',
  'solicitudes',
  'vinculos',
] as const satisfies readonly (keyof DatosEjemplo)[]

/**
 * Los datos con los que arranca la app de verdad: se conservan las personas y sus roles (usuarios y permisos) y la
 * configuración (gerencias, categorías, tipos documentales y sus campos, tipos de carpeta, retención); el trabajo empieza vacío.
 */
export function sinDatosDeTrabajo(datos: DatosEjemplo): DatosEjemplo {
  const vacio = Object.fromEntries(TABLAS_DE_TRABAJO.map((t) => [t, []]))
  return { ...datos, ...vacio }
}
