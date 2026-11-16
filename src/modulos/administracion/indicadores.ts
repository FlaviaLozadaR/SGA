import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import type { Documento, EstadoDocumento, EventoHistorial, Gerencia, Id, Solicitud, Usuario } from '@/modelo'

/**
 * Reportes e indicadores de gestión: todos los cálculos, como funciones puras sobre los datos del sistema. La pantalla solo los
 * muestra y los descarga. Los cuatro reportes comparten los mismos filtros.
 */

export interface FiltrosIndicadores {
  /** Fecha de inicio (ISO); vacío: sin límite. */
  desde: string
  hasta: string
  /** Una gerencia y sus subáreas; vacío: todas. */
  gerenciaId: Id | ''
  /** Solo para el volumen documental; vacío: todos los tipos. */
  tipoDocumentalId: Id | ''
}

export const FILTROS_INDICADORES_VACIOS: FiltrosIndicadores = { desde: '', hasta: '', gerenciaId: '', tipoDocumentalId: '' }

export const enRango = (fecha: string, desde: string, hasta: string) => {
  const dia = fecha.slice(0, 10)
  return (!desde || dia >= desde) && (!hasta || dia <= hasta)
}

const enGerencia = (gerenciaId: Id, subarbol: ReadonlySet<Id> | null) => subarbol === null || subarbol.has(gerenciaId)
const subarbolDe = (filtros: FiltrosIndicadores, gerencias: readonly Gerencia[]) => (filtros.gerenciaId ? idsConSubareas(filtros.gerenciaId, gerencias) : null)

// ---------- 1. Volumen documental por gerencia ----------

/** «Digitalizado»: el documento ya pasó por el escaneo (está en Calidad, la superó o fue devuelto por la imagen). */
export const ESTADOS_DIGITALIZADOS: readonly EstadoDocumento[] = ['en_calidad', 'observado_imagen', 'publicado']
/** «Archivado»: el documento está publicado y se puede buscar. */
export const ESTADO_ARCHIVADO: EstadoDocumento = 'publicado'

export interface FilaDeVolumen {
  gerenciaId: Id
  gerencia: string
  ingresados: number
  digitalizados: number
  archivados: number
}

/** Los documentos registrados en el rango, por la gerencia que es dueña de cada uno. Los anulados no cuentan. */
export function volumenPorGerencia(documentos: readonly Documento[], gerencias: readonly Gerencia[], filtros: FiltrosIndicadores): FilaDeVolumen[] {
  const subarbol = subarbolDe(filtros, gerencias)
  const porGerencia = new Map<Id, FilaDeVolumen>()
  for (const d of documentos) {
    if (d.estado === 'anulado' || !enRango(d.fechaRegistro, filtros.desde, filtros.hasta) || !enGerencia(d.gerenciaId, subarbol)) continue
    if (filtros.tipoDocumentalId && d.tipoDocumentalId !== filtros.tipoDocumentalId) continue
    const fila = porGerencia.get(d.gerenciaId) ?? { gerenciaId: d.gerenciaId, gerencia: rutaGerencia(d.gerenciaId, gerencias), ingresados: 0, digitalizados: 0, archivados: 0 }
    fila.ingresados += 1
    if (ESTADOS_DIGITALIZADOS.includes(d.estado)) fila.digitalizados += 1
    if (d.estado === ESTADO_ARCHIVADO) fila.archivados += 1
    porGerencia.set(d.gerenciaId, fila)
  }
  return [...porGerencia.values()].sort((a, b) => b.ingresados - a.ingresados || a.gerencia.localeCompare(b.gerencia, 'es'))
}

// ---------- 2. Tiempos de atención por etapa ----------

export type EtapaMedida = 'ingreso' | 'procesamiento' | 'digitalizacion' | 'calidad'

/** Qué mide cada etapa, entre qué dos hitos del historial. */
export const MEDIDAS_DE_ETAPA: { id: EtapaMedida; etapa: string; desde: string; hasta: string }[] = [
  { id: 'ingreso', etapa: 'Ingreso', desde: 'la recepción de la solicitud', hasta: 'su asignación a un responsable' },
  { id: 'procesamiento', etapa: 'Procesamiento', desde: 'la asignación de la solicitud', hasta: 'el registro del documento' },
  { id: 'digitalizacion', etapa: 'Digitalización', desde: 'el registro del documento', hasta: 'su envío a Calidad' },
  { id: 'calidad', etapa: 'Control de Calidad', desde: 'el envío a Calidad', hasta: 'la aprobación (publicación)' },
]

export interface FilaDeTiempo {
  id: EtapaMedida
  etapa: string
  /** Qué hitos delimitan la etapa. */
  mide: string
  /** Cuántos casos tenían los dos hitos registrados: sobre ellos se calcula. */
  muestras: number
  promedio: number | null
  mediana: number | null
  minimo: number | null
  maximo: number | null
}

