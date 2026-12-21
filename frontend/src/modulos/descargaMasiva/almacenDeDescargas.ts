/** El historial de la Descarga Masiva: se guarda en este navegador. */
export interface DescargaHecha {
  id: string
  /** Fecha y hora local (AAAA-MM-DDTHH:MM). */
  fecha: string
  /** El nombre del paquete: «output» en el .ZIP, o la carpeta raíz en SharePoint. */
  paquete: string
  motivo: string
  quien: string
  total: number
  incluidos: number
  /** Los datos que siguen faltan en lo que se anotó antes de que existieran. */
  modo?: 'zip' | 'sharepoint'
  /** Dónde quedó: el archivo .zip o la ruta en SharePoint. */
  destino?: string
  /** Cómo se armaron las carpetas y los nombres de archivo. */
  estructura?: string
  nombres?: string
  filas?: number
  carpetas?: number
  faltantes?: number
}

const HISTORIAL = 'archivo-digital.descarga-historial'

function leer<T>(clave: string, inicial: T): T {
  try {
    const crudo = localStorage.getItem(clave)
    return crudo ? (JSON.parse(crudo) as T) : inicial
  } catch {
    return inicial
  }
}

const escribir = (clave: string, valor: unknown) => localStorage.setItem(clave, JSON.stringify(valor))

export const leerHistorial = (): DescargaHecha[] => leer<DescargaHecha[]>(HISTORIAL, [])
export const anotarDescarga = (d: DescargaHecha) => escribir(HISTORIAL, [d, ...leerHistorial()].slice(0, 30))
