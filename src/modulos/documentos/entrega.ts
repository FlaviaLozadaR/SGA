import { idsConSubareas } from '@/lib/gerencias'
import type { Documento, EstadoDocumento, Gerencia, Id } from '@/modelo'

/**
 * «Entrega de documentos»: la lista de documentos por estado y por gerencia, como en el SGA actual. Los cinco estados del SGA
 * (Borrador, Pendientes, Verificados, Rechazados, Aprobado) se traducen a los del flujo de este sistema. Esa correspondencia es
 * un dato de ejemplo, sin confirmar con el cliente, y se cambia en `ESTADOS_DE_DOCUMENTO_DE_ENTREGA`.
 */

export const ESTADOS_DE_ENTREGA = ['borrador', 'pendientes', 'verificados', 'rechazados', 'aprobado'] as const
export type EstadoDeEntrega = (typeof ESTADOS_DE_ENTREGA)[number]

export const ETIQUETAS_ESTADO_DE_ENTREGA: Record<EstadoDeEntrega, string> = {
  borrador: 'Borrador',
  pendientes: 'Pendientes',
  verificados: 'Verificados',
  rechazados: 'Rechazados',
  aprobado: 'Aprobado',
}

export const ESTADOS_DE_DOCUMENTO_DE_ENTREGA: Record<EstadoDeEntrega, readonly EstadoDocumento[]> = {
  borrador: ['borrador'],
  // Registrados, esperando su escaneo.
  pendientes: ['por_digitalizar', 'en_digitalizacion'],
  // Escaneados y revisados, esperando la aprobación de Calidad.
  verificados: ['en_calidad'],
  // Devueltos por un error de datos o de imagen.
  rechazados: ['observado_datos', 'observado_imagen'],
  aprobado: ['publicado'],
}

/** La ruta de una gerencia con sus códigos, como en el SGA: `PEB/CORP/CAS`. */
export function rutaDeCodigos(id: Id, gerencias: readonly Gerencia[]): string {
  const partes: string[] = []
  let actual = gerencias.find((g) => g.id === id)
  while (actual) {
    partes.unshift(actual.codigo)
    const padreId = actual.padreId
    actual = padreId ? gerencias.find((g) => g.id === padreId) : undefined
  }
  return partes.join('/')
}

/** Las gerencias para el selector, con su ruta y en orden alfabético de la ruta (PEB, PEB/CORP, PEB/CORP/CAS…). */
export function opcionesDeGerencia(gerencias: readonly Gerencia[]): { id: Id; ruta: string }[] {
  return gerencias.map((g) => ({ id: g.id, ruta: rutaDeCodigos(g.id, gerencias) })).sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'))
}

export interface ConsultaDeEntrega {
  estado: EstadoDeEntrega
  /** Una gerencia (con sus subáreas) o vacío para todas. */
  gerenciaId: Id | ''
}

/** Los documentos de ese estado y esa gerencia, por código de barras. Los anulados no están en ningún estado. */
export function traerDocumentos(documentos: readonly Documento[], consulta: ConsultaDeEntrega, gerencias: readonly Gerencia[]): Documento[] {
  const estados = ESTADOS_DE_DOCUMENTO_DE_ENTREGA[consulta.estado]
  const gerenciasIncluidas = consulta.gerenciaId ? idsConSubareas(consulta.gerenciaId, gerencias) : null
  return documentos
    .filter((d) => estados.includes(d.estado) && (!gerenciasIncluidas || gerenciasIncluidas.has(d.gerenciaId)))
    .sort((a, b) => a.codigoBarras.localeCompare(b.codigoBarras))
}

export const TAMANO_PAGINA_DE_ENTREGA = 15

export interface PaginaDeEntrega<T> {
  filas: T[]
  total: number
  pagina: number
  totalPaginas: number
}

export function paginarEntrega<T>(items: readonly T[], pagina: number, tamano = TAMANO_PAGINA_DE_ENTREGA): PaginaDeEntrega<T> {
  const totalPaginas = Math.max(1, Math.ceil(items.length / tamano))
  const actual = Math.min(Math.max(1, pagina), totalPaginas)
  return { filas: items.slice((actual - 1) * tamano, actual * tamano), total: items.length, pagina: actual, totalPaginas }
}

/** O de original, C de copia. */
export const letraDeVersion = (version: Documento['version']): string => (version === 'original' ? 'O' : 'C')

/** La ubicación del documento: su caja y su cocido. */
export function ubicacionDelDocumento(documento: Pick<Documento, 'contenedor'>, numeroDeCaja: string): string {
  if (!numeroDeCaja) return ''
  return `Caja ${numeroDeCaja}${documento.contenedor ? ` · ${documento.contenedor}` : ''}`
}
