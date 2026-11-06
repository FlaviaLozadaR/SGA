import { afterEach, describe, expect, it, vi } from 'vitest'
import { datos } from '@/datos'
import { fechaLocalHoy, formatearFecha, sumarDias } from '@/lib/fechas'
import { crearEsquemaSolicitud } from './esquema'

afterEach(() => vi.useRealTimers())

/** Valores válidos de una solicitud, salvo la fecha, que es lo que se prueba. */
const conFecha = (fechaRecepcion: string) => ({
  fechaRecepcion,
  gerenciaId: 'g-prod',
  solicitante: 'Beatriz Paniagua',
  tipoDocumentalIds: ['td-bm'],
  cantidadDocumentos: '10',
  formato: 'fisico' as const,
  nivelSeguridad: 'corporativa' as const,
  ubicacionTemporal: 'Vagón 3',
  observaciones: '',
})

describe('fecha de recepción por defecto de una solicitud nueva', () => {
  it('la fecha de hoy de verdad (La Paz) es válida, aunque el «hoy» fijo de la demo sea anterior', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-06T12:31:00Z')) // 08:31 en La Paz
    expect(datos.configuracion.fechaReferencia).toBe('2026-11-05')

    const hoy = fechaLocalHoy()
    expect(hoy).toBe('2026-11-06')
    const esquema = crearEsquemaSolicitud({ hoy, exigeUbicacion: true })
    expect(esquema.safeParse(conFecha(formatearFecha(hoy))).success).toBe(true)
  })

  it('mañana sigue siendo futura y se rechaza', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-06T12:31:00Z'))
    const hoy = fechaLocalHoy()
    const resultado = crearEsquemaSolicitud({ hoy, exigeUbicacion: true }).safeParse(conFecha(formatearFecha(sumarDias(hoy, 1))))
    expect(resultado.success).toBe(false)
    expect(resultado.error?.issues[0]?.message).toBe('La fecha de recepción no puede ser futura.')
  })

  it('a las 22:30 en La Paz, hoy es todavía ese día y no el siguiente en UTC', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-07T02:30:00Z')) // 22:30 del 06/11 en La Paz
    expect(fechaLocalHoy()).toBe('2026-11-06')
  })
})
