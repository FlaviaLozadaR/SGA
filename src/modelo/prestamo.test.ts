import { describe, expect, it } from 'vitest'
import { documentosEntregadosA, type Prestamo } from './prestamo'

const pedido = (estado: Prestamo['estado'], solicitanteId = 'u-1') =>
  ({ estado, solicitanteId, items: [{ documentoId: 'd-1', estado: 'listo', motivo: null }] }) as unknown as Prestamo

describe('documentosEntregadosA', () => {
  it('solo mientras está entregado, y solo para quien lo pidió', () => {
    expect([...documentosEntregadosA('u-1', [pedido('entregado')])]).toEqual(['d-1'])
    for (const estado of ['por_atender', 'preparando', 'devuelto', 'cancelado'] as const) expect(documentosEntregadosA('u-1', [pedido(estado)]).size, estado).toBe(0)
    expect(documentosEntregadosA('u-2', [pedido('entregado')]).size).toBe(0)
  })
})
