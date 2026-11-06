import { afterEach, describe, expect, it, vi } from 'vitest'
import { datos } from '@/datos'
import { ahoraLocalISO } from '@/lib/fechas'
import { listarTodo } from '@/servicios'
import { OcrSimulado } from '../ocr/ocr-simulado'
import { crearServiciosMock } from './index'

afterEach(() => vi.useRealTimers())

describe('ahoraLocalISO', () => {
  it('da la fecha y la hora de La Paz (UTC-4), no las del «hoy» fijo de la demo', () => {
    expect(ahoraLocalISO(new Date('2026-11-06T12:31:20Z'))).toBe('2026-11-06T08:31:20')
  })

  it('al cruzar la medianoche UTC sigue el día de La Paz', () => {
    expect(ahoraLocalISO(new Date('2026-11-06T02:30:00Z'))).toBe('2026-11-05T22:30:00')
  })

  it('a la medianoche local no sale la hora 24', () => {
    expect(ahoraLocalISO(new Date('2026-11-06T04:00:05Z'))).toBe('2026-11-06T00:00:05')
  })
})

describe('fecha de los eventos de auditoría', () => {
  it('los eventos nuevos llevan la fecha y la hora reales, aunque el «hoy» de la demo sea otro', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-06T12:31:20Z'))
    expect(datos.configuracion.fechaReferencia).toBe('2026-11-05')

    const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), structuredClone(datos), { almacenamiento: null })
    const imprimir = servicios.cajas.imprimirEtiqueta('cx-401', { usuarioId: 'u-daniela', rol: 'produccion' })
    await vi.runAllTimersAsync()
    await imprimir

    const lista = listarTodo(servicios.historial, { filtros: { entidad: 'caja', entidadId: 'cx-401' } })
    await vi.runAllTimersAsync()
    const evento = (await lista).find((e) => e.accion === 'Imprimió etiqueta')
    expect(evento?.fecha).toBe('2026-11-06T08:31:20')
  })
})
