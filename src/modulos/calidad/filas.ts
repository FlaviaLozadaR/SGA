import {
  documentosVigentesDelLote,
  marcasDeRevision,
  prioridadDeRevision,
  type Caja,
  type Documento,
  type EstadoDocumento,
  type Id,
  type Lote,
  type MarcasDeRevision,
  type Observacion,
  type Pagina,
  type Solicitud,
} from '@/modelo'

// ---------- Documentos ----------

/** Un documento en la cola de Calidad: por decidir («En calidad») o devuelto («Observado»). */
export interface FilaCalidad {
  id: Id
  documento: Documento
  estado: EstadoDocumento
  solicitudId: Id
  solicitudCodigo: string
  cajaId: Id | null
  cajaNumero: string
  gerenciaId: Id
  marcas: MarcasDeRevision
  prioridad: number
  /** Solo si está devuelto: por qué y desde cuándo. */
  motivoDevolucion: string | null
  fechaDevolucion: string | null
}

interface Entradas {
  documentos: readonly Documento[]
  paginas: readonly Pagina[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
  /** Si se dan, los documentos de un lote en calidad no se listan sueltos: se revisan desde su lote. */
  lotes?: readonly Lote[]
  observaciones?: readonly Observacion[]
  /** Agrega los documentos devueltos («Observado») al final. */
  incluirDevueltos?: boolean
  /** Agrega también los ya publicados (para ver un lote ya aprobado). */
  incluirPublicados?: boolean
}

const PRIORIDAD_DEVUELTO = 3
const PRIORIDAD_PUBLICADO = 4

const agruparPaginas = (paginas: readonly Pagina[]) => {
  const porDocumento = new Map<Id, Pagina[]>()
  for (const pagina of paginas) porDocumento.set(pagina.documentoId, [...(porDocumento.get(pagina.documentoId) ?? []), pagina])
  return porDocumento
}

/**
 * Los documentos «En calidad» que no están en un lote por aprobar (sueltos), con primero los que traen avisos, luego los
 * de conteo distinto y por código. Con `incluirDevueltos`, al final van los observados.
 */
export function construirFilasCalidad({ documentos, paginas, solicitudes, cajas, lotes, observaciones = [], incluirDevueltos = false, incluirPublicados = false }: Entradas): FilaCalidad[] {
  const codigoDeSolicitud = new Map(solicitudes.map((s) => [s.id, s.codigoGenerico]))
  const numeroDeCaja = new Map(cajas.map((c) => [c.id, c.numero]))
  const porDocumento = agruparPaginas(paginas)
  const lotesEnCalidad = lotes ? new Set(lotes.filter((l) => l.estado === 'en_calidad').map((l) => l.id)) : null
  const abiertas = new Map<Id, Observacion>()
  for (const obs of observaciones) {
    if (obs.estado !== 'abierta') continue
    const previa = abiertas.get(obs.documentoId)
    if (!previa || obs.fecha > previa.fecha) abiertas.set(obs.documentoId, obs)
  }

  const filas: FilaCalidad[] = []
  for (const documento of documentos) {
    const devuelto = documento.estado === 'observado_imagen' || documento.estado === 'observado_datos'
    const publicado = documento.estado === 'publicado'
    if (documento.estado !== 'en_calidad' && !(incluirDevueltos && devuelto) && !(incluirPublicados && publicado)) continue
    if (!devuelto && lotesEnCalidad && documento.loteId && lotesEnCalidad.has(documento.loteId)) continue
    const marcas = marcasDeRevision(documento, porDocumento.get(documento.id) ?? [])
    const observacion = devuelto ? abiertas.get(documento.id) : undefined
    filas.push({
      id: documento.id,
      documento,
      estado: documento.estado,
      solicitudId: documento.solicitudId,
      solicitudCodigo: codigoDeSolicitud.get(documento.solicitudId) ?? '',
      cajaId: documento.cajaId,
      cajaNumero: documento.cajaId ? (numeroDeCaja.get(documento.cajaId) ?? '') : '',
      gerenciaId: documento.gerenciaId,
      marcas,
      prioridad: devuelto ? PRIORIDAD_DEVUELTO : publicado ? PRIORIDAD_PUBLICADO : prioridadDeRevision(marcas),
      motivoDevolucion: observacion?.descripcion ?? null,
      fechaDevolucion: observacion?.fecha ?? null,
    })
  }
  return filas.sort((a, b) => a.prioridad - b.prioridad || a.documento.codigoBarras.localeCompare(b.documento.codigoBarras))
}

// ---------- Lotes ----------

/** Un lote «En calidad»: una sola aprobación publica todos sus documentos. */
export interface FilaLote {
  id: Id
  lote: Lote
  cajaId: Id
  cajaNumero: string
  gerenciaId: Id
  solicitudIds: Id[]
  solicitudCodigos: string[]
  /** Todos los documentos ligados al lote, también los devueltos que seguían ligados a él. */
  documentos: Documento[]
  /** Documentos «En calidad» que se publicarán al aprobar. */
  porAprobar: number
  devueltos: number
  paginas: number
  /** Cuántos documentos por aprobar traen páginas dudosas o corregidas a mano. */
  conAvisos: number
  prioridad: number
}

interface EntradasLote {
  lotes: readonly Lote[]
  documentos: readonly Documento[]
  paginas: readonly Pagina[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
}

export function construirFilasLote({ lotes, documentos, paginas, solicitudes, cajas }: EntradasLote): FilaLote[] {
  const codigoDeSolicitud = new Map(solicitudes.map((s) => [s.id, s.codigoGenerico]))
  const caja = new Map(cajas.map((c) => [c.id, c]))
  const porDocumento = agruparPaginas(paginas)

  return lotes
    .filter((l) => l.estado === 'en_calidad')
    .map((lote): FilaLote => {
      const delLote = documentos.filter((d) => d.loteId === lote.id)
      const porAprobar = delLote.filter((d) => d.estado === 'en_calidad')
      const conAvisos = porAprobar.filter((d) => marcasDeRevision(d, porDocumento.get(d.id) ?? []).conAvisos).length
      const solicitudIds = [...new Set(delLote.map((d) => d.solicitudId))]
      const cajaDelLote = caja.get(lote.cajaId)
      return {
        id: lote.id,
        lote,
        cajaId: lote.cajaId,
        cajaNumero: cajaDelLote?.numero ?? '',
        gerenciaId: cajaDelLote?.gerenciaId ?? delLote[0]?.gerenciaId ?? '',
        solicitudIds,
        solicitudCodigos: solicitudIds.map((id) => codigoDeSolicitud.get(id) ?? '').filter(Boolean),
        documentos: delLote,
        porAprobar: porAprobar.length,
        devueltos: delLote.length - documentosVigentesDelLote(delLote).length,
        paginas: lote.paginas,
        conAvisos,
        prioridad: -conAvisos,
      }
    })
    .sort((a, b) => a.prioridad - b.prioridad || a.lote.codigo.localeCompare(b.lote.codigo))
}

// ---------- Filtros y búsqueda (los mismos para lotes y documentos) ----------

export interface FiltrosCalidad {
  /** Ids de la gerencia elegida y sus subáreas; `null` si no se filtra por gerencia. */
  gerenciaIds: ReadonlySet<Id> | null
  solicitudId: Id | null
  cajaId: Id | null
  /** Solo los que tienen páginas dudosas o corregidas a mano. */
  soloConAvisos: boolean
}

export const SIN_FILTROS_CALIDAD: FiltrosCalidad = { gerenciaIds: null, solicitudId: null, cajaId: null, soloConAvisos: false }

export function filtrarFilasCalidad(filas: readonly FilaCalidad[], filtros: FiltrosCalidad): FilaCalidad[] {
  return filas.filter(
    (f) =>
      (!filtros.gerenciaIds || filtros.gerenciaIds.has(f.gerenciaId)) &&
      (!filtros.solicitudId || f.solicitudId === filtros.solicitudId) &&
      (!filtros.cajaId || f.cajaId === filtros.cajaId) &&
      (!filtros.soloConAvisos || f.marcas.conAvisos),
  )
}

export function filtrarFilasLote(filas: readonly FilaLote[], filtros: FiltrosCalidad): FilaLote[] {
  return filas.filter(
    (f) =>
      (!filtros.gerenciaIds || filtros.gerenciaIds.has(f.gerenciaId)) &&
      (!filtros.solicitudId || f.solicitudIds.includes(filtros.solicitudId)) &&
      (!filtros.cajaId || f.cajaId === filtros.cajaId) &&
      (!filtros.soloConAvisos || f.conAvisos > 0),
  )
}

/** Lo que se puede escribir para encontrar una fila: código, título, pedido, solicitud, caja, contenedor y gerencia. */
export function textoBusquedaFilaCalidad(fila: FilaCalidad, nombreGerencia: (id: Id) => string): string {
  const d = fila.documento
  return [d.codigoBarras, d.titulo, d.numeroPedido, fila.solicitudCodigo, fila.cajaNumero, d.contenedor, nombreGerencia(fila.gerenciaId)]
    .filter(Boolean)
    .join(' ')
}

/** Para un lote: su código, la caja, las solicitudes, la gerencia y los códigos, títulos y pedidos de sus documentos. */
export function textoBusquedaFilaLote(fila: FilaLote, nombreGerencia: (id: Id) => string): string {
  return [
    fila.lote.codigo,
    fila.cajaNumero,
    ...fila.solicitudCodigos,
    nombreGerencia(fila.gerenciaId),
    ...fila.documentos.flatMap((d) => [d.codigoBarras, d.titulo, d.numeroPedido]),
  ]
    .filter(Boolean)
    .join(' ')
}
