import { pdfEsDelDocumento, type Documento } from '@/modelo'

const MAXIMO_BYTES = 100 * 1024 * 1024

export const esPdf = (archivo: { name: string; type: string }) => archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)

/** Por qué no se acepta el archivo; `null` si está bien. */
export function motivoDeRechazo(archivo: { name: string; type: string; size: number }): string | null {
  if (!esPdf(archivo)) return 'Solo se admiten archivos PDF.'
  if (archivo.size === 0) return 'El archivo está vacío.'
  return archivo.size > MAXIMO_BYTES ? 'El PDF pesa más de 100 MB: usa uno más liviano.' : null
}

/**
 * A qué documento va un PDF subido desde Seguimiento, entre los de todas las solicitudes. No reemplaza: si ya tiene PDF se
 * rechaza, para no pisar uno bueno sin querer.
 */
export function destinoDelPdf(nombre: string, documentos: readonly Documento[]): { documento: Documento } | { motivo: string } {
  const coinciden = documentos.filter((d) => d.estado !== 'anulado' && pdfEsDelDocumento(nombre, d))
  const enDigitalizacion = coinciden.filter((d) => d.estado === 'por_digitalizar' || d.estado === 'en_digitalizacion')
  if (coinciden.length === 0) return { motivo: 'Su nombre no es el código de ningún documento.' }
  if (enDigitalizacion.length === 0) return { motivo: 'Ese documento no está en Digitalización.' }
  if (enDigitalizacion.length > 1) return { motivo: 'Hay más de un documento con ese código: cárgalo dentro de su solicitud.' }
  const documento = enDigitalizacion[0]!
  return documento.pdf ? { motivo: 'Ese documento ya tiene PDF. Para cambiarlo, entra al documento.' } : { documento }
}

/** Cuenta las páginas de un PDF; `null` si no se puede saber. */
export async function contarPaginasDelPdf(archivo: File): Promise<number | null> {
  try {
    const { paginasDelPdf } = await import('@/lib/pdf')
    return await paginasDelPdf(archivo)
  } catch {
    // Si pdf.js no lo puede abrir, se intenta leyendo su estructura.
  }
  try {
    const texto = new TextDecoder('latin1').decode(await archivo.arrayBuffer())
    const paginas = texto.match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0
    return paginas > 0 ? paginas : null
  } catch {
    return null
  }
}
