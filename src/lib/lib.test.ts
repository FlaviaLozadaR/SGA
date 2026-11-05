import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { formatearFecha, formatearFechaHora } from './fechas'
import { rutaGerencia } from './gerencias'

describe('fechas', () => {
  it('muestra día/mes/año sin correr el día', () => {
    expect(formatearFecha('2026-11-04')).toBe('04/11/2026')
    expect(formatearFecha('2026-01-01')).toBe('01/01/2026')
  })

  it('agrega la hora cuando existe', () => {
    expect(formatearFechaHora('2026-11-03T10:24:00')).toBe('03/11/2026 10:24')
    expect(formatearFechaHora('2026-11-03')).toBe('03/11/2026')
  })

  it('usa un guion cuando no hay fecha válida', () => {
    expect(formatearFecha(null)).toBe('—')
    expect(formatearFecha('')).toBe('—')
    expect(formatearFecha('ayer')).toBe('—')
  })
})

describe('gerencias', () => {
  it('arma la ruta del árbol', () => {
    expect(rutaGerencia('g-cas', datos.gerencias)).toBe('PEB / CORP / CAS')
    expect(rutaGerencia('g-peb', datos.gerencias)).toBe('PEB')
  })
})
