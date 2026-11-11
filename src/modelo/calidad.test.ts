import { describe, expect, it } from 'vitest'
import type { Actor, Pagina } from '@/modelo'
import {
  devolucionDeCalidad,
  estadoCajaTrasDevolver,
  estadoCajaTrasPublicar,
  estadoSolicitudTrasPublicar,
  marcasDeRevision,
  motivoNoPuedeDecidir,
  paginaTieneImagen,
  prioridadDeRevision,
  problemaDelMotivo,
} from './calidad'

const calidad: Actor = { usuarioId: 'u-silvia', rol: 'calidad' }
const otros: Actor[] = [
  { usuarioId: 'u-lucia', rol: 'archivo_central' },
  { usuarioId: 'u-marco', rol: 'produccion' },
  { usuarioId: 'u-ruben', rol: 'digitalizacion' },
  { usuarioId: 'u-andrea', rol: 'usuario_final' },
  { usuarioId: 'u-paola', rol: 'administrador' },
]

const pagina = (numero: number, estadoLimpieza: Pagina['estadoLimpieza'] = 'limpia', extra: Partial<Pagina> = {}): Pagina => ({
  id: `p${numero}`,
  documentoId: 'd-1',
  numero,
  archivo: 'x.png',
  estadoLimpieza,
  motivoDuda: estadoLimpieza === 'dudosa' ? 'x' : null,
  ...extra,
})

describe('quién decide', () => {
  it('Calidad decide sobre un documento en calidad', () => {
    expect(motivoNoPuedeDecidir({ estado: 'en_calidad' }, calidad)).toBeNull()
  })

  it('los demás roles solo ven el estado', () => {
    for (const actor of otros) expect(motivoNoPuedeDecidir({ estado: 'en_calidad' }, actor)).toMatch(/Solo Calidad/)
  })

  it('no se decide sobre lo que no está en calidad, y se dice por qué', () => {
    expect(motivoNoPuedeDecidir({ estado: 'publicado' }, calidad)).toMatch(/ya está publicado/)
    expect(motivoNoPuedeDecidir({ estado: 'observado_imagen' }, calidad)).toMatch(/devolvió a Digitalización/)
    expect(motivoNoPuedeDecidir({ estado: 'observado_datos' }, calidad)).toMatch(/error de datos/)
    for (const estado of ['borrador', 'por_digitalizar', 'en_digitalizacion', 'anulado'] as const) {
      expect(motivoNoPuedeDecidir({ estado }, calidad)).toMatch(/no llegó a Calidad/)
    }
  })
})

describe('el motivo de una devolución', () => {
  it('es obligatorio', () => {
    expect(problemaDelMotivo('')).toMatch(/Escribe el motivo/)
    expect(problemaDelMotivo('     ')).toMatch(/Escribe el motivo/)
  })

  it('tiene que explicar algo, no ser una palabra suelta', () => {
    expect(problemaDelMotivo('mal')).toMatch(/al menos 10/)
    expect(problemaDelMotivo('Página borrosa')).toBeNull()
  })

  it('tiene un máximo', () => {
    expect(problemaDelMotivo('x'.repeat(301))).toMatch(/hasta 300/)
    expect(problemaDelMotivo('x'.repeat(300))).toBeNull()
  })

  it('no cuenta los espacios de los extremos', () => {
    expect(problemaDelMotivo('   corto   ')).toMatch(/al menos 10/)
  })
})

describe('marcas de revisión', () => {
  it('un documento limpio sin avisos no trae marcas', () => {
    const marcas = marcasDeRevision({ limpieza: 'limpio', cantidadPaginas: 2 }, [pagina(1), pagina(2)])
    expect(marcas).toMatchObject({ dudosas: [], corregidas: [], conAvisos: false })
    expect(marcas.conteo?.coincide).toBe(true)
  })

  it('las páginas dudosas y las corregidas a mano lo marcan con avisos', () => {
    const marcas = marcasDeRevision({ limpieza: 'limpio_con_avisos', cantidadPaginas: 4 }, [pagina(1), pagina(2, 'dudosa'), pagina(3, 'corregida'), pagina(4)])
    expect(marcas).toMatchObject({ dudosas: [2], corregidas: [3], conAvisos: true })
  })

  it('el estado de limpieza del documento también cuenta, aunque no haya páginas', () => {
    expect(marcasDeRevision({ limpieza: 'limpio_con_avisos', cantidadPaginas: 3 }, []).conAvisos).toBe(true)
    expect(marcasDeRevision({ limpieza: 'corregido_a_mano', cantidadPaginas: 3 }, []).conAvisos).toBe(true)
    expect(marcasDeRevision({ limpieza: null, cantidadPaginas: 3 }, []).conAvisos).toBe(false)
  })

  it('una página eliminada no cuenta', () => {
    const marcas = marcasDeRevision({ limpieza: 'limpio', cantidadPaginas: 1 }, [pagina(1), pagina(2, 'dudosa', { eliminada: true })])
    expect(marcas.dudosas).toEqual([])
    expect(marcas.conteo?.coincide).toBe(true)
  })

  it('compara las páginas escaneadas con las registradas; sin escaneo no hay conteo', () => {
    expect(marcasDeRevision({ limpieza: 'limpio', cantidadPaginas: 5 }, [pagina(1), pagina(2)]).conteo?.aviso).toContain('Faltan 3')
    expect(marcasDeRevision({ limpieza: null, cantidadPaginas: 5 }, []).conteo).toBeNull()
  })
})

