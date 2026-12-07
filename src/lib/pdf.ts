import type { PDFDocumentProxy } from 'pdfjs-dist'
import urlTrabajador from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

/** pdf.js pesa bastante: se carga solo cuando hay un PDF que mostrar. */
let modulo: Promise<typeof import('pdfjs-dist')> | null = null

function cargarPdfJs() {
  modulo ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = urlTrabajador
    return pdfjs
  })
  return modulo
}

export interface PdfAbierto {
  documento: PDFDocumentProxy
  /** Libera la memoria del PDF. Hay que llamarlo al dejar de mostrarlo. */
  cerrar: () => Promise<void>
}

export async function abrirPdf(archivo: File): Promise<PdfAbierto> {
  const pdfjs = await cargarPdfJs()
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) })
  const documento = await tarea.promise
  return { documento, cerrar: () => tarea.destroy() }
}

/** Cuántas páginas tiene el PDF, leyéndolo con pdf.js (sirve también con los comprimidos). */
export async function paginasDelPdf(archivo: File): Promise<number> {
  const { documento, cerrar } = await abrirPdf(archivo)
  try {
    return documento.numPages
  } finally {
    await cerrar()
  }
}

export type TipoDeArchivo = 'pdf' | 'imagen' | 'otro'

/** Lo que el navegador sabe mostrar: PDF con pdf.js e imágenes PNG o JPG. El resto (TIFF) necesita una vista previa. */
export function tipoDeArchivo(archivo: Pick<File, 'type' | 'name'>): TipoDeArchivo {
  if (archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)) return 'pdf'
  if (archivo.type === 'image/png' || archivo.type === 'image/jpeg' || /\.(png|jpe?g)$/i.test(archivo.name)) return 'imagen'
  return 'otro'
}
