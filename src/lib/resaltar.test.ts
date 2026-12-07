import { describe, expect, it } from 'vitest'
import { coincideAlgo, trozosCoincidentes } from './resaltar'

const marcados = (texto: string, palabras: string[]) => trozosCoincidentes(texto, palabras).filter((t) => t.coincide).map((t) => t.texto)

describe('resaltar lo buscado', () => {
  it('marca cada aparición sin importar tildes ni mayúsculas, conservando el texto original', () => {
    const texto = 'Información archivada de 2025 · INFORMACION'
    expect(marcados(texto, ['informacion', '2025'])).toEqual(['Información', '2025', 'INFORMACION'])
    expect(trozosCoincidentes(texto, ['2025']).map((t) => t.texto).join('')).toBe(texto)
  })

  it('sin palabras o sin coincidencias no marca nada', () => {
    expect(marcados('Contrato 2025', [])).toEqual([])
    expect(coincideAlgo('Contrato 2025', ['acta'])).toBe(false)
  })
})
