import { describe, expect, it } from 'vitest'
import { adjuntosDe, contarFamilias, ordenarPorFamilia, rotuloDeLaPestana, textoDeCuenta } from './familiaDeDocumentos'

const doc = (id: string, codigoBarras: string, documentoPadreId: string | null = null) => ({ id, codigoBarras, documentoPadreId })

const documentos = [
  doc('d-3', '014230217'),
  doc('d-2', '014230216', 'd-1'),
  doc('d-1', '014230211'),
  doc('d-4', '014230218', 'd-3'),
  doc('d-5', '014230219', 'd-1'),
]

describe('los documentos de una solicitud, por familias', () => {
  it('cada adjunto va justo debajo de su documento principal', () => {
    expect(ordenarPorFamilia(documentos).map((d) => d.id)).toEqual(['d-1', 'd-2', 'd-5', 'd-3', 'd-4'])
  })

  it('un adjunto sin su principal en la lista va al final', () => {
    expect(ordenarPorFamilia([doc('d-9', '014230999', 'd-0'), doc('d-1', '014230211')]).map((d) => d.id)).toEqual(['d-1', 'd-9'])
  })

  it('no pierde ni repite ningún documento', () => {
    const orden = ordenarPorFamilia(documentos)
    expect(orden).toHaveLength(documentos.length)
    expect(new Set(orden.map((d) => d.id)).size).toBe(documentos.length)
  })

  it('cuenta principales y adjuntos por separado', () => {
    expect(contarFamilias(documentos)).toEqual({ principales: 2, adjuntos: 3 })
    expect(adjuntosDe('d-1', documentos)).toBe(2)
    expect(adjuntosDe('d-3', documentos)).toBe(1)
    expect(adjuntosDe('d-2', documentos)).toBe(0)
  })

  it('el texto dice «2 documentos y 1 adjunto» y el rótulo de la pestaña lo resume', () => {
    expect(textoDeCuenta({ principales: 2, adjuntos: 1 })).toBe('2 documentos y 1 adjunto')
    expect(textoDeCuenta({ principales: 1, adjuntos: 3 })).toBe('1 documento y 3 adjuntos')
    expect(textoDeCuenta({ principales: 4, adjuntos: 0 })).toBe('4 documentos')
    expect(rotuloDeLaPestana({ principales: 2, adjuntos: 1 })).toBe('Documentos (2 + 1 adjunto)')
    expect(rotuloDeLaPestana({ principales: 2, adjuntos: 0 })).toBe('Documentos (2)')
  })
})
