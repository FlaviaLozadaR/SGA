import { normalizarTexto } from '@/lib/texto'
import type { Documento, EstadoDocumento, Solicitud } from '@/modelo'

export type OrigenEtiqueta = 'todos' | Documento['formato']
type DocumentoEtiquetable = Documento & { estado: Exclude<EstadoDocumento, 'anulado'> }

const ETAPA_POR_ESTADO: Record<Exclude<EstadoDocumento, 'anulado'>, string> = {
  borrador: 'Producción',
  observado_datos: 'Producción',
  por_digitalizar: 'Digitalización',
  en_digitalizacion: 'Digitalización',
  observado_imagen: 'Digitalización',
  en_calidad: 'Control de calidad',
  publicado: 'Archivo',
}

export function etapaVisibleDeEtiqueta(estado: Exclude<EstadoDocumento, 'anulado'>): string {
  return ETAPA_POR_ESTADO[estado]
}

export function filtrarDocumentosParaEtiquetas(
  documentos: readonly Documento[],
  solicitudes: readonly Solicitud[],
  texto: string,
  origen: OrigenEtiqueta,
): DocumentoEtiquetable[] {
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  const solicitudPorId = new Map(solicitudes.map((solicitud) => [solicitud.id, solicitud]))

  return documentos.filter((documento): documento is DocumentoEtiquetable => {
    if (documento.estado === 'anulado') return false
    if (origen !== 'todos' && documento.formato !== origen) return false
    if (palabras.length === 0) return true

    const solicitud = solicitudPorId.get(documento.solicitudId)
    const indice = normalizarTexto(
      `${documento.codigoBarras} ${documento.codigoDocumento ?? ''} ${documento.titulo} ${solicitud?.codigoGenerico ?? ''}`,
    )
    return palabras.every((palabra) => indice.includes(palabra))
  })
}