const DIA_MS = 86_400_000
const aMs = (fecha: string) => Date.parse(fecha.length === 10 ? `${fecha}T00:00:00` : fecha)
const dias = (desde: string | undefined, hasta: string | undefined): number | null => {
  if (!desde || !hasta) return null
  const diferencia = (aMs(hasta) - aMs(desde)) / DIA_MS
  return Number.isNaN(diferencia) || diferencia < 0 ? null : diferencia
}

/** La fecha del primer evento de la entidad cuya acción empieza con el texto (sin tildes ni mayúsculas). */
function primerEvento(eventos: readonly EventoHistorial[] | undefined, accion: string): string | undefined {
  return (eventos ?? [])
    .filter((e) => normalizarTexto(e.accion).startsWith(accion))
    .map((e) => e.fecha)
    .sort()[0]
}

const resumir = (valores: number[]) => {
  if (valores.length === 0) return { promedio: null, mediana: null, minimo: null, maximo: null }
  const ordenados = [...valores].sort((a, b) => a - b)
  const medio = Math.floor(ordenados.length / 2)
  const mediana = ordenados.length % 2 === 1 ? ordenados[medio]! : (ordenados[medio - 1]! + ordenados[medio]!) / 2
  return { promedio: valores.reduce((a, b) => a + b, 0) / valores.length, mediana, minimo: ordenados[0]!, maximo: ordenados.at(-1)! }
}

/**
 * Cuántos días tarda cada etapa, a partir de lo que quedó en el Historial. Solo cuentan los casos que tienen los dos hitos; los
 * demás no entran. Es una aproximación: depende de cuántos eventos haya registrados.
 */
export function tiemposPorEtapa(solicitudes: readonly Solicitud[], documentos: readonly Documento[], historial: readonly EventoHistorial[], gerencias: readonly Gerencia[], filtros: FiltrosIndicadores): FilaDeTiempo[] {
  const subarbol = subarbolDe(filtros, gerencias)
  const eventosDe = new Map<string, EventoHistorial[]>()
  for (const e of historial) eventosDe.set(`${e.entidad}:${e.entidadId}`, [...(eventosDe.get(`${e.entidad}:${e.entidadId}`) ?? []), e])

  const muestras: Record<EtapaMedida, number[]> = { ingreso: [], procesamiento: [], digitalizacion: [], calidad: [] }
  const agregar = (etapa: EtapaMedida, valor: number | null) => {
    if (valor !== null) muestras[etapa].push(valor)
  }
  const dePorSolicitud = new Map<Id, Solicitud>()
  for (const s of solicitudes) {
    if (s.estado === 'cancelada' || !enRango(s.fechaRecepcion, filtros.desde, filtros.hasta) || !enGerencia(s.gerenciaId, subarbol)) continue
    dePorSolicitud.set(s.id, s)
    const eventos = eventosDe.get(`solicitud:${s.id}`)
    const recibida = primerEvento(eventos, 'recibio la solicitud') ?? s.fechaRecepcion
    agregar('ingreso', dias(recibida, primerEvento(eventos, 'asigno la solicitud')))
  }
  for (const d of documentos) {
    const solicitud = dePorSolicitud.get(d.solicitudId)
    if (!solicitud || d.estado === 'anulado') continue
    const deSolicitud = eventosDe.get(`solicitud:${solicitud.id}`)
    const deDocumento = eventosDe.get(`documento:${d.id}`)
    const asignada = primerEvento(deSolicitud, 'asigno la solicitud')
    const registrado = primerEvento(deDocumento, 'registro el documento')
    const aCalidad = primerEvento(deDocumento, 'envio a calidad')
    const publicado = primerEvento(deDocumento, 'aprobo el lote')
    agregar('procesamiento', dias(asignada, registrado))
    agregar('digitalizacion', dias(registrado, aCalidad))
    agregar('calidad', dias(aCalidad, publicado))
  }
  return MEDIDAS_DE_ETAPA.map((m) => ({ id: m.id, etapa: m.etapa, mide: `Desde ${m.desde} hasta ${m.hasta}`, muestras: muestras[m.id].length, ...resumir(muestras[m.id]) }))
}

// ---------- 3. Origen físico vs digital ----------

export interface FilaDeOrigen {
  /** `AAAA-MM`. */
  mes: string
  fisico: number
  digital: number
  total: number
  /** Qué porcentaje del mes fue digital (0 a 100, entero). */
  porcentajeDigital: number
}

