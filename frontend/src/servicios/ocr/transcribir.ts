import type { TranscripcionDelPdf } from '@/modelo'
import type { OcrService } from './contrato'

/** Menos letras que esto en una página y se toma por una foto: hay que leerla con OCR. */
const MINIMO_POR_PAGINA = 20

const conTexto = (texto: string) => texto.replace(/\s/g, '').length >= MINIMO_POR_PAGINA

/**
 * El texto de un PDF. Si el archivo ya lo trae, se usa tal cual; si es un escaneo, lo lee el OCR. `null` cuando no hay forma
 * de leerlo: lo que devuelve el OCR simulado no es del documento y nunca se guarda.
 */
export async function transcribirPdf(archivo: File, textoDelPdf: (archivo: File) => Promise<string[]>, ocr: Pick<OcrService, 'analizar'>): Promise<TranscripcionDelPdf | null> {
  const propio = await textoDelPdf(archivo)
  if (propio.length > 0 && propio.every(conTexto)) return { paginas: propio, origen: 'pdf' }
  const lectura = await ocr.analizar(archivo)
  if (lectura.simulado) return propio.some(conTexto) ? { paginas: propio, origen: 'pdf' } : null
  const paginas = lectura.paginas.map((pagina) => pagina.texto.trim())
  return paginas.some(Boolean) ? { paginas, origen: 'ocr' } : null
}
