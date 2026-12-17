import { describe, expect, it } from 'vitest'
import { fechaEnPalabras, mesDe, semanasDelMes } from './calendario'

describe('semanasDelMes', () => {
  it('siempre son seis semanas de siete días, con lunes primero', () => {
    const semanas = semanasDelMes(2026, 10) // noviembre de 2026
    expect(semanas).toHaveLength(6)
    for (const semana of semanas) expect(semana).toHaveLength(7)
    // El 1 de noviembre de 2026 es domingo: la primera semana empieza el lunes 26 de octubre.
    expect(semanas[0]![0]).toEqual({ iso: '2026-10-26', delMes: false })
    expect(semanas[0]![6]).toEqual({ iso: '2026-11-01', delMes: true })
  })

  it('marca como del mes solo los días del mes pedido, y estos son todos', () => {
    const dias = semanasDelMes(2026, 1).flat() // febrero de 2026: 28 días
    expect(dias.filter((d) => d.delMes)).toHaveLength(28)
    expect(dias.filter((d) => d.delMes)[0]!.iso).toBe('2026-02-01')
  })

  it('un mes que empieza en lunes no repite días del mes anterior arriba', () => {
    const semanas = semanasDelMes(2026, 5) // el 1 de junio de 2026 es lunes
    expect(semanas[0]![0]).toEqual({ iso: '2026-06-01', delMes: true })
  })

  it('respeta los años bisiestos y el cambio de año', () => {
    expect(semanasDelMes(2028, 1).flat().filter((d) => d.delMes)).toHaveLength(29)
    expect(semanasDelMes(2026, 11).flat().at(-1)!.iso.startsWith('2027-')).toBe(true)
  })
})

describe('textos del calendario', () => {
  it('mesDe da el año y el mes de 0 a 11', () => {
    expect(mesDe('2026-11-10')).toEqual({ anio: 2026, mes: 10 })
  })

  it('la fecha en palabras no lleva cero a la izquierda', () => {
    expect(fechaEnPalabras('2026-11-05')).toBe('5 de noviembre de 2026')
  })
})
