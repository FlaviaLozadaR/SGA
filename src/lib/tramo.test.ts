import { describe, expect, it } from 'vitest'
import { tramo } from './tramo'

const lista = ['a', 'b', 'c', 'd']

describe('tramo', () => {
  it('toma del primero al último, los dos incluidos', () => {
    expect(tramo(lista, 2, 3)).toEqual(['b', 'c'])
    expect(tramo(lista, 1, 4)).toEqual(lista)
    expect(tramo(lista, 4, 4)).toEqual(['d'])
  })

  it('rechaza rangos que no existen', () => {
    for (const [desde, hasta] of [[0, 2], [3, 2], [1, 5], [Number.NaN, 2], [1.5, 2]] as const) expect(tramo(lista, desde, hasta)).toBeNull()
  })
})
