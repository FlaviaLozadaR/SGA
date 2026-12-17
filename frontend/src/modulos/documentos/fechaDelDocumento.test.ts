import { describe, expect, it } from 'vitest'
import type { ResultadoOcr } from '@/servicios'
import { fechaDelDocumentoDeOcr } from './sugerencias'

const conTexto = (...paginas: string[]): Pick<ResultadoOcr, 'paginas'> => ({
  paginas: paginas.map((texto, i) => ({ numero: i + 1, ancho: 0, alto: 0, anguloEnderezado: 0, ruidoEliminado: false, texto, duracionMs: 0, imagen: null })),
})

// Textos tal como los leyó el OCR de los documentos de ejemplo (servicio-ocr/ejemplos).
const PEDIDO = ['ARCHIVO DE EJEMPLO S.A.', 'Pedido de compra', 'Pedido N° 4506389657', 'Datos del pedido', 'Fecha de emisión: 06/06/2026', 'GES: GES-2026-601'].join('\n')
const FACTURA = ['Factura', 'Factura N° 70022', 'Emisor', 'Código de proveedor: 100587', 'Fecha de emisión: 17/02/2026', 'Número de pedido: 4502449005'].join('\n')
const CONTRATO = ['Contrato de servicios', 'Contrato marco CM-2024-030', 'Vigencia desde: 19/03/2026 Vigencia hasta: 19/03/2027'].join('\n')
const BOLETIN = ['Boletín de medición', 'Periodo y medición', 'Fecha de inicio: 22/05/2026 Fecha final: 28/05/2026'].join('\n')

describe('fecha del documento leída del texto', () => {
  it('la fecha de emisión de un pedido o de una factura', () => {
    expect(fechaDelDocumentoDeOcr(conTexto(PEDIDO))).toBe('2026-06-06')
    expect(fechaDelDocumentoDeOcr(conTexto(FACTURA))).toBe('2026-02-17')
  })

  it('las fechas de vigencia, de inicio o de final no son la fecha del documento', () => {
    expect(fechaDelDocumentoDeOcr(conTexto(CONTRATO))).toBeNull()
    expect(fechaDelDocumentoDeOcr(conTexto(BOLETIN))).toBeNull()
  })

  it('«Fecha:» a secas y otros rótulos de fecha del documento valen', () => {
    expect(fechaDelDocumentoDeOcr(conTexto('Fecha: 5/3/2026'))).toBe('2026-03-05')
    expect(fechaDelDocumentoDeOcr(conTexto('Fecha de suscripción 12.11.2025'))).toBe('2025-11-12')
    expect(fechaDelDocumentoDeOcr(conTexto('Fecha del documento: 01-02-2024'))).toBe('2024-02-01')
  })

  it('con la fecha de emisión y las de vigencia juntas, gana la de emisión', () => {
    expect(fechaDelDocumentoDeOcr(conTexto(`${BOLETIN}\nFecha de emisión: 30/05/2026`))).toBe('2026-05-30')
  })

  it('busca en todas las páginas, y toma la primera que encuentra', () => {
    expect(fechaDelDocumentoDeOcr(conTexto('Sin fecha aquí', 'Fecha: 02/01/2025', 'Fecha: 03/01/2025'))).toBe('2025-01-02')
  })

  it('no inventa: una fecha imposible o sin texto no se propone', () => {
    expect(fechaDelDocumentoDeOcr(conTexto('Fecha de emisión: 31/02/2026'))).toBeNull()
    expect(fechaDelDocumentoDeOcr(conTexto('Texto no disponible: estos datos son de ejemplo y no se leyeron del documento.'))).toBeNull()
    expect(fechaDelDocumentoDeOcr(conTexto(''))).toBeNull()
    expect(fechaDelDocumentoDeOcr({ paginas: [] })).toBeNull()
  })
})
