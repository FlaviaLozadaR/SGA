import { describe, expect, it } from 'vitest'
import { documentosEntregadosA, plazoDelPrestamo, type Prestamo, recorridoDelPedido, sumarDiasHabiles } from './prestamo'

const pedido = (estado: Prestamo['estado'], solicitanteId = 'u-1') =>
  ({ estado, solicitanteId, items: [{ documentoId: 'd-1', estado: 'listo', motivo: null }] }) as unknown as Prestamo

describe('documentosEntregadosA', () => {
  it('solo mientras está entregado, y solo para quien lo pidió', () => {
    expect([...documentosEntregadosA('u-1', [pedido('entregado')])]).toEqual(['d-1'])
    for (const estado of ['por_atender', 'preparando', 'devuelto', 'cancelado'] as const) expect(documentosEntregadosA('u-1', [pedido(estado)]).size, estado).toBe(0)
    expect(documentosEntregadosA('u-2', [pedido('entregado')]).size).toBe(0)
  })
})

describe('recorridoDelPedido', () => {
  const e = (id: string, accion: string, detalle?: string) => ({ id, fecha: id, accion, detalle })
  const pasos = [e('1', 'Pidió prestado'), e('2', 'Asignó el préstamo', 'A Hever.'), e('3', 'Dejó el préstamo sin asignar'), e('4', 'Asignó el préstamo', 'A Mariela.')]

  it('antes de preparar muestra solo la última asignación', () => {
    expect(recorridoDelPedido(pasos, 'Mariela').map((x) => x.id)).toEqual(['1', '4'])
    expect(recorridoDelPedido(pasos.slice(0, 3), null).map((x) => x.id)).toEqual(['1'])
  })

  it('ya preparando queda un solo paso, con quien lo tiene ahora', () => {
    const vista = recorridoDelPedido([...pasos, e('5', 'Empezó a preparar el préstamo', 'Atiende Mariela.'), e('6', 'Asignó el préstamo', 'A Hever.')], 'Hever')
    expect(vista.map((x) => x.id)).toEqual(['1', '5'])
    expect(vista[1]?.detalle).toBe('Atiende Hever.')
  })
})

describe('plazos del préstamo', () => {
  it('los días hábiles saltan sábado y domingo', () => {
    // 21/12/2026 es lunes.
    expect(sumarDiasHabiles('2026-12-21', 5)).toBe('2026-12-28')
    expect(sumarDiasHabiles('2026-12-21', 10)).toBe('2027-01-04')
    expect(sumarDiasHabiles('2026-12-25', 1)).toBe('2026-12-28')
  })
  it('un pedido entregado tiene días que quedan, vence hoy o va con retraso', () => {
    const entregado = (fechaLimite: string | null) => ({ estado: 'entregado' as const, fechaLimite })
    expect(plazoDelPrestamo(entregado('2026-12-24'), '2026-12-21')).toEqual({ tipo: 'vigente', dias: 3, fechaLimite: '2026-12-24' })
    expect(plazoDelPrestamo(entregado('2026-12-21'), '2026-12-21')).toEqual({ tipo: 'vigente', dias: 0, fechaLimite: '2026-12-21' })
    expect(plazoDelPrestamo(entregado('2026-12-06'), '2026-12-21')).toEqual({ tipo: 'vencido', dias: 15, fechaLimite: '2026-12-06' })
  })
  it('sin fecha límite, o sin estar entregado, no hay plazo', () => {
    expect(plazoDelPrestamo({ estado: 'entregado', fechaLimite: null }, '2026-12-21')).toEqual({ tipo: 'sin_plazo' })
    expect(plazoDelPrestamo({ estado: 'devuelto', fechaLimite: '2026-12-01' }, '2026-12-21')).toEqual({ tipo: 'sin_plazo' })
    expect(plazoDelPrestamo({ estado: 'preparando' }, '2026-12-21')).toEqual({ tipo: 'sin_plazo' })
  })
})
