/** A dónde va la entrega de la Descarga Masiva: un .ZIP en este computador o, sin comprimir, una carpeta de SharePoint. */

export type TipoDeDestino = 'zip' | 'sharepoint'

export const SITIO_OTRO = 'Otra carpeta (pegar URL de SharePoint)'

/** Sitios o bibliotecas de SharePoint que ofrece la pantalla (los tres primeros son de ejemplo, por confirmar). */
export const SITIOS_DE_SHAREPOINT = ['Auditorías Externas PEB/Entregas2026', 'Gestión de Archivo (SGA) / Respaldos Masivos', 'Fiscalización y Contratos/Auditorías', SITIO_OTRO] as const

export const SI_YA_EXISTE = ['Sobrescribir', 'Omitir existente', 'Crear nueva versión'] as const
export type SiYaExiste = (typeof SI_YA_EXISTE)[number]

export interface DestinoDeLaEntrega {
  tipo: TipoDeDestino
  sitio: string
  /** Solo cuando el sitio es «Otra carpeta»: la dirección que se pega de SharePoint. */
  url: string
  /** Carpeta raíz de esta entrega; vacío = la que propone el sistema (el nombre del paquete). */
  raiz: string
  siYaExiste: SiYaExiste
}

export const DESTINO_INICIAL: DestinoDeLaEntrega = { tipo: 'zip', sitio: SITIOS_DE_SHAREPOINT[0], url: '', raiz: '', siYaExiste: 'Sobrescribir' }

export function raizDeLaEntrega(destino: DestinoDeLaEntrega, propuesta: string): string {
  return destino.raiz.trim() || propuesta
}

/** Un mensaje de lo que falta para guardar en SharePoint, o null si está todo (con .ZIP nunca falta nada). */
export function faltaParaElDestino(destino: DestinoDeLaEntrega, propuesta: string): string | null {
  if (destino.tipo !== 'sharepoint') return null
  if (destino.sitio === SITIO_OTRO && !/^https:\/\/\S+$/i.test(destino.url.trim())) return 'Pega la dirección (https://…) de la carpeta de SharePoint.'
  if (/[\\/:*?"<>|]/.test(raizDeLaEntrega(destino, propuesta))) return 'El nombre de la carpeta raíz no puede llevar \\ / : * ? " < > |.'
  return null
}

/** Dónde quedaría la entrega, para mostrarlo en el resumen. */
export function rutaEnSharepoint(destino: DestinoDeLaEntrega, propuesta: string): string {
  const base = destino.sitio === SITIO_OTRO ? destino.url.trim() : destino.sitio
  return `${base}/${raizDeLaEntrega(destino, propuesta)}`
}

const DIRECCIONES_DE_EJEMPLO: Record<string, string> = {
  [SITIOS_DE_SHAREPOINT[0]]: 'https://petrobrasbo.sharepoint.com/sites/AuditoriasPEB/Shared%20Documents/Entregas%202026',
  [SITIOS_DE_SHAREPOINT[1]]: 'https://petrobrasbo.sharepoint.com/sites/GestionArchivoPEB/Respaldos%20Masivos',
  [SITIOS_DE_SHAREPOINT[2]]: 'https://petrobrasbo.sharepoint.com/sites/ContratosPEB/Auditorias',
}

/** La dirección para compartir la carpeta de la entrega (de ejemplo: SharePoint es una maqueta sin conexión). */
export function enlaceDeSharepoint(destino: DestinoDeLaEntrega, propuesta: string): string {
  const base = destino.sitio === SITIO_OTRO ? destino.url.trim().replace(/\/+$/, '') : (DIRECCIONES_DE_EJEMPLO[destino.sitio] ?? '')
  return `${base}/${encodeURIComponent(raizDeLaEntrega(destino, propuesta))}`
}
