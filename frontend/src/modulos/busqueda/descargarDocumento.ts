import { toast } from 'sonner'
import { hesDelDocumento, type Documento, type TipoDocumental } from '@/modelo'
import { obtenerPdfDeEsteComputador } from '../administracion/pdfEnEsteComputador'
import { nombreArchivoDescarga, nombreArchivoPdf } from './busqueda'
import { descargarPaginasEnPdf, imagenesDelDocumento } from './imagenesDelDocumento'
import { MENSAJE_SIN_IMAGEN } from './VisorImagenesDelDocumento'

/** Un documento con escaneo se descarga en PDF, con las páginas limpias; uno de ejemplo, sin imagen, como ficha de texto. */
export async function descargarDoc(doc: Documento, tiposDocumentales: readonly TipoDocumental[]) {
  try {
    const pdf = doc.pdf ? await obtenerPdfDeEsteComputador(doc.id, doc.pdf) : null
    if (pdf) return guardarArchivo(pdf, nombreArchivoPdf(doc))
    const imagenes = await imagenesDelDocumento(doc)
    if (imagenes.length === 0) return descargarFicha(doc, tiposDocumentales)
    await toast.promise(descargarPaginasEnPdf(imagenes, nombreArchivoPdf(doc)), {
      loading: `Preparando el PDF de ${doc.codigoBarras}…`,
      success: `${doc.codigoBarras}.pdf descargado (${imagenes.length} ${imagenes.length === 1 ? 'página' : 'páginas'}).`,
      error: (error: unknown) => (error instanceof Error ? error.message : 'No se pudo descargar el documento.'),
    })
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'No se pudo descargar el documento.')
  }
}

function descargarFicha(doc: Documento, tiposDocumentales: readonly TipoDocumental[]) {
  const tipo = tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)?.nombre ?? doc.tipoDocumentalId
  const lineas = [
    `Título: ${doc.titulo}`,
    `Código de barras: ${doc.codigoBarras}`,
    `Tipo documental: ${tipo}`,
    `Fecha del documento: ${doc.fechaDocumento ?? 'No registrada'}`,
    `Número de pedido: ${doc.numeroPedido ?? '—'}`,
    `Contrato marco: ${doc.contratoMarco ?? '—'}`,
    `HES: ${hesDelDocumento(doc) ?? '—'}`,
    '',
    MENSAJE_SIN_IMAGEN,
    'En producción, aquí se descargaría el archivo PDF del documento escaneado.',
  ]
  const blob = new Blob([lineas.join('\n')], { type: 'text/plain;charset=utf-8' })
  guardarArchivo(blob, nombreArchivoDescarga(doc))
}

function guardarArchivo(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
