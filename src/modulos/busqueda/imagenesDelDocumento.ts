import { imagenAJpeg, crearPdfDeJpegs } from '@/lib/pdf-de-imagenes'
import { paginasActivas, paginaTieneImagen, type Documento, type Pagina } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'

/** La imagen de una página, tal como quedó en Digitalización: la limpia o, si se corrigió a mano, la corregida. */
export interface ImagenDePagina {
  numero: number
  url: string
}

/**
 * Las páginas de un documento que tienen imagen escaneada, en orden. Las eliminadas no cuentan. Los documentos de
 * ejemplo, sin escaneo, no traen ninguna.
 */
export function imagenesDeLasPaginas(
  paginas: readonly Pagina[],
  urlImagen: (indice: number, hash: string | null) => string,
): ImagenDePagina[] {
  return paginasActivas(paginas)
    .filter(paginaTieneImagen)
    .sort((a, b) => a.numero - b.numero)
    .map((pagina) => ({ numero: pagina.numero, url: urlImagen(pagina.indice ?? pagina.numero, pagina.hashCorregida ?? pagina.hashLimpia ?? null) }))
}

/** Las mismas imágenes que guardó Digitalización, pedidas al servicio de limpieza. */
export async function imagenesDelDocumento(documento: Pick<Documento, 'id'>): Promise<ImagenDePagina[]> {
  const paginas = await listarTodo(servicios.paginas, { filtros: { documentoId: documento.id } })
  return imagenesDeLasPaginas(paginas, (indice, hash) => servicios.limpieza.urlImagen(documento.id, indice, 'actual', hash))
}

/** Baja las páginas y las junta en un PDF. Falla con un mensaje claro si el servicio de limpieza no responde. */
export async function crearPdfDePaginas(imagenes: readonly ImagenDePagina[]): Promise<Uint8Array> {
  const paginas = []
  for (const imagen of imagenes) {
    let respuesta: Response
    try {
      respuesta = await fetch(imagen.url)
    } catch {
      throw new Error('No se pudieron bajar las imágenes: el servicio de limpieza no está activo. Inícialo con «npm run dev:todo».')
    }
    if (!respuesta.ok) throw new Error(`No se pudo bajar la página ${imagen.numero}.`)
    paginas.push(await imagenAJpeg(await respuesta.blob()))
  }
  return crearPdfDeJpegs(paginas)
}

/** Baja las páginas, las junta en un PDF y lo descarga. */
export async function descargarPaginasEnPdf(imagenes: readonly ImagenDePagina[], nombreDeArchivo: string): Promise<void> {
  const pdf = await crearPdfDePaginas(imagenes)
  const url = URL.createObjectURL(new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' }))
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreDeArchivo
  document.body.appendChild(enlace)
  enlace.click()
  document.body.removeChild(enlace)
  URL.revokeObjectURL(url)
}
