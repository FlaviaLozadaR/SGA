import { describe, expect, it, vi } from 'vitest'
import { ErrorOcr, type OcrService, type OpcionesOcr, type ResultadoOcr } from './contrato'
import { leerRespetandoElTipo } from './lectura-con-tipo'

const ANEXOS = 'td-anexos-procesos'
const PAGO = 'td-pago-a-proveedores-contratacion-directa'
const BOLETIN = 'td-migracion-boletin-de-medicion'

const archivo = new File(['x'], '04_pedido_limpio.png', { type: 'image/png' })

const resultado = (tipoDocumentalId: string | null, extra: Partial<ResultadoOcr> = {}): ResultadoOcr => ({
  nombreArchivo: 'a.png',
  tipoDocumentalId,
  tipoDetectado: true,
  campos: [],
  codigoBarras: null,
  paginas: [],
  duracionMs: 1,
  motor: 'Motor',
  simulado: false,
  aviso: null,
  ...extra,
})

/**
 * Un servicio que, sin tipo, «reconoce» `reconoce`, y con tipo devuelve ese tipo, como el real. Si el tipo no está en
 * `conPlantilla`, responde que no lo conoce.
 */
function servicio(reconoce: string | null, { conPlantilla = [ANEXOS, PAGO, BOLETIN], simulado = false } = {}) {
  const analizar = vi.fn(async (_a: File, opciones: OpcionesOcr = {}) => {
    if (!opciones.tipoDocumentalId) return resultado(reconoce, { simulado })
    if (!conPlantilla.includes(opciones.tipoDocumentalId)) throw new ErrorOcr('tipo_desconocido', 'No conozco ese tipo.')
    return resultado(opciones.tipoDocumentalId, { tipoDetectado: false, simulado })
  })
  return { ocr: { analizar, estado: vi.fn() } as unknown as OcrService, analizar }
}

const tiposPedidos = (analizar: ReturnType<typeof servicio>['analizar']) => analizar.mock.calls.map(([, opciones]) => opciones?.tipoDocumentalId)

describe('lectura que respeta el tipo elegido', () => {
  it('con el tipo elegido, el servicio lo lee con ese tipo aunque reconozca otro', async () => {
    const { ocr, analizar } = servicio(PAGO) // el servicio cree que el pedido es un pago
    const { resultado: leido } = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(leido?.tipoDocumentalId).toBe(ANEXOS)
    expect(tiposPedidos(analizar).at(-1)).toBe(ANEXOS)
  })

  it('si el servicio reconoce otro tipo, no lo aplica: lo devuelve como sugerencia', async () => {
    const { ocr } = servicio(PAGO)
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura.tipoSugerido).toBe(PAGO)
    expect(lectura.resultado?.tipoDocumentalId).toBe(ANEXOS)
    expect(lectura.resultado?.tipoDetectado).toBe(false)
  })

  it('un boletín reconocido para un archivo elegido como Anexos Procesos tampoco cambia el tipo', async () => {
    const { ocr } = servicio(BOLETIN)
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura).toMatchObject({ tipoSugerido: BOLETIN, resultado: { tipoDocumentalId: ANEXOS } })
  })

  it('si el servicio reconoce el mismo tipo, basta una lectura y no hay sugerencia', async () => {
    const { ocr, analizar } = servicio(ANEXOS)
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura.tipoSugerido).toBeNull()
    expect(lectura.resultado).toMatchObject({ tipoDocumentalId: ANEXOS, tipoDetectado: false })
    expect(analizar).toHaveBeenCalledTimes(1)
  })

  it('si no reconoce ningún tipo, lee con el elegido y no sugiere nada', async () => {
    const { ocr } = servicio(null)
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura).toMatchObject({ tipoSugerido: null, resultado: { tipoDocumentalId: ANEXOS } })
  })

  it('un tipo sin plantilla no se lee, pero sí avisa de lo que parece', async () => {
    const { ocr } = servicio(PAGO, { conPlantilla: [PAGO] })
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura).toEqual({ resultado: null, tipoSugerido: PAGO })
  })

  it('los demás errores se informan tal cual', async () => {
    const ocr = {
      analizar: vi.fn(async () => {
        throw new ErrorOcr('archivo_ilegible', 'Ilegible.')
      }),
      estado: vi.fn(),
    } as unknown as OcrService
    await expect(leerRespetandoElTipo(ocr, archivo, ANEXOS)).rejects.toMatchObject({ codigo: 'archivo_ilegible' })
  })

  it('con el OCR simulado no hay sugerencias: no reconoce nada de verdad', async () => {
    const { ocr } = servicio(PAGO, { simulado: true })
    const lectura = await leerRespetandoElTipo(ocr, archivo, ANEXOS)
    expect(lectura.tipoSugerido).toBeNull()
    expect(lectura.resultado?.tipoDocumentalId).toBe(ANEXOS)
  })

  it('sin tipo elegido se lee una vez y manda el tipo que reconoce el servicio', async () => {
    const { ocr, analizar } = servicio(PAGO)
    const lectura = await leerRespetandoElTipo(ocr, archivo, '')
    expect(lectura.resultado?.tipoDocumentalId).toBe(PAGO)
    expect(lectura.tipoSugerido).toBeNull()
    expect(analizar).toHaveBeenCalledTimes(1)
    expect(tiposPedidos(analizar)).toEqual([undefined])
  })

  it('pasa al servicio las listas y la señal de cancelación, y la primera lectura no lleva tipo', async () => {
    const { ocr, analizar } = servicio(PAGO)
    const control = new AbortController()
    const listas = { proveedores: ['A'] }
    await leerRespetandoElTipo(ocr, archivo, ANEXOS, { listas, signal: control.signal, incluirImagenes: true })
    expect(tiposPedidos(analizar)).toEqual([undefined, ANEXOS])
    for (const [, opciones] of analizar.mock.calls) expect(opciones).toMatchObject({ listas, signal: control.signal, incluirImagenes: true })
  })
})
