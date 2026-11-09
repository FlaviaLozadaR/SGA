import {
  marcasDeRevision,
  prioridadDeRevision,
  type Caja,
  type Documento,
  type Id,
  type MarcasDeRevision,
  type Pagina,
  type Solicitud,
} from '@/modelo'

/** Un documento que espera la decisión de Calidad, con lo que la pantalla necesita mostrar. */
export interface FilaCalidad {
  id: Id
  documento: Documento
  solicitudId: Id
  solicitudCodigo: string
  cajaId: Id | null
  cajaNumero: string
  gerenciaId: Id
  marcas: MarcasDeRevision
  prioridad: number
}

interface Entradas {
  documentos: readonly Documento[]
  paginas: readonly Pagina[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
}

/** Solo los documentos «En calidad»: primero los que traen avisos, luego los de conteo distinto, y por código. */
export function construirFilasCalidad({ documentos, paginas, solicitudes, cajas }: Entradas): FilaCalidad[] {
  const codigoDeSolicitud = new Map(solicitudes.map((s) => [s.id, s.codigoGenerico]))
  const numeroDeCaja = new Map(cajas.map((c) => [c.id, c.numero]))
  const porDocumento = new Map<Id, Pagina[]>()
  for (const pagina of paginas) porDocumento.set(pagina.documentoId, [...(porDocumento.get(pagina.documentoId) ?? []), pagina])

  return documentos
    .filter((d) => d.estado === 'en_calidad')
    .map((documento): FilaCalidad => {
      const marcas = marcasDeRevision(documento, porDocumento.get(documento.id) ?? [])
      return {
        id: documento.id,
        documento,
        solicitudId: documento.solicitudId,
        solicitudCodigo: codigoDeSolicitud.get(documento.solicitudId) ?? '',
        cajaId: documento.cajaId,
        cajaNumero: documento.cajaId ? (numeroDeCaja.get(documento.cajaId) ?? '') : '',
        gerenciaId: documento.gerenciaId,
        marcas,
        prioridad: prioridadDeRevision(marcas),
      }
    })
    .sort((a, b) => a.prioridad - b.prioridad || a.documento.codigoBarras.localeCompare(b.documento.codigoBarras))
}

export interface FiltrosCalidad {
  /** Ids de la gerencia elegida y sus subáreas; `null` si no se filtra por gerencia. */
  gerenciaIds: ReadonlySet<Id> | null
  solicitudId: Id | null
  cajaId: Id | null
  /** Solo los que traen páginas dudosas o corregidas a mano. */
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

/** Lo que se puede escribir para encontrar una fila: código, título, pedido, solicitud, caja, contenedor y gerencia. */
export function textoBusquedaFilaCalidad(fila: FilaCalidad, nombreGerencia: (id: Id) => string): string {
  const d = fila.documento
  return [d.codigoBarras, d.titulo, d.numeroPedido, fila.solicitudCodigo, fila.cajaNumero, d.contenedor, nombreGerencia(fila.gerenciaId)]
    .filter(Boolean)
    .join(' ')
}
