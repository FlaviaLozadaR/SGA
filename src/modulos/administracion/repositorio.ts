import { idsConSubareas } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { grupoDe } from '@/lib/tiposDocumentales'
import type { Documento, EstadoDocumento, FormatoSolicitud, Gerencia, Id, Proveedor, Solicitud, TipoDocumental } from '@/modelo'
import { textoBusquedaDoc } from '../busqueda/busqueda'
import type { Etapa } from '../inicio/etapas'

/**
 * En qué etapa del flujo está un documento. Un documento ya existe cuando se registra, así que su recorrido empieza en
 * Producción. Los anulados no están en ninguna etapa: no salen en la búsqueda.
 */
export const ETAPA_DE_DOCUMENTO: Record<EstadoDocumento, Etapa | null> = {
  borrador: 'procesamiento',
  observado_datos: 'procesamiento',
  por_digitalizar: 'digitalizacion',
  en_digitalizacion: 'digitalizacion',
  observado_imagen: 'digitalizacion',
  en_calidad: 'calidad',
  publicado: 'archivo',
  anulado: null,
}

/** La etapa de un documento, contando la de su solicitud: mientras ella siga en Ingreso, lo guardado también está en Ingreso. */
export function etapaDelDocumento(documento: Pick<Documento, 'estado'>, solicitud: Pick<Solicitud, 'estado' | 'formato'> | undefined): Etapa | null {
  const enIngreso = solicitud && (solicitud.estado === 'recibida' || solicitud.estado === 'asignada' || (solicitud.estado === 'enviada' && solicitud.formato === 'digital'))
  return documento.estado === 'borrador' && enIngreso ? 'ingreso' : ETAPA_DE_DOCUMENTO[documento.estado]
}

export interface FiltrosRepositorio {
  texto: string
  /** Una gerencia y sus subáreas; vacío: todas. */
  gerenciaId: Id | ''
  /** El Tipo documental (con todos sus subtipos); vacío: todos. */
  tipo: string
  origen: FormatoSolicitud | ''
  etapa: Etapa | ''
}

export const FILTROS_REPOSITORIO_VACIOS: FiltrosRepositorio = { texto: '', gerenciaId: '', tipo: '', origen: '', etapa: '' }

interface Catalogos {
  gerencias: readonly Gerencia[]
  tiposDocumentales: readonly TipoDocumental[]
  proveedores: readonly Proveedor[]
}

export interface ResultadoRepositorio {
  documento: Documento
  solicitud: Solicitud | undefined
  etapa: Etapa
}

/**
 * Busca en todos los documentos, archivados o en proceso, por código de documento, código de solicitud, título o referencia,
 * y los filtra por gerencia (con sus subáreas) y por tipo documental. Los anulados no salen. Del más reciente al más antiguo.
 */
export function buscarEnRepositorio(
  documentos: readonly Documento[],
  solicitudes: readonly Solicitud[],
  filtros: FiltrosRepositorio,
  catalogos: Catalogos,
): ResultadoRepositorio[] {
  const palabras = normalizarTexto(filtros.texto).split(/\s+/).filter(Boolean)
  const gerencias = filtros.gerenciaId ? idsConSubareas(filtros.gerenciaId, catalogos.gerencias) : null
  const solicitudDe = new Map(solicitudes.map((s) => [s.id, s]))
  const delTipo = filtros.tipo ? new Set(catalogos.tiposDocumentales.filter((t) => grupoDe(t) === filtros.tipo).map((t) => t.id)) : null

  return documentos
    .flatMap((documento): ResultadoRepositorio[] => {
      const etapa = etapaDelDocumento(documento, solicitudDe.get(documento.solicitudId))
      if (!etapa) return []
      if (gerencias && !gerencias.has(documento.gerenciaId)) return []
      if (delTipo && !delTipo.has(documento.tipoDocumentalId)) return []
      if (filtros.origen && documento.formato !== filtros.origen) return []
      if (filtros.etapa && etapa !== filtros.etapa) return []
      const solicitud = solicitudDe.get(documento.solicitudId)
      if (palabras.length > 0) {
        const indice = normalizarTexto(`${textoBusquedaDoc(documento, catalogos)} ${solicitud?.codigoGenerico ?? ''}`)
        if (!palabras.every((p) => indice.includes(p))) return []
      }
      return [{ documento, solicitud, etapa }]
    })
    .sort((a, b) => b.documento.fechaRegistro.localeCompare(a.documento.fechaRegistro) || b.documento.id.localeCompare(a.documento.id))
}