describe('orden de la cola', () => {
  const marcas = (cambios: Partial<ReturnType<typeof marcasDeRevision>>) => ({ dudosas: [], corregidas: [], conAvisos: false, conteo: null, ...cambios })

  it('los que traen avisos van antes que los que solo tienen conteo distinto, y estos antes que los demás', () => {
    const conAvisos = prioridadDeRevision(marcas({ conAvisos: true, dudosas: [2] }))
    const conteo = prioridadDeRevision(marcas({ conteo: { registradas: 5, escaneadas: 3, coincide: false, aviso: 'x' } }))
    const limpio = prioridadDeRevision(marcas({}))
    expect(conAvisos).toBeLessThan(conteo)
    expect(conteo).toBeLessThan(limpio)
  })

  it('entre los que traen avisos, primero el que más páginas marcadas tiene', () => {
    expect(prioridadDeRevision(marcas({ conAvisos: true, dudosas: [1, 2, 3] }))).toBeLessThan(prioridadDeRevision(marcas({ conAvisos: true, dudosas: [1] })))
  })
})

describe('la caja y la solicitud tras una decisión', () => {
  const docs = (...estados: Array<'publicado' | 'en_calidad' | 'anulado' | 'borrador'>) => estados.map((estado) => ({ estado }))

  it('la caja se aprueba cuando todos sus documentos están publicados', () => {
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, docs('publicado', 'publicado'))).toBe('aprobada')
    expect(estadoCajaTrasPublicar({ estado: 'en_digitalizacion' }, docs('publicado'))).toBe('aprobada')
    expect(estadoCajaTrasPublicar({ estado: 'abierta' }, docs('publicado'))).toBe('aprobada')
  })

  it('si falta algún documento, la caja sigue como estaba', () => {
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, docs('publicado', 'en_calidad'))).toBeNull()
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, docs('publicado', 'borrador'))).toBeNull()
  })

  it('un documento anulado no impide aprobar la caja, y una caja sin documentos no se aprueba', () => {
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, docs('publicado', 'anulado'))).toBe('aprobada')
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, docs('anulado'))).toBeNull()
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, [])).toBeNull()
  })

  it('una caja ya aprobada o cerrada no cambia', () => {
    expect(estadoCajaTrasPublicar({ estado: 'aprobada' }, docs('publicado'))).toBeNull()
    expect(estadoCajaTrasPublicar({ estado: 'cerrada' }, docs('publicado'))).toBeNull()
  })

  it('al devolver un documento, una caja en calidad vuelve a digitalización; las demás no cambian', () => {
    expect(estadoCajaTrasDevolver({ estado: 'en_calidad' })).toBe('en_digitalizacion')
    for (const estado of ['abierta', 'en_digitalizacion', 'aprobada', 'cerrada'] as const) expect(estadoCajaTrasDevolver({ estado })).toBeNull()
  })

  it('la solicitud se completa sola cuando se publica su último documento', () => {
    expect(estadoSolicitudTrasPublicar({ estado: 'en_digitalizacion' }, docs('publicado', 'publicado'))).toBe('completada')
    expect(estadoSolicitudTrasPublicar({ estado: 'en_digitalizacion' }, docs('publicado', 'en_calidad'))).toBeNull()
  })

  it('solo se completa una solicitud que ya cerró su registro', () => {
    for (const estado of ['enviada', 'recibida', 'asignada', 'en_proceso', 'completada', 'cancelada'] as const) {
      expect(estadoSolicitudTrasPublicar({ estado }, docs('publicado'))).toBeNull()
    }
  })
})

describe('páginas con imagen', () => {
  it('una página de ejemplo, sin huellas, no tiene imagen', () => {
    expect(paginaTieneImagen(pagina(1))).toBe(false)
  })

  it('una página escaneada y limpiada sí la tiene', () => {
    expect(paginaTieneImagen(pagina(1, 'limpia', { hashOriginal: 'abc' }))).toBe(true)
    expect(paginaTieneImagen(pagina(1, 'corregida', { hashCorregida: 'abc' }))).toBe(true)
  })
})

describe('lo que Calidad escribió al devolver', () => {
  const obs = (extra: Record<string, unknown>) => ({
    id: 'o-1', documentoId: 'd-1', tipoError: 'imagen', descripcion: 'Cortada.', estado: 'abierta', marcadaPorId: 'u-silvia',
    fecha: '2026-11-06T08:00:00', paginaNumero: 3, ...extra,
  }) as never

  it('devuelve el motivo, la página y la fecha de la devolución abierta', () => {
    expect(devolucionDeCalidad([obs({})], 'd-1')).toEqual({ motivo: 'Cortada.', paginaNumero: 3, fecha: '2026-11-06T08:00:00' })
  })

  it('toma la más reciente, e ignora las resueltas, las de datos y las de otros documentos', () => {
    const lista = [
      obs({ id: 'o-1', descripcion: 'Vieja', fecha: '2026-11-01T08:00:00' }),
      obs({ id: 'o-2', descripcion: 'Nueva', fecha: '2026-11-05T08:00:00' }),
      obs({ id: 'o-3', descripcion: 'Resuelta', estado: 'resuelta', fecha: '2026-11-09T08:00:00' }),
      obs({ id: 'o-4', descripcion: 'Datos', tipoError: 'datos', fecha: '2026-11-09T08:00:00' }),
      obs({ id: 'o-5', descripcion: 'Otro', documentoId: 'd-2', fecha: '2026-11-09T08:00:00' }),
    ]
    expect(devolucionDeCalidad(lista, 'd-1')?.motivo).toBe('Nueva')
    expect(devolucionDeCalidad(lista, 'd-9')).toBeNull()
  })
})
