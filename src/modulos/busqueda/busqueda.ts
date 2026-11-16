import { normalizarTexto } from '@/lib/texto'
import type { Documento, Proveedor, TipoDocumental } from '@/modelo'

export const ETIQUETAS_CLASE: Record<string, string> = {
  fiscalizacion: 'Fiscalización',
  contrato: 'Contrato',
}

export interface FiltrosBusqueda {
  texto: string
  anio: string
  /** Fechas en ISO (aaaa-mm-dd), ambas incluidas; vacío = sin límite. Se miran contra la fecha del documento. */
  desde: string
  hasta: string
  tipoDocumentalId: string
  clase: string
  campoId: string
  valorCampo: string
}

export const FILTROS_VACIOS: FiltrosBusqueda = {
  texto: '',
  anio: '',
  desde: '',
  hasta: '',
  tipoDocumentalId: '',
  clase: '',
  campoId: '',
  valorCampo: '',
}

export function hayFiltrosActivos(filtros: FiltrosBusqueda): boolean {
  return Object.values(filtros).some((v) => v !== '')
}

interface CatalogosBusqueda {
  tiposDocumentales: readonly TipoDocumental[]
  proveedores: readonly Proveedor[]
}

/** Texto indexable del documento: título, pedido, boletín, contrato marco, HES, tipo documental, proveedor y campos propios. */
export function textoBusquedaDoc(doc: Documento, catalogos: CatalogosBusqueda): string {
  const tipo = catalogos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)
  const proveedor = doc.proveedorId ? catalogos.proveedores.find((p) => p.id === doc.proveedorId) : null
  return [
    doc.titulo,
    doc.codigoBarras,
    doc.numeroPedido,
    doc.numeroBoletin,
    doc.contratoMarco,
    doc.ges,
    doc.codigoDocumento,
    tipo?.nombre,
    proveedor?.empresa,
    proveedor?.nombre,
    ...Object.values(doc.valoresCampos),
  ]
    .filter(Boolean)
    .join(' ')
}

/** Año de gestión: año de fechaDocumento si existe, si no año de fechaRegistro. */
export function anioDeGestion(doc: Pick<Documento, 'fechaDocumento' | 'fechaRegistro'>): string {
  return (doc.fechaDocumento ?? doc.fechaRegistro).slice(0, 4)
}

/** Aplica todos los filtros; solo devuelve documentos publicados. */
export function filtrarDocumentos(
  documentos: readonly Documento[],
  filtros: FiltrosBusqueda,
  catalogos: CatalogosBusqueda,
): Documento[] {
  const palabras = normalizarTexto(filtros.texto).split(/\s+/).filter(Boolean)

  return documentos.filter((doc) => {
    if (doc.estado !== 'publicado') return false

    if (palabras.length > 0) {
      const indice = normalizarTexto(textoBusquedaDoc(doc, catalogos))
      if (!palabras.every((p) => indice.includes(p))) return false
    }

    if (filtros.anio && anioDeGestion(doc) !== filtros.anio) return false
    const fecha = (doc.fechaDocumento ?? doc.fechaRegistro).slice(0, 10)
    if (filtros.desde && fecha < filtros.desde) return false
    if (filtros.hasta && fecha > filtros.hasta) return false
    if (filtros.tipoDocumentalId && doc.tipoDocumentalId !== filtros.tipoDocumentalId) return false
    if (filtros.clase && doc.clase !== filtros.clase) return false
    if (filtros.campoId && filtros.valorCampo.trim()) {
      const valorDoc = doc.valoresCampos[filtros.campoId] ?? ''
      if (!normalizarTexto(valorDoc).includes(normalizarTexto(filtros.valorCampo.trim()))) return false
    }

    return true
  })
}

/** Nombre del archivo que se descarga: código de barras + extensión .txt */
export function nombreArchivoDescarga(doc: Pick<Documento, 'codigoBarras'>): string {
  return `${doc.codigoBarras}.txt`
}

/** Nombre del PDF con las páginas escaneadas: código de barras + .pdf */
export function nombreArchivoPdf(doc: Pick<Documento, 'codigoBarras'>): string {
  return `${doc.codigoBarras}.pdf`
}

/** Años de gestión únicos de los documentos publicados, de más reciente a más antiguo. */
export function aniosDisponibles(documentos: readonly Documento[]): string[] {
  return [
    ...new Set(documentos.filter((d) => d.estado === 'publicado').map(anioDeGestion)),
  ].sort((a, b) => b.localeCompare(a))
}
