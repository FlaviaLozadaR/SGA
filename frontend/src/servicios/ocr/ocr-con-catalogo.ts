import type { Id, TipoDocumental } from '@/modelo'
import type { EstadoOcr, OcrService, OpcionesOcr, ResultadoOcr } from './contrato'

type TipoConPlantilla = Pick<TipoDocumental, 'id' | 'nombre' | 'plantillaOcr'>

/**
 * El servicio de OCR conoce sus plantillas por su propio id (`td-bm`, `td-pedido`…). Los tipos del catálogo del SGA
 * dicen cuál plantilla los lee (`plantillaOcr`): aquí se traduce de un id al otro, en los dos sentidos, para no
 * tocar el servicio. Un tipo sin plantilla no se lee con OCR.
 */
export class OcrConCatalogo implements OcrService {
  constructor(
    private readonly servicio: OcrService,
    private readonly tipos: readonly TipoConPlantilla[],
  ) {}

  private plantillaDe(tipoId: Id | undefined): Id | undefined {
    return this.tipos.find((t) => t.id === tipoId)?.plantillaOcr ?? undefined
  }

  private tipoDe(plantillaId: Id | null | undefined): TipoConPlantilla | undefined {
    return plantillaId ? this.tipos.find((t) => t.plantillaOcr === plantillaId) : undefined
  }

  async analizar(archivo: File, opciones: OpcionesOcr = {}): Promise<ResultadoOcr> {
    const { tipoDocumentalId, ...resto } = opciones
    // Si el tipo no tiene plantilla, se envía tal cual: el servicio responde que no lo conoce.
    const traducido = tipoDocumentalId ? (this.plantillaDe(tipoDocumentalId) ?? tipoDocumentalId) : undefined
    const resultado = await this.servicio.analizar(archivo, { ...resto, ...(traducido ? { tipoDocumentalId: traducido } : {}) })
    const tipo = this.tipoDe(resultado.tipoDocumentalId)
    // Si la persona había elegido el tipo, ese sigue siendo el tipo usado.
    return { ...resultado, tipoDocumentalId: tipoDocumentalId ?? tipo?.id ?? null }
  }

  async estado(): Promise<EstadoOcr> {
    const estado = await this.servicio.estado()
    const leidos = new Set(estado.tiposDocumentales.map((t) => t.id))
    return {
      ...estado,
      tiposDocumentales: this.tipos
        .filter((t) => t.plantillaOcr && leidos.has(t.plantillaOcr))
        .map((t) => ({ id: t.id, nombre: t.nombre })),
    }
  }
}
