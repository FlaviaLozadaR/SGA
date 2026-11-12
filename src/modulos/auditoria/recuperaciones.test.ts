import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const AUDITOR: Actor = { usuarioId: 'u-andrea', rol: 'usuario_final' }
const nuevos = () => serviciosDePrueba(structuredClone(originales))
const eventosDeRecuperacion = async (sv: ReturnType<typeof nuevos>) => (await listarTodo(sv.historial)).filter((e) => e.entidad === 'recuperacion')

describe('la bitácora de la recuperación para auditoría', () => {
  it('descargar documentos deja un evento con la persona, cuántos documentos y qué planilla', async () => {
    const sv = nuevos()
    await sv.recuperaciones.registrar({ archivo: 'auditoria_noviembre.xlsx', valores: 12, documentos: 20, sinResultados: 2, fichas: 3 }, AUDITOR)
    const [evento] = await eventosDeRecuperacion(sv)
    expect(evento).toMatchObject({ accion: 'Descargó documentos para auditoría', usuarioId: 'u-andrea', valorNuevo: '20 documentos', entidadId: 'rec-0001' })
    expect(evento!.detalle).toBe('Planilla «auditoria_noviembre.xlsx»: 12 valores, 2 sin resultados, 3 fichas sin imagen.')
  })

  it('cada descarga es un evento nuevo, con su propio número', async () => {
    const sv = nuevos()
    await sv.recuperaciones.registrar({ archivo: 'a.xlsx', valores: 1, documentos: 1, sinResultados: 0, fichas: 0 }, AUDITOR)
    await sv.recuperaciones.registrar({ archivo: 'b.xlsx', valores: 1, documentos: 1, sinResultados: 0, fichas: 1 }, { usuarioId: 'u-ruben', rol: 'digitalizacion' })
    const eventos = await eventosDeRecuperacion(sv)
    expect(eventos.map((e) => [e.entidadId, e.usuarioId])).toEqual([
      ['rec-0001', 'u-andrea'],
      ['rec-0002', 'u-ruben'],
    ])
    expect(eventos[0]!.valorNuevo).toBe('1 documento')
  })

  it('rechaza cantidades que no son números enteros', async () => {
    const sv = nuevos()
    const error = await sv.recuperaciones.registrar({ archivo: 'a.xlsx', valores: -1, documentos: 1.5, sinResultados: 0, fichas: 0 }, AUDITOR).then(
      () => null,
      (e: unknown) => e,
    )
    expect(error).toBeInstanceOf(ErrorServicio)
    expect((error as ErrorServicio).codigo).toBe('datos_invalidos')
    expect(await eventosDeRecuperacion(sv)).toEqual([])
  })
})
