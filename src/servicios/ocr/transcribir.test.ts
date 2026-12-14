import { describe, expect, it, vi } from 'vitest'
import type { ResultadoOcr } from './contrato'
import { transcribirPdf } from './transcribir'

const archivo = new File(['x'], 'DOC-ITE-0506.pdf', { type: 'application/pdf' })
const PROPIO = 'Factura de Inspecciones Técnicas Sucre'
const lectura = (paginas: string[], simulado = false) => ({ simulado, paginas: paginas.map((texto, i) => ({ numero: i + 1, texto })) }) as unknown as ResultadoOcr
const ocrQueLee = (resultado: ResultadoOcr) => ({ analizar: vi.fn(() => Promise.resolve(resultado)) })

describe('transcribirPdf', () => {
  it('si el PDF trae su texto, no usa el OCR', async () => {
    const ocr = ocrQueLee(lectura(['otro']))
    expect(await transcribirPdf(archivo, async () => [PROPIO], ocr)).toEqual({ paginas: [PROPIO], origen: 'pdf' })
    expect(ocr.analizar).not.toHaveBeenCalled()
  })

  it('un escaneo lo lee el OCR', async () => {
    expect(await transcribirPdf(archivo, async () => [''], ocrQueLee(lectura(['Boletín de medición'])))).toEqual({ paginas: ['Boletín de medición'], origen: 'ocr' })
  })

  it('nunca guarda el texto del OCR simulado', async () => {
    expect(await transcribirPdf(archivo, async () => [''], ocrQueLee(lectura(['Texto no disponible'], true)))).toBeNull()
    expect(await transcribirPdf(archivo, async () => [PROPIO, ''], ocrQueLee(lectura(['inventado'], true)))).toEqual({ paginas: [PROPIO, ''], origen: 'pdf' })
  })

  it('si no se lee nada, no hay transcripción', async () => {
    expect(await transcribirPdf(archivo, async () => [''], ocrQueLee(lectura(['  '])))).toBeNull()
  })
})
