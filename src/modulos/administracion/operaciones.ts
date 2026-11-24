import { normalizarTexto } from '@/lib/texto'
import type { Documento, EventoHistorial, Id, Solicitud } from '@/modelo'
import type { Etapa } from '../inicio/etapas'
import { etapaDe } from '../inicio/etapas'
import { ETAPA_DE_DOCUMENTO } from './repositorio'

/**
 * «Operaciones y seguimiento»: una fila por documento (con la solicitud a la que pertenece) y una fila por cada solicitud que
 * todavía no tiene documentos, para que lo recién llegado también se vea. Las canceladas no salen.
 */
export interface FilaDeOperaciones {
  id: string
  solicitud: Solicitud
  /** `null` en una solicitud que todavía no tiene documentos. */
  documento: Documento | null
  etapa: Etapa
  /** Desde cuándo está así: el último cambio del historial o, si no hay, su fecha de registro. En ISO. */
  desde: string
}

const ultimoCambio = (eventos: readonly EventoHistorial[]) => eventos.reduce((max, e) => (e.fecha > max ? e.fecha : max), '')

export function filasDeOperaciones(solicitudes: readonly Solicitud[], documentos: readonly Documento[], historial: readonly EventoHistorial[]): FilaDeOperaciones[] {
  const porEntidad = new Map<string, EventoHistorial[]>()
  for (const evento of historial) {
    const clave = `${evento.entidad}:${evento.entidadId}`
    porEntidad.set(clave, [...(porEntidad.get(clave) ?? []), evento])
  }
  const desde = (entidad: 'documento' | 'solicitud', id: Id, respaldo: string) => ultimoCambio(porEntidad.get(`${entidad}:${id}`) ?? []) || respaldo

  const vigentes = documentos.filter((d) => d.estado !== 'anulado')
  const enCalidad = new Set(vigentes.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
  const solicitudDe = new Map(solicitudes.map((s) => [s.id, s]))
  const conDocumentos = new Set(vigentes.map((d) => d.solicitudId))

  const deDocumentos = vigentes.flatMap((documento): FilaDeOperaciones[] => {
    const solicitud = solicitudDe.get(documento.solicitudId)
    const etapa = ETAPA_DE_DOCUMENTO[documento.estado]
    if (!solicitud || !etapa || solicitud.estado === 'cancelada') return []
    return [{ id: `d:${documento.id}`, solicitud, documento, etapa, desde: desde('documento', documento.id, documento.fechaRegistro) }]
  })
  const deSolicitudes = solicitudes.flatMap((solicitud): FilaDeOperaciones[] => {
    if (conDocumentos.has(solicitud.id)) return []
    const etapa = etapaDe(solicitud, enCalidad)
    if (!etapa) return []
    return [{ id: `s:${solicitud.id}`, solicitud, documento: null, etapa, desde: desde('solicitud', solicitud.id, solicitud.fechaRecepcion) }]
  })
  // Lo más reciente primero.
  return [...deSolicitudes, ...deDocumentos].sort((a, b) => b.solicitud.codigoGenerico.localeCompare(a.solicitud.codigoGenerico) || a.id.localeCompare(b.id))
}

export type PestanaDeOperaciones = Etapa | 'todas'

export function contarPorEtapa(filas: readonly FilaDeOperaciones[]): Record<PestanaDeOperaciones, number> {
  const cuenta: Record<PestanaDeOperaciones, number> = { todas: filas.length, recoleccion: 0, ingreso: 0, procesamiento: 0, calidad: 0, digitalizacion: 0, archivo: 0 }
  for (const fila of filas) cuenta[fila.etapa] += 1
  return cuenta
}

/** Filtra por pestaña y por texto: código de solicitud, código de documento, título o nombre del responsable. */
export function filtrarOperaciones(filas: readonly FilaDeOperaciones[], pestana: PestanaDeOperaciones, texto: string, nombreDe: (id: Id | null) => string): FilaDeOperaciones[] {
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  return filas.filter((fila) => {
    if (pestana !== 'todas' && fila.etapa !== pestana) return false
    if (palabras.length === 0) return true
    const indice = normalizarTexto([fila.solicitud.codigoGenerico, fila.documento?.codigoBarras, fila.documento?.titulo, fila.solicitud.solicitante, nombreDe(fila.solicitud.responsableId)].filter(Boolean).join(' '))
    return palabras.every((p) => indice.includes(p))
  })
}

/** Una solicitud se puede reasignar mientras no haya cerrado su registro ni esté cancelada. */
export const ESTADOS_REASIGNABLES = ['recibida', 'asignada', 'en_proceso'] as const

/** Una solicitud «enviada» todavía no se recibió: al elegir responsable se recibe y se asigna en un solo paso. */
export const ESTADOS_ASIGNABLES_DESDE_OPERACIONES = ['enviada', ...ESTADOS_REASIGNABLES] as const

/** Cuánto tiempo pasó, en pocas palabras: «45m», «2h 15m», «3 d 4 h». `null` si la fecha no se entiende. */
export function formatearTranscurrido(desde: string, ahora: Date = new Date()): string | null {
  const inicio = Date.parse(desde.length === 10 ? `${desde}T00:00:00` : desde)
  if (Number.isNaN(inicio)) return null
  const minutos = Math.max(0, Math.floor((ahora.getTime() - inicio) / 60_000))
  if (minutos < 60) return `${minutos}m`
  const horas = Math.floor(minutos / 60)
  if (horas < 48) return `${horas}h ${String(minutos % 60).padStart(2, '0')}m`
  return `${Math.floor(horas / 24)} d ${horas % 24} h`
}
