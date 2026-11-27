import { describe, expect, it } from 'vitest'
import { crearPdfDeEtiquetas } from './pdf-de-etiquetas'

const leer = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const ETIQUETA = { cabecera: 'Suministros (PEB)', codigo: '014230101', lineas: ['Caja 013000642 · Cocido 03', 'Boletín de Medición – pedido 4500'] }

describe('PDF de etiquetas', () => {
  it('trae una página por etiqueta, del tamaño del papel', () => {
    const pdf = leer(crearPdfDeEtiquetas([ETIQUETA, { ...ETIQUETA, codigo: '014230102' }], 70, 35))
    expect(pdf.startsWith('%PDF-1.4')).toBe(true)
    expect(pdf).toContain('/Count 2')
    expect(pdf).toContain('/MediaBox [0 0 198.425 99.213]')
    expect(pdf).toContain('(014230102)')
    expect(pdf).toContain(' re f')
  })

  it('escribe bien tildes y paréntesis', () => {
    const pdf = leer(crearPdfDeEtiquetas([ETIQUETA], 100, 50))
    expect(pdf).toContain('SUMINISTROS \\(PEB\\)')
    expect(pdf).toContain('Bolet\\355n de Medici\\363n \\226 pedido')
  })

  it('la tabla de referencias apunta a cada objeto', () => {
    const pdf = leer(crearPdfDeEtiquetas([ETIQUETA], 60, 34))
    const posiciones = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]))
    posiciones.forEach((posicion, i) => expect(pdf.slice(posicion, posicion + 8)).toContain(`${i + 1} 0 obj`))
  })

  it('sin etiquetas no hay PDF', () => {
    expect(() => crearPdfDeEtiquetas([], 70, 35)).toThrow()
  })
})
