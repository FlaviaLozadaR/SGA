/**
 * Arma un PDF con una imagen JPEG por página, sin librerías. Sirve para descargar un documento escaneado: las
 * páginas limpias que guardó Digitalización quedan en un solo archivo. Todo ocurre en el computador: ningún documento
 * sale de él.
 */

export interface PaginaJpeg {
  /** Los bytes de un JPEG. */
  jpeg: Uint8Array
  /** Tamaño de la imagen en píxeles. */
  ancho: number
  alto: number
}

/** Ancho de página, en puntos (A4 = 595). El alto sale de la proporción de la imagen. */
const ANCHO_PAGINA = 595

const texto = (valor: string) => new TextEncoder().encode(valor)

export function crearPdfDeJpegs(paginas: readonly PaginaJpeg[]): Uint8Array {
  if (paginas.length === 0) throw new Error('Un PDF necesita al menos una página.')

  const partes: Uint8Array[] = []
  const posiciones: number[] = []
  let largo = 0
  const agregar = (...datos: (string | Uint8Array)[]) => {
    for (const dato of datos) {
      const bytes = typeof dato === 'string' ? texto(dato) : dato
      partes.push(bytes)
      largo += bytes.length
    }
  }
  /** Empieza el objeto `numero` y anota dónde está, para la tabla de referencias. */
  const objeto = (numero: number, ...datos: (string | Uint8Array)[]) => {
    posiciones[numero] = largo
    agregar(`${numero} 0 obj\n`, ...datos, '\nendobj\n')
  }

  agregar('%PDF-1.4\n')
  // Objetos: 1 = catálogo, 2 = lista de páginas; luego, por cada página: la página, su contenido y su imagen.
  const idPagina = (i: number) => 3 + i * 3
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>')
  objeto(2, `<< /Type /Pages /Kids [${paginas.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] /Count ${paginas.length} >>`)

  paginas.forEach((pagina, i) => {
    const alto = Math.round((ANCHO_PAGINA * pagina.alto) / pagina.ancho)
    const contenido = `q ${ANCHO_PAGINA} 0 0 ${alto} 0 0 cm /Im0 Do Q`
    objeto(
      idPagina(i),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO_PAGINA} ${alto}] /Resources << /XObject << /Im0 ${idPagina(i) + 2} 0 R >> >> /Contents ${idPagina(i) + 1} 0 R >>`,
    )
    objeto(idPagina(i) + 1, `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`)
    objeto(
      idPagina(i) + 2,
      `<< /Type /XObject /Subtype /Image /Width ${pagina.ancho} /Height ${pagina.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pagina.jpeg.length} >>\nstream\n`,
      pagina.jpeg,
      '\nendstream',
    )
  })

  const total = 3 + paginas.length * 3
  const inicioTabla = largo
  agregar(`xref\n0 ${total}\n0000000000 65535 f \n`)
  for (let n = 1; n < total; n++) agregar(`${String(posiciones[n]).padStart(10, '0')} 00000 n \n`)
  agregar(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${inicioTabla}\n%%EOF\n`)

  const pdf = new Uint8Array(largo)
  let desde = 0
  for (const parte of partes) {
    pdf.set(parte, desde)
    desde += parte.length
  }
  return pdf
}

/** Convierte una imagen (PNG, JPG…) a JPEG en el navegador. */
export async function imagenAJpeg(imagen: Blob, calidad = 0.92): Promise<PaginaJpeg> {
  const mapa = await createImageBitmap(imagen)
  try {
    const lienzo = document.createElement('canvas')
    lienzo.width = mapa.width
    lienzo.height = mapa.height
    const contexto = lienzo.getContext('2d')
    if (!contexto) throw new Error('No se pudo preparar la imagen.')
    // El JPEG no tiene transparencia: el fondo va en blanco.
    contexto.fillStyle = '#ffffff'
    contexto.fillRect(0, 0, mapa.width, mapa.height)
    contexto.drawImage(mapa, 0, 0)
    const jpeg = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/jpeg', calidad))
    if (!jpeg) throw new Error('No se pudo convertir la imagen.')
    return { jpeg: new Uint8Array(await jpeg.arrayBuffer()), ancho: mapa.width, alto: mapa.height }
  } finally {
    mapa.close()
  }
}
