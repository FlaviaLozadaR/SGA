import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { agruparPorSolicitud, filasDeOperaciones } from './operaciones'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

describe('verificación en Control de Calidad', () => {
  it('es una sola, de la solicitud completa: la marca y la quita un Supervisor, y queda en el historial', async () => {
    const copia = structuredClone(originales)
    const solicitud = copia.solicitudes.find((s) => s.estado === 'en_proceso')!
    solicitud.estado = 'en_calidad'
    const servicios = serviciosDePrueba(copia, null)
    expect((await servicios.solicitudes.verificarCalidad(solicitud.id, true, SUPERVISOR)).verificacionDeCalidad?.porId).toBe('u-lucia')
    expect((await servicios.solicitudes.verificarCalidad(solicitud.id, false, SUPERVISOR)).verificacionDeCalidad).toBeNull()
    for (const rol of ['auxiliar', 'administrador'] as const) {
      await expect(servicios.solicitudes.verificarCalidad(solicitud.id, true, { usuarioId: 'u-marco', rol })).rejects.toThrow(/Supervisores/)
    }
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: solicitud.id } })
    expect(eventos.some((e) => e.accion === 'Verificó la solicitud en Control de Calidad')).toBe(true)
  })
})

describe('Operaciones por solicitud', () => {
  it('junta los documentos de una solicitud que están en la misma etapa, sin perder ninguno', async () => {
    const servicios = serviciosDePrueba(structuredClone(originales), null)
    const filas = filasDeOperaciones(await listarTodo(servicios.solicitudes), await listarTodo(servicios.documentos), await listarTodo(servicios.historial))
    const grupos = agruparPorSolicitud(filas)
    expect(grupos.length).toBeLessThan(filas.length)
    expect(grupos.flatMap((g) => g.filas)).toHaveLength(filas.length)
    expect(new Set(grupos.map((g) => g.id)).size).toBe(grupos.length)
    for (const g of grupos) expect(g.filas.every((f) => f.solicitud.id === g.solicitud.id && f.etapa === g.etapa)).toBe(true)
  })
})

describe('quién atendió Control de Calidad', () => {
  async function enCalidad() {
    const copia = structuredClone(originales)
    const documento = copia.documentos.find((d) => d.estado === 'en_calidad')!
    const solicitud = copia.solicitudes.find((s) => s.id === documento.solicitudId)!
    Object.assign(solicitud, { estado: 'en_calidad', responsableId: null, responsableDeProduccionId: 'u-marco' })
    return { servicios: serviciosDePrueba(copia, null), solicitud }
  }
  const supervisores = originales.usuarios.filter((u) => u.activo && u.roles.includes('colaborador')).map((u) => u.id)

  it('se anotan varios Supervisores al devolverla, y queda en el historial', async () => {
    const { servicios, solicitud } = await enCalidad()
    const devuelta = await servicios.solicitudes.devolverAProduccion(solicitud.id, 'Revisar', SUPERVISOR, supervisores)
    expect(devuelta.atendidaEnCalidadPorIds).toEqual(supervisores)
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: solicitud.id } })
    expect(eventos.at(-1)?.detalle).toMatch(/Atendió en Control de Calidad/)
  })

  it('al menos uno, y tienen que ser Supervisores', async () => {
    const { servicios, solicitud } = await enCalidad()
    await expect(servicios.solicitudes.devolverAProduccion(solicitud.id, 'Revisar', SUPERVISOR, [])).rejects.toThrow(/quién atendió/)
    await expect(servicios.solicitudes.devolverAProduccion(solicitud.id, 'Revisar', SUPERVISOR, ['u-marco'])).rejects.toThrow(/Supervisores/)
  })
})
