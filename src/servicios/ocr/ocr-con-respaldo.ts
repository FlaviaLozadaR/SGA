import { ErrorOcr, type EstadoOcr, type OcrService, type OpcionesOcr, type ResultadoOcr } from './contrato'

export const AVISO_RESPALDO =
  'El servicio de OCR no está activo: estos campos son de ejemplo y no se leyeron del documento.'

/**
 * Usa el motor principal y, solo si no está activo, el de respaldo: la demo nunca
 * se rompe. Los demás errores, como un archivo ilegible, se informan tal cual.
 */
export class OcrConRespaldo implements OcrService {
  private readonly principal: OcrService
  private readonly respaldo: OcrService

  constructor(principal: OcrService, respaldo: OcrService) {
    this.principal = principal
    this.respaldo = respaldo
  }

  async analizar(archivo: File, opciones?: OpcionesOcr): Promise<ResultadoOcr> {
    try {
      return await this.principal.analizar(archivo, opciones)
    } catch (error) {
      if (!(error instanceof ErrorOcr) || error.codigo !== 'servicio_no_disponible') throw error
    }
    const resultado = await this.respaldo.analizar(archivo, opciones)
    return { ...resultado, aviso: AVISO_RESPALDO }
  }

  async estado(): Promise<EstadoOcr> {
    const estado = await this.principal.estado()
    if (estado.disponible) return estado
    return { ...(await this.respaldo.estado()), aviso: AVISO_RESPALDO }
  }
}