/** Las solicitudes recibidas en el rango, mes a mes, según vengan en físico o ya digitales. Las canceladas no cuentan. */
export function origenPorMes(solicitudes: readonly Solicitud[], gerencias: readonly Gerencia[], filtros: FiltrosIndicadores): FilaDeOrigen[] {
  const subarbol = subarbolDe(filtros, gerencias)
  const porMes = new Map<string, { fisico: number; digital: number }>()
  for (const s of solicitudes) {
    if (s.estado === 'cancelada' || !enRango(s.fechaRecepcion, filtros.desde, filtros.hasta) || !enGerencia(s.gerenciaId, subarbol)) continue
    const mes = s.fechaRecepcion.slice(0, 7)
    const cuenta = porMes.get(mes) ?? { fisico: 0, digital: 0 }
    if (s.formato === 'digital') cuenta.digital += 1
    else cuenta.fisico += 1
    porMes.set(mes, cuenta)
  }
  return [...porMes.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, c]) => ({ mes, ...c, total: c.fisico + c.digital, porcentajeDigital: Math.round((c.digital * 100) / (c.fisico + c.digital)) }))
}

// ---------- 4. Carga operativa por responsable ----------

export interface FilaDeCarga {
  usuarioId: Id
  responsable: string
  rol: string
  /** Solicitudes asignadas a la persona que siguen en curso (asignadas o en proceso). */
  solicitudesActivas: number
  /** Documentos que guardó, registrados en el rango. */
  documentos: number
  enBorrador: number
  devueltos: number
  publicados: number
}

/** Por cada persona: lo que tiene asignado y lo que ha guardado. Solo aparecen quienes tienen algo. */
export function cargaPorResponsable(
  solicitudes: readonly Solicitud[],
  documentos: readonly Documento[],
  usuarios: readonly Pick<Usuario, 'id' | 'nombre' | 'roles'>[],
  etiquetaDeRol: (rol: string) => string,
  gerencias: readonly Gerencia[],
  filtros: FiltrosIndicadores,
): FilaDeCarga[] {
  const subarbol = subarbolDe(filtros, gerencias)
  const filas = new Map<Id, FilaDeCarga>()
  const de = (id: Id): FilaDeCarga | null => {
    const usuario = usuarios.find((u) => u.id === id)
    if (!usuario) return null
    const fila = filas.get(id) ?? { usuarioId: id, responsable: usuario.nombre, rol: etiquetaDeRol(usuario.roles[0] ?? ''), solicitudesActivas: 0, documentos: 0, enBorrador: 0, devueltos: 0, publicados: 0 }
    filas.set(id, fila)
    return fila
  }
  for (const s of solicitudes) {
    if (!s.responsableId || !['asignada', 'en_proceso'].includes(s.estado) || !enRango(s.fechaRecepcion, filtros.desde, filtros.hasta) || !enGerencia(s.gerenciaId, subarbol)) continue
    const fila = de(s.responsableId)
    if (fila) fila.solicitudesActivas += 1
  }
  for (const d of documentos) {
    if (d.estado === 'anulado' || !enRango(d.fechaRegistro, filtros.desde, filtros.hasta) || !enGerencia(d.gerenciaId, subarbol)) continue
    const fila = de(d.gestorId)
    if (!fila) continue
    fila.documentos += 1
    if (d.estado === 'borrador') fila.enBorrador += 1
    if (d.estado === 'observado_datos' || d.estado === 'observado_imagen') fila.devueltos += 1
    if (d.estado === 'publicado') fila.publicados += 1
  }
  return [...filas.values()].sort((a, b) => b.documentos + b.solicitudesActivas - (a.documentos + a.solicitudesActivas) || a.responsable.localeCompare(b.responsable, 'es'))
}

// ---------- Descargas ----------

/** La tabla lista para el Excel: título, filtros y fecha de descarga arriba, y después los encabezados y las filas. */
export function matrizDeReporte(titulo: string, resumenDeFiltros: string, descargado: string, encabezados: readonly string[], filas: readonly (readonly (string | number | null)[])[]): (string | number)[][] {
  return [[titulo], [`Filtros: ${resumenDeFiltros}`], [`Descargado el ${descargado}`], [], [...encabezados], ...filas.map((f) => f.map((c) => c ?? ''))]
}

/** Un nombre de archivo sin tildes ni espacios. */
export const nombreDeArchivo = (titulo: string) => normalizarTexto(titulo).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

export function resumenDeFiltros(filtros: FiltrosIndicadores, gerencias: readonly Gerencia[], tipoNombre: (id: Id) => string): string {
  const partes = [
    filtros.desde || filtros.hasta ? `del ${filtros.desde || 'inicio'} al ${filtros.hasta || 'hoy'}` : 'todas las fechas',
    filtros.gerenciaId ? `gerencia ${rutaGerencia(filtros.gerenciaId, gerencias)} (con sus subáreas)` : 'todas las gerencias',
  ]
  if (filtros.tipoDocumentalId) partes.push(`tipo ${tipoNombre(filtros.tipoDocumentalId)}`)
  return partes.join(' · ')
}
