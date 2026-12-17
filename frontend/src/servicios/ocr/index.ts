import type { TipoDocumental } from '@/modelo'
import type { OcrService } from './contrato'
import { OcrConCatalogo } from './ocr-con-catalogo'
import { OcrConRespaldo } from './ocr-con-respaldo'
import { OcrReal, URL_OCR_POR_DEFECTO } from './ocr-real'
import { OcrSimulado, type EjemploOcr } from './ocr-simulado'

interface OpcionesFabrica {
  /** `real` usa el servicio local y cae al simulado si no responde. Cualquier otro valor usa el simulado. */
  modo: string | undefined
  url?: string | undefined
  ejemplos: EjemploOcr[]
  /** Los tipos del catálogo: dicen qué plantilla del servicio real lee cada uno (`plantillaOcr`). */
  tipos?: readonly Pick<TipoDocumental, 'id' | 'nombre' | 'plantillaOcr'>[]
}

/** Único lugar que decide qué implementación del OCR se usa. */
export function crearOcr({ modo, url, ejemplos, tipos }: OpcionesFabrica): OcrService {
  const simulado = new OcrSimulado(ejemplos)
  if (modo !== 'real') return simulado
  const real = new OcrReal({ url: url || URL_OCR_POR_DEFECTO })
  return new OcrConRespaldo(tipos ? new OcrConCatalogo(real, tipos) : real, simulado)
}
