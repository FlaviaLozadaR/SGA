import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { ACCION_CORREGIR_RECOLECCION, type Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { filasDeOperaciones } from './operaciones'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const AUXILIAR: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }

async function conRecogida() {
  const datos = structuredClone(originales)
  const fisica = datos.solicitudes.find((x) => x.formato === 'fisico')!
  // Una física que todavía espera en Recolección.
  Object.assign(fisica, { estado: 'enviada', recoleccion: null })
  datos.historial = datos.historial.filter((e) => e.entidadId !== fisica.id)
  const s = serviciosDePrueba(datos, null)
  await s.solicitudes.recibir(
    [fisica.id],
    { ubicacionTemporal: 'Vagón 1', recoleccion: { fechaHora: '2026-11-05T07:50:00', recolectadoPorId: 'u-marco', observacion: 'Sin anexo' } },
    SUPERVISOR,
  )
  return { s, id: fisica.id }
}

describe('corregir la fecha de recolección', () => {
  it('el Supervisor la corrige sin perder quién recogió, y queda en el historial', async () => {
    const { s, id } = await conRecogida()
    const corregida = await s.solicitudes.corregirRecoleccion(id, '2026-11-04T16:20', SUPERVISOR)
    expect(corregida.recoleccion).toEqual({ fechaHora: '2026-11-04T16:20:00', recolectadoPorId: 'u-marco', observacion: 'Sin anexo' })
    const eventos = await listarTodo(s.historial, { filtros: { entidad: 'solicitud', entidadId: id } })
    expect(eventos.some((e) => e.accion === ACCION_CORREGIR_RECOLECCION && e.valorAnterior === '2026-11-05T07:50:00')).toBe(true)
  })

  it('nadie más que el Supervisor la corrige', async () => {
    const { s, id } = await conRecogida()
    await expect(s.solicitudes.corregirRecoleccion(id, '2026-11-04T16:20', AUXILIAR)).rejects.toThrow(/Solo el Supervisor/)
  })

  it('corregirla no reinicia el tiempo de la etapa en Operaciones', async () => {
    const { s, id } = await conRecogida()
    const desde = async () => {
      const solicitud = (await listarTodo(s.solicitudes)).filter((x) => x.id === id)
      return filasDeOperaciones(solicitud, [], await listarTodo(s.historial))[0]?.desde
    }
    const antes = await desde()
    await s.solicitudes.corregirRecoleccion(id, '2026-11-04T16:20', SUPERVISOR)
    expect(await desde()).toBe(antes)
  })
})
