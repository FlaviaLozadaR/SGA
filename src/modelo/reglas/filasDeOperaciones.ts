import { ACCION_CORREGIR_RECOLECCION, ACCION_TRANSCRIBIR, esArchivoFinal, solicitudSegunDocumento, type Documento, type EventoHistorial, type Id, type Solicitud } from '@/modelo'
import { etapaDe, etapaDelDocumento, type Etapa } from './etapasDelFlujo'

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

// Corregir un dato de la recolección no es avanzar: el tiempo de la etapa sigue contando igual.
const ultimoCambio = (eventos: readonly EventoHistorial[]) => eventos.reduce((max, e) => (e.accion !== ACCION_CORREGIR_RECOLECCION && e.accion !== ACCION_TRANSCRIBIR && e.fecha > max ? e.fecha : max), '')

/** El código sin el prefijo «SOL-» de los datos anteriores, para ordenar `2026-0150` y `SOL-2026-0149` en la misma lista. */
export const claveDeCodigo = (codigo: string) => codigo.replace(/^SOL-/, '')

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
    const etapa = etapaDelDocumento(documento, solicitud)
    if (!solicitud || !etapa || solicitud.estado === 'cancelada') return []
    // Despachado a Archivo Final: ya es Archivo Final y sale de Operaciones.
    if (esArchivoFinal(documento)) return []
    return [{ id: `d:${documento.id}`, solicitud: solicitudSegunDocumento(solicitud, documento), documento, etapa, desde: desde('documento', documento.id, documento.fechaRegistro) }]
  })
  const deSolicitudes = solicitudes.flatMap((solicitud): FilaDeOperaciones[] => {
    if (conDocumentos.has(solicitud.id)) return []
    const etapa = etapaDe(solicitud, enCalidad)
    if (!etapa) return []
    return [{ id: `s:${solicitud.id}`, solicitud, documento: null, etapa, desde: desde('solicitud', solicitud.id, solicitud.fechaRecepcion) }]
  })
  // Lo registrado más recientemente, primero: por su código, sin importar si trae el «SOL-» de antes (que ordenaría mal).
  return [...deSolicitudes, ...deDocumentos].sort((a, b) => claveDeCodigo(b.solicitud.codigoGenerico).localeCompare(claveDeCodigo(a.solicitud.codigoGenerico)) || a.id.localeCompare(b.id))
}
