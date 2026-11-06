import { describe, expect, it } from 'vitest'
import { filasResumenCierre, SIN_CONTENEDOR } from './resumenCierre'

const origen = { numero: '013000515' }
const destino = { numero: '023000541' }

const documentos = [
  { id: 'd-1', codigoBarras: '014230104', titulo: 'Boletín BM-2310', contenedor: 'Sobre 01' },
  { id: 'd-2', codigoBarras: '014230105', titulo: 'Contrato de servicios', contenedor: 'Carpeta 01' },
  { id: 'd-3', codigoBarras: '014230106', titulo: 'Informe', contenedor: null },
]

describe('filasResumenCierre', () => {
  it('una fila por documento, con su código, título y caja y contenedor de origen y destino', () => {
    const filas = filasResumenCierre(documentos, new Map(), origen, destino)
    expect(filas).toHaveLength(3)
    expect(filas[0]).toEqual({
      documentoId: 'd-1',
      codigoBarras: '014230104',
      titulo: 'Boletín BM-2310',
      de: { caja: '013000515', contenedor: 'Sobre 01' },
      a: { caja: '023000541', contenedor: 'Sobre 01' },
      cambiaContenedor: false,
    })
  })

  it('sin movimientos elegidos, cada documento conserva su contenedor y ninguno se resalta', () => {
    const filas = filasResumenCierre(documentos, new Map(), origen, destino)
    expect(filas.map((f) => f.cambiaContenedor)).toEqual([false, false, false])
    expect(filas[2]?.de.contenedor).toBe(SIN_CONTENEDOR)
    expect(filas[2]?.a.contenedor).toBe(SIN_CONTENEDOR)
  })

  it('resalta solo los documentos cuyo contenedor de destino es otro', () => {
    const filas = filasResumenCierre(documentos, new Map([['d-1', 'Anillado 02'], ['d-2', 'Carpeta 01']]), origen, destino)
    expect(filas.map((f) => f.cambiaContenedor)).toEqual([true, false, false])
    expect(filas[0]?.a.contenedor).toBe('Anillado 02')
    expect(filas[0]?.de.contenedor).toBe('Sobre 01')
  })

  it('escribir lo mismo con otras mayúsculas, tildes o espacios no cuenta como cambio', () => {
    const filas = filasResumenCierre(documentos, new Map([['d-2', '  carpeta 01 ']]), origen, destino)
    expect(filas[1]?.cambiaContenedor).toBe(false)
    expect(filas[1]?.a.contenedor).toBe('carpeta 01')
  })

  it('un documento sin contenedor al que se le asigna uno, o al revés, es un cambio', () => {
    const filas = filasResumenCierre(documentos, new Map([['d-3', 'Sobre 09'], ['d-1', '']]), origen, destino)
    expect(filas[2]?.cambiaContenedor).toBe(true)
    expect(filas[2]?.de.contenedor).toBe(SIN_CONTENEDOR)
    expect(filas[0]?.cambiaContenedor).toBe(true)
    expect(filas[0]?.a.contenedor).toBe(SIN_CONTENEDOR)
  })

  it('sin documentos, no hay filas', () => {
    expect(filasResumenCierre([], new Map(), origen, destino)).toEqual([])
  })
})
