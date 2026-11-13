import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { crearServiciosMock } from '@/servicios/mock'

/**
 * Las decisiones de Calidad llevan la fecha y la hora REALES (zona America/La_Paz), no el «hoy» fijo de la demo
 * (`fechaReferencia`), que solo sirve para contadores y vencimientos. Aquí se usa el reloj por defecto de los servicios.
 */

const SILVIA: Actor = { usuarioId: 'u-silvia', rol: 'auxiliar' }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** Espera una promesa de un servicio con reloj simulado (las llamadas llevan una pequeña demora). */
async function esperar<T>(promesa: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync()
  return promesa
}

function servicios() {
  const datos = structuredClone(originales)
  const documento = datos.documentos.find((d) => d.estado === 'en_calidad')!
  const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), datos, { almacenamiento: null })
  return { servicios, documento, datos }
}

const eventosDe = async (s: ReturnType<typeof servicios>['servicios'], entidad: 'documento' | 'caja' | 'solicitud', id: string) => {
  const lista = listarTodo(s.historial, { filtros: { entidad, entidadId: id } })
  await vi.runAllTimersAsync()
  return lista
}

describe('fechas reales en Calidad', () => {
  it('la fecha de referencia de la demo no es la de hoy (si lo fuera, la prueba no probaría nada)', () => {
    expect(originales.configuracion.fechaReferencia).not.toBe('2026-11-06')
  })

  it('devolver: el evento y la observación llevan la fecha y hora de La Paz', async () => {
    vi.setSystemTime(new Date('2026-11-06T12:31:20Z')) // 08:31 en La Paz
    const { servicios: s, documento } = servicios()
    const { observacion } = await esperar(s.calidad.devolver(documento.id, { motivo: 'La página 1 está cortada.', paginaNumero: null }, SILVIA))
    expect(observacion.fecha).toBe('2026-11-06T08:31:20')
    const evento = (await eventosDe(s, 'documento', documento.id)).find((e) => e.accion === 'Devolvió a Digitalización')
    expect(evento?.fecha).toBe('2026-11-06T08:31:20')
  })

  it('aprobar: el evento del documento lleva la fecha y hora de La Paz', async () => {
    vi.setSystemTime(new Date('2026-11-06T12:31:20Z'))
    const { servicios: s, documento } = servicios()
    await esperar(s.calidad.aprobar(documento.id, SILVIA))
    const evento = (await eventosDe(s, 'documento', documento.id)).find((e) => e.accion === 'Aprobó y publicó el documento')
    expect(evento?.fecha).toBe('2026-11-06T08:31:20')
  })

  it('aprobar el último documento: los eventos de la caja y de la solicitud también llevan la fecha real', async () => {
    vi.setSystemTime(new Date('2026-11-06T12:31:20Z'))
    const { servicios: s, documento, datos } = servicios()
    // Un solo documento vivo en su caja y en su solicitud: al aprobarlo se cierran las dos.
    for (const otro of datos.documentos) {
      if (otro.id !== documento.id && (otro.cajaId === documento.cajaId || otro.solicitudId === documento.solicitudId)) otro.estado = 'anulado'
    }
    datos.solicitudes.find((x) => x.id === documento.solicitudId)!.estado = 'en_digitalizacion'
    if (documento.cajaId) datos.cajas.find((c) => c.id === documento.cajaId)!.estado = 'en_calidad'
    const resultado = await esperar(s.calidad.aprobar(documento.id, SILVIA))
    expect(resultado.solicitud?.estado).toBe('completada')
    expect(resultado.caja?.estado).toBe('aprobada')
    const deSolicitud = (await eventosDe(s, 'solicitud', documento.solicitudId)).find((e) => e.accion === 'La solicitud quedó completada')
    const deCaja = (await eventosDe(s, 'caja', documento.cajaId!)).find((e) => e.accion === 'La caja quedó aprobada')
    expect(deSolicitud?.fecha).toBe('2026-11-06T08:31:20')
    expect(deCaja?.fecha).toBe('2026-11-06T08:31:20')
  })

  it('al final del día en La Paz (23:30) sigue siendo ese día, aunque en UTC ya sea el siguiente', async () => {
    vi.setSystemTime(new Date('2026-11-07T03:30:00Z')) // 23:30 del 06/11 en La Paz
    const { servicios: s, documento } = servicios()
    const { observacion } = await esperar(s.calidad.devolver(documento.id, { motivo: 'La página 1 está cortada.', paginaNumero: null }, SILVIA))
    expect(observacion.fecha).toBe('2026-11-06T23:30:00')
    const evento = (await eventosDe(s, 'documento', documento.id)).find((e) => e.accion === 'Devolvió a Digitalización')
    expect(evento?.fecha.slice(0, 10)).toBe('2026-11-06')
  })

  it('a la medianoche local pasa al día siguiente, no a la hora 24', async () => {
    vi.setSystemTime(new Date('2026-11-07T04:00:05Z')) // 00:00:05 del 07/11 en La Paz
    const { servicios: s, documento } = servicios()
    await esperar(s.calidad.aprobar(documento.id, SILVIA))
    const evento = (await eventosDe(s, 'documento', documento.id)).find((e) => e.accion === 'Aprobó y publicó el documento')
    expect(evento?.fecha).toBe('2026-11-07T00:00:05')
  })
})
