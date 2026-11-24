import { afterEach, describe, expect, it, vi } from 'vitest'
import { datos } from '@/datos'
import type { Caja, Documento, ProcesoArchivo, TablaRetencion } from '@/modelo'
import { diferenciaDias, fechaLocalHoy, formatearEntradaFecha, formatearFecha, formatearFechaHora, inicioSemana, interpretarFecha, sumarDias, sumarMeses } from './fechas'
import { rutaGerencia } from './gerencias'
import { calcularPasosDeProceso } from './retencion'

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

describe('fechaLocalHoy — zona America/La_Paz', () => {
  afterEach(() => vi.useRealTimers())

  it('devuelve la fecha local de La Paz, no la UTC, a las 22:30 h', () => {
    // 22:30 La Paz (UTC-4) → 02:30 UTC del día siguiente
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-06T02:30:00Z'))
    expect(fechaLocalHoy()).toBe('2026-11-05')
  })
})

describe('interpretar fechas escritas', () => {
  it('convierte día/mes/año a ISO, con o sin ceros', () => {
    expect(interpretarFecha('05/11/2026')).toBe('2026-11-05')
    expect(interpretarFecha('5/1/2026')).toBe('2026-01-05')
  })

  it('acepta ocho dígitos en formato día, mes y año', () => {
    expect(interpretarFecha('01092026')).toBe('2026-09-01')
    expect(interpretarFecha('31022026')).toBeNull()
  })

  it('inserta las barras mientras se escriben solo números', () => {
    expect(formatearEntradaFecha('')).toBe('')
    expect(formatearEntradaFecha('1')).toBe('1')
    expect(formatearEntradaFecha('12')).toBe('12/')
    expect(formatearEntradaFecha('1209')).toBe('12/09/')
    expect(formatearEntradaFecha('01092026')).toBe('01/09/2026')
    expect(formatearEntradaFecha('1/9/2026')).toBe('01/09/2026')
  })

  it('rechaza lo que no es una fecha real', () => {
    for (const texto of ['', '31/02/2026', '13/13/2026', '2026-11-05', 'ayer', '11/2026']) {
      expect(interpretarFecha(texto), texto).toBeNull()
    }
  })
})

describe('aritmética de fechas', () => {
  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('suma meses sin desbordar al mes siguiente', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(sumarMeses('2020-11-20', 72)).toBe('2026-11-20')
  })

  it('calcula la diferencia en días', () => {
    expect(diferenciaDias('2026-10-22', '2026-11-05')).toBe(14)
  })

  it('encuentra el lunes de la semana', () => {
    expect(inicioSemana('2026-11-05')).toBe('2026-11-02') // jueves
    expect(inicioSemana('2026-11-02')).toBe('2026-11-02') // lunes
    expect(inicioSemana('2026-11-08')).toBe('2026-11-02') // domingo
  })
})

describe('pasos de proceso', () => {
  const documento = (id: string, tipoDocumentalId: string, fechaFinal: string, cajaId: string) =>
    ({ id, tipoDocumentalId, fechaFinal, fechaRegistro: fechaFinal, cajaId }) as Documento
  const caja = (id: string, proceso: ProcesoArchivo) => ({ id, proceso }) as Caja
  const fila = (tipoDocumentalId: string, tiempoCE: number, unidad = 'meses'): TablaRetencion => ({
    tipoDocumentalId,
    tiempoAI: 12,
    tiempoAC: 60,
    tiempoCE,
    unidad,
  })
  const base = { hoy: '2026-11-05', ventanaDias: 90 }
  const cajas = [caja('ai', 'AI'), caja('ac', 'AC'), caja('ce', 'CE')]

  it('avisa de AI a AC y de AC a custodia dentro de la ventana', () => {
    const pasos = calcularPasosDeProceso({
      ...base,
      cajas,
      retencion: [fila('t', 12)],
      documentos: [documento('a', 't', '2025-12-01', 'ai'), documento('b', 't', '2020-12-01', 'ac')],
    })
    expect(pasos.map((p) => [p.documento.id, p.desde, p.hacia, p.fechaLimite, p.vencido])).toEqual([
      ['a', 'AI', 'AC', '2026-12-01', false],
      ['b', 'AC', 'CE', '2026-12-01', false],
    ])
  })

  it('marca como vencido lo que ya pasó la fecha, y deja fuera lo lejano', () => {
    const pasos = calcularPasosDeProceso({
      ...base,
      cajas,
      retencion: [fila('t', 12)],
      documentos: [documento('viejo', 't', '2025-01-01', 'ai'), documento('lejos', 't', '2026-06-01', 'ai')],
    })
    expect(pasos.map((p) => [p.documento.id, p.vencido])).toEqual([['viejo', true]])
  })

  it('un tiempo de 0 en custodia significa que no llega allí', () => {
    const pasos = calcularPasosDeProceso({
      ...base,
      cajas,
      retencion: [fila('t', 0)],
      documentos: [documento('a', 't', '2020-12-01', 'ac')],
    })
    expect(pasos).toEqual([])
  })

  it('ya en custodia externa no hay más pasos', () => {
    const pasos = calcularPasosDeProceso({
      ...base,
      cajas,
      retencion: [fila('t', 12)],
      documentos: [documento('a', 't', '2000-01-01', 'ce')],
    })
    expect(pasos).toEqual([])
  })

  it('respeta la unidad, y una unidad desconocida no genera avisos', () => {
    const documentos = [documento('a', 't', '2014-12-01', 'ai')]
    const conUnidad = (unidad: string) =>
      calcularPasosDeProceso({ ...base, cajas, documentos, retencion: [fila('t', 12, unidad)] })
    expect(conUnidad('años')[0]?.fechaLimite).toBe('2026-12-01')
    expect(conUnidad('siglos')).toEqual([])
  })
})

describe('gerencias', () => {
  it('arma la ruta del árbol', () => {
    expect(rutaGerencia('g-cas', datos.gerencias)).toBe('PEB / CORP / CAS')
    expect(rutaGerencia('g-peb', datos.gerencias)).toBe('PEB')
  })
})
