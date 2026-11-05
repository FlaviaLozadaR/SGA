import type { OcrService } from './contrato'
import { OcrConRespaldo } from './ocr-con-respaldo'
import { OcrReal, URL_OCR_POR_DEFECTO } from './ocr-real'
import { OcrSimulado, type EjemploOcr } from './ocr-simulado'

interface OpcionesFabrica {
  /** `real` usa el servicio local y cae al simulado si no responde. Cualquier otro valor usa el simulado. */
  modo: string | undefined
  url?: string | undefined
  ejemplos: EjemploOcr[]
}

/** Único lugar que decide qué implementación del OCR se usa. */
export function crearOcr({ modo, url, ejemplos }: OpcionesFabrica): OcrService {
  const simulado = new OcrSimulado(ejemplos)
  if (modo !== 'real') return simulado
  return new OcrConRespaldo(new OcrReal({ url: url || URL_OCR_POR_DEFECTO }), simulado)
}
