import { describe, expect, it } from 'vitest'
import { motivoCajaDeOtraGerencia } from '@/modelo'

const cajas = [
  { numero: 'C-1', gerenciaId: 'g-a', estado: 'abierta' },
  { numero: 'C-2', gerenciaId: 'g-b', estado: 'abierta' },
  { numero: 'C-3', gerenciaId: 'g-b', estado: 'cerrada' },
]

describe('una caja no mezcla gerencias', () => {
  it('admite la caja de la misma gerencia y rechaza la de otra', () => {
    expect(motivoCajaDeOtraGerencia(cajas, ['c-1'], 'g-a')).toBeNull()
    expect(motivoCajaDeOtraGerencia(cajas, ['C-2'], 'g-a')).toMatch(/otra gerencia/)
  })

  it('un número cerrado (se recicla) o escrito a mano no se rechaza', () => {
    expect(motivoCajaDeOtraGerencia(cajas, ['C-3', 'LIBRE-9', ' '], 'g-a')).toBeNull()
  })
})
