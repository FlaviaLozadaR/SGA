import { normalizarTexto } from '@/lib/texto'
import {
  compararConteo,
  devolucionDeCalidad,
  estadoDeCola,
  paginasActivas,
  resumirPaginas,
  type Caja,
  type ConteoDePaginas,
  type Documento,
  type EstadoCola,
  type EstadoDocumento,
  type Id,
  type Observacion,
  type Pagina,
  type Solicitud,
} from '@/modelo'
import type { FaseTrabajo, ProgresoDeDocumento } from './cola'

/** Un documento en la cola de digitalización, con todo lo que la pantalla necesita mostrar. */
export interface FilaCola {
  id: Id
  documento: Documento
  solicitudId: Id
  solicitudCodigo: string
  cajaId: Id | null
  cajaNumero: string
  gerenciaId: Id
  /** El que se muestra: un documento que quedó «limpiando» sin trabajo en marcha se muestra «con error». */
  estado: EstadoCola
  interrumpido: boolean
  fase: FaseTrabajo | null
  progreso: ProgresoDeDocumento | null
  /** Páginas del escaneo, sin las eliminadas. */
  paginasActivas: number
  limpias: number
  /** Números de las páginas dudosas. */
  dudosas: number[]
  conError: number
  /** Solo si ya hay escaneo. */
  conteo: ConteoDePaginas | null
  /** Por qué terminó con error, o por qué no se pudo subir. */
  motivo: string | null
  /** Si Calidad lo devolvió por la imagen: lo que escribió y la página que señaló. */
  devolucion: { motivo: string; paginaNumero: number | null } | null
}

interface Entradas {
  documentos: readonly Documento[]
  paginas: readonly Pagina[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
  progreso: readonly ProgresoDeDocumento[]
  /** Por qué falló un documento antes de empezar. */
  fallo: (documentoId: Id) => string | undefined
  /** Las observaciones abiertas, para mostrar por qué Calidad devolvió un documento. */
  observaciones?: readonly Observacion[]
}

const MOTIVO_INTERRUMPIDO = 'La limpieza se interrumpió (se cerró o se recargó la página). Reintenta: solo se vuelven a limpiar las páginas pendientes.'

/** Cuanto menor, antes aparece: lo que necesita atención primero, lo ya terminado al final. */
const PRIORIDAD: Record<EstadoCola, number> = {
  con_error: 0,
  limpiando: 1,
  por_digitalizar: 2,
  limpio_con_avisos: 3,
  corregido_a_mano: 4,
  limpio: 5,
}

export function construirFilas({ documentos, paginas, solicitudes, cajas, progreso, fallo, observaciones = [] }: Entradas): FilaCola[] {
  const codigoDeSolicitud = new Map(solicitudes.map((s) => [s.id, s.codigoGenerico]))
  const numeroDeCaja = new Map(cajas.map((c) => [c.id, c.numero]))
  const trabajoDe = new Map(progreso.map((p) => [p.documentoId, p]))
  const paginasPorDocumento = new Map<Id, Pagina[]>()
  for (const pagina of paginas) paginasPorDocumento.set(pagina.documentoId, [...(paginasPorDocumento.get(pagina.documentoId) ?? []), pagina])

  const filas: FilaCola[] = []
  for (const documento of documentos) {
    const base = estadoDeCola(documento)
    if (!base) continue
    const trabajo = trabajoDe.get(documento.id) ?? null
    const interrumpido = base === 'limpiando' && !trabajo
    const propias = paginasPorDocumento.get(documento.id) ?? []
    const resumen = resumirPaginas(propias)
    const tieneEscaneo = documento.limpieza != null && propias.length > 0
    filas.push({
      id: documento.id,
      documento,
      solicitudId: documento.solicitudId,
      solicitudCodigo: codigoDeSolicitud.get(documento.solicitudId) ?? '',
      cajaId: documento.cajaId,
      cajaNumero: documento.cajaId ? (numeroDeCaja.get(documento.cajaId) ?? '') : '',
      gerenciaId: documento.gerenciaId,
      estado: interrumpido ? 'con_error' : base,
      interrumpido,
      fase: trabajo?.fase ?? null,
      progreso: trabajo,
      paginasActivas: paginasActivas(propias).length,
      limpias: resumen.limpias + resumen.corregidas,
      dudosas: resumen.dudosas.map((p) => p.numero),
      conError: resumen.conError.length,
      conteo: tieneEscaneo ? compararConteo(documento.cantidadPaginas, resumen.total) : null,
      motivo: interrumpido ? MOTIVO_INTERRUMPIDO : (documento.motivoLimpieza ?? fallo(documento.id) ?? null),
      devolucion: documento.estado === 'observado_imagen' ? devolucionDeCalidad(observaciones, documento.id) : null,
    })
  }
  return filas.sort((a, b) => PRIORIDAD[a.estado] - PRIORIDAD[b.estado] || a.documento.codigoBarras.localeCompare(b.documento.codigoBarras))
}

export interface FiltrosCola {
  estado: EstadoCola | null
  /** Ids de la gerencia elegida y sus subáreas; `null` si no se filtra por gerencia. */
  gerenciaIds: ReadonlySet<Id> | null
  solicitudId: Id | null
  cajaId: Id | null
  /** Estado del documento en el flujo (por ejemplo, el que manda el Inicio). */
  estadosDocumento: readonly EstadoDocumento[] | null
}

export const SIN_FILTROS: FiltrosCola = { estado: null, gerenciaIds: null, solicitudId: null, cajaId: null, estadosDocumento: null }

/** Todos los filtros salvo el de estado: con ellos se cuenta cuántos hay de cada estado. */
export function filtrarSinEstado(filas: readonly FilaCola[], filtros: FiltrosCola): FilaCola[] {
  return filas.filter(
    (f) =>
      (!filtros.gerenciaIds || filtros.gerenciaIds.has(f.gerenciaId)) &&
      (!filtros.solicitudId || f.solicitudId === filtros.solicitudId) &&
      (!filtros.cajaId || f.cajaId === filtros.cajaId) &&
      (!filtros.estadosDocumento || filtros.estadosDocumento.includes(f.documento.estado)),
  )
}

export function filtrarFilas(filas: readonly FilaCola[], filtros: FiltrosCola): FilaCola[] {
  return filtrarSinEstado(filas, filtros).filter((f) => !filtros.estado || f.estado === filtros.estado)
}

export function contarPorEstado(filas: readonly FilaCola[]): Record<EstadoCola, number> {
  const cuenta: Record<EstadoCola, number> = { por_digitalizar: 0, limpiando: 0, limpio: 0, limpio_con_avisos: 0, corregido_a_mano: 0, con_error: 0 }
  for (const fila of filas) cuenta[fila.estado] += 1
  return cuenta
}

/** Lo que se puede escribir para encontrar una fila: código, título, pedido, solicitud, caja y contenedor. */
export function textoBusquedaFila(fila: FilaCola, nombreGerencia: (id: Id) => string): string {
  const d = fila.documento
  return [d.codigoBarras, d.titulo, d.numeroPedido, fila.solicitudCodigo, fila.cajaNumero, d.contenedor, nombreGerencia(fila.gerenciaId)]
    .filter(Boolean)
    .join(' ')
}

export { normalizarTexto }
