import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { fechaParaBuscar, nombreDeEtapa, palabrasBuscadas, SINONIMOS_DE_ETAPA } from '../busqueda/motorDeBusqueda'
import { normalizarTexto } from '@/lib/texto'
import { ACCION_CORREGIR_RECOLECCION, esArchivoFinal, puedeEjecutar, type Actor, solicitudSegunDocumento, type Documento, type EventoHistorial, type Id, type Solicitud, esSupervisor } from '@/modelo'
import type { Etapa } from '../inicio/etapas'
import { etapaDe } from '../inicio/etapas'
import { etapaDelDocumento } from './repositorio'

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

export interface TransicionDeEtapa {
  destino: Etapa
  accion: 'recibir'
}

// Corregir un dato de la recolección no es avanzar: el tiempo de la etapa sigue contando igual.
const ultimoCambio = (eventos: readonly EventoHistorial[]) => eventos.reduce((max, e) => (e.accion !== ACCION_CORREGIR_RECOLECCION && e.fecha > max ? e.fecha : max), '')

export function eventoDeRecoleccion(eventos: readonly EventoHistorial[]): EventoHistorial | null {
  return (
    eventos
      .filter((evento) => {
        const accion = normalizarTexto(evento.accion)
        return accion.includes('recibio la solicitud') || accion.includes('recoleccion fisica confirmada')
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha))[0] ?? null
  )
}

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

/** Las filas de una misma solicitud en una misma etapa, juntas. */
export interface GrupoDeOperaciones {
  id: string
  solicitud: Solicitud
  etapa: Etapa
  /** Una por documento; una sola, sin documento, si la solicitud todavía no tiene. */
  filas: FilaDeOperaciones[]
  /** El último cambio de cualquiera de ellas. */
  desde: string
}

/** Junta las filas por solicitud y etapa, en el orden en que vienen. */
export function agruparPorSolicitud(filas: readonly FilaDeOperaciones[]): GrupoDeOperaciones[] {
  const grupos = new Map<string, GrupoDeOperaciones>()
  for (const fila of filas) {
    const id = `${fila.solicitud.id}:${fila.etapa}`
    const grupo = grupos.get(id)
    if (!grupo) grupos.set(id, { id, solicitud: fila.solicitud, etapa: fila.etapa, filas: [fila], desde: fila.desde })
    else {
      grupo.filas.push(fila)
      if (fila.desde > grupo.desde) grupo.desde = fila.desde
    }
  }
  return [...grupos.values()]
}

export type PestanaDeOperaciones = Etapa | 'todas'

export function contarPorEtapa(filas: readonly FilaDeOperaciones[]): Record<PestanaDeOperaciones, number> {
  const cuenta: Record<PestanaDeOperaciones, number> = { todas: filas.length, recoleccion: 0, ingreso: 0, procesamiento: 0, calidad: 0, digitalizacion: 0, archivo: 0 }
  for (const fila of filas) cuenta[fila.etapa] += 1
  return cuenta
}

/** Acciones reales disponibles desde Operaciones; las demás etapas avanzan desde Registro, Digitalización o Calidad. */
/**
 * En Operaciones la única etapa que se cambia a mano es Recolección → Ingreso (registrar la recolección). Pasada esa, la etapa no se
 * cambia desde aquí: avanza sola con el trabajo del flujo.
 */
export function transicionesDeEtapa(fila: FilaDeOperaciones, actor: Actor): TransicionDeEtapa[] {
  // Pasa a Ingreso quien recogió (el responsable asignado) o el Supervisor, y solo lo físico: lo digital entra directo a Ingreso.
  const quienPuede = esSupervisor(actor.rol) || (fila.solicitud.responsableId !== null && fila.solicitud.responsableId === actor.usuarioId)
  if (!fila.documento && fila.etapa === 'recoleccion' && quienPuede && puedeEjecutar('recibir', fila.solicitud, actor)) {
    return [{ destino: 'ingreso', accion: 'recibir' }]
  }
  return []
}

/**
 * Filtra por pestaña y por texto. Se busca en todo lo que se ve en la fila: los códigos, el título, la etapa, la fecha, el origen,
 * la estación, el solicitante y el responsable. `textoExtra` suma lo que depende de los catálogos (gerencia, tipos…).
 */
export function filtrarOperaciones(
  filas: readonly FilaDeOperaciones[],
  pestana: PestanaDeOperaciones,
  texto: string,
  nombreDe: (id: Id | null) => string,
  textoExtra?: (fila: FilaDeOperaciones) => string,
): FilaDeOperaciones[] {
  const palabras = palabrasBuscadas(texto)
  return filas.filter((fila) => {
    if (pestana !== 'todas' && fila.etapa !== pestana) return false
    if (palabras.length === 0) return true
    const s = fila.solicitud
    const indice = normalizarTexto(
      [
        s.codigoGenerico,
        fila.documento?.codigoBarras,
        fila.documento?.codigoDocumento,
        fila.documento?.titulo,
        s.solicitante,
        s.observaciones,
        s.ubicacionTemporal,
        nombreDe(s.responsableId),
        nombreDeEtapa(fila.etapa),
        SINONIMOS_DE_ETAPA[fila.etapa],
        fechaParaBuscar(s.fechaRecepcion),
        ETIQUETAS_FORMATO_SOLICITUD[s.formato],
        textoExtra?.(fila),
      ]
        .filter(Boolean)
        .join(' '),
    )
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

/** Cuánto se señala una solicitud con el punto amarillo después de recibir un PDF. */
export const MINUTOS_DE_PDF_RECIENTE = 30

/** ¿Alguno de estos documentos recibió su PDF hace poco? La hora de carga es la local, sin zona. */
export function recibioPdfHacePoco(documentos: readonly (Documento | null)[], ahora: Date = new Date()): boolean {
  return documentos.some((d) => {
    if (!d?.pdf) return false
    return ahora.getTime() - Date.parse(d.pdf.fecha) < MINUTOS_DE_PDF_RECIENTE * 60_000
  })
}

/** Las tarjetas de Seguimiento. Cada página de un PDF cargado es una imagen. */
export function resumenDeDocumentos(documentos: readonly (Documento | null)[]) {
  const unicos = [...new Map(documentos.flatMap((d) => (d ? [[d.id, d] as const] : []))).values()]
  const conPdf = unicos.flatMap((d) => (d.pdf ? [d.pdf] : []))
  return {
    documentos: unicos.length,
    conPdf: conPdf.length,
    imagenes: conPdf.reduce((suma, pdf) => suma + (pdf.paginas ?? 0), 0),
    /** PDF de los que no se pudo saber cuántas páginas traen. */
    sinContar: conPdf.filter((pdf) => !pdf.paginas).length,
  }
}
