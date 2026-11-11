import { describe, expect, it, vi } from 'vitest'
import { datos } from '@/datos'
import type { EstadoOcr, OcrService, ResultadoOcr } from './contrato'
import { crearOcr } from './index'
import { OcrConCatalogo } from './ocr-con-catalogo'
import { OcrConRespaldo } from './ocr-con-respaldo'

const resultado = (tipoDocumentalId: string | null): ResultadoOcr => ({
  nombreArchivo: 'a.pdf',
  tipoDocumentalId,
  tipoDetectado: false,
  campos: [],
  codigoBarras: null,
  paginas: [],
  duracionMs: 1,
  motor: 'Motor',
  simulado: false,
  aviso: null,
})

const archivo = () => new File(['x'], 'a.pdf', { type: 'application/pdf' })
const MIGRACION_BM = 'td-migracion-boletin-de-medicion'

function servicioFalso(plantillasDelServicio: string[] = ['td-bm', 'td-pedido', 'td-contrato', 'td-factura']) {
  const analizar = vi.fn<OcrService['analizar']>(async (_archivo, opciones) => resultado(opciones?.tipoDocumentalId ?? 'td-bm'))
  const estado = vi.fn(async (): Promise<EstadoOcr> => ({
    modo: 'real',
    disponible: true,
    motor: 'Motor',
    tiposDocumentales: plantillasDelServicio.map((id) => ({ id, nombre: id })),
    aviso: null,
  }))
  return { servicio: { analizar, estado } as OcrService, analizar, estado }
}

describe('OCR con el catálogo del SGA', () => {
  it('al servicio le pide la plantilla del tipo, no el id del catálogo', async () => {
    const { servicio, analizar } = servicioFalso()
    await new OcrConCatalogo(servicio, datos.tiposDocumentales).analizar(archivo(), { tipoDocumentalId: MIGRACION_BM })
    expect(analizar.mock.calls[0]![1]).toMatchObject({ tipoDocumentalId: 'td-bm' })
  })

  it('el resultado vuelve con el tipo del catálogo', async () => {
    const { servicio } = servicioFalso()
    const ocr = new OcrConCatalogo(servicio, datos.tiposDocumentales)
    expect((await ocr.analizar(archivo(), { tipoDocumentalId: MIGRACION_BM })).tipoDocumentalId).toBe(MIGRACION_BM)
    expect((await ocr.analizar(archivo(), { tipoDocumentalId: 'td-contrato-sap' })).tipoDocumentalId).toBe('td-contrato-sap')
    expect((await ocr.analizar(archivo(), { tipoDocumentalId: 'td-anexos-procesos' })).tipoDocumentalId).toBe('td-anexos-procesos')
    expect((await ocr.analizar(archivo(), { tipoDocumentalId: 'td-pago-a-proveedores-contratacion-directa' })).tipoDocumentalId).toBe('td-pago-a-proveedores-contratacion-directa')
  })

  it('si el servicio reconoce el tipo, lo traduce al del catálogo', async () => {
    const { servicio } = servicioFalso()
    const ocr = new OcrConCatalogo(servicio, datos.tiposDocumentales)
    const detectado = await ocr.analizar(archivo()) // sin tipo: el servicio responde td-bm
    expect(detectado.tipoDocumentalId).toBe(MIGRACION_BM)
  })

  it('un tipo sin plantilla se envía tal cual: el servicio responde que no lo conoce', async () => {
    const { servicio, analizar } = servicioFalso()
    await new OcrConCatalogo(servicio, datos.tiposDocumentales).analizar(archivo(), { tipoDocumentalId: 'td-cartas' })
    expect(analizar.mock.calls[0]![1]).toMatchObject({ tipoDocumentalId: 'td-cartas' })
  })

  it('el estado lista solo los tipos del catálogo que el servicio sabe leer', async () => {
    const { servicio } = servicioFalso(['td-bm', 'td-contrato'])
    const estado = await new OcrConCatalogo(servicio, datos.tiposDocumentales).estado()
    expect(estado.tiposDocumentales).toEqual([
      { id: 'td-contrato-sap', nombre: 'Contrato SAP' },
      { id: MIGRACION_BM, nombre: 'Migración Boletín de Medición' },
    ])
  })

  it('sin servicio activo, la lista queda vacía', async () => {
    const { servicio } = servicioFalso([])
    expect((await new OcrConCatalogo(servicio, datos.tiposDocumentales).estado()).tiposDocumentales).toEqual([])
  })

  it('el resto de las opciones pasan sin cambios', async () => {
    const { servicio, analizar } = servicioFalso()
    const listas = { proveedores: ['A'] }
    await new OcrConCatalogo(servicio, datos.tiposDocumentales).analizar(archivo(), { tipoDocumentalId: MIGRACION_BM, incluirImagenes: true, listas })
    expect(analizar.mock.calls[0]![1]).toMatchObject({ incluirImagenes: true, listas })
  })

  it('en modo real, la fábrica arma el servicio con la traducción', () => {
    expect(crearOcr({ modo: 'real', ejemplos: datos.ejemplosOcr, tipos: datos.tiposDocumentales })).toBeInstanceOf(OcrConRespaldo)
  })
})
