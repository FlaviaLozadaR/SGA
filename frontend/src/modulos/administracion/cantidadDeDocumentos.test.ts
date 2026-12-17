import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const AUXILIAR: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }

function preparada() {
  const datos = structuredClone(originales)
  const solicitud = datos.solicitudes.find((s) => s.id === 's-405')!
  Object.assign(solicitud, { estado: 'recibida', formato: 'digital', cantidadDocumentos: 12 })
  const registrados = datos.documentos.filter((d) => d.solicitudId === 's-405' && d.estado !== 'anulado').length
  return { servicios: serviciosDePrueba(datos, null), registrados }
}

describe('la cantidad de documentos de una solicitud', () => {
  it('sin la cantidad exacta no pasa de etapa, ni con menos ni con más', async () => {
    const { servicios, registrados } = preparada()
    await expect(servicios.solicitudes.comenzarRegistro('s-405', SUPERVISOR)).rejects.toThrow(/de 12 documentos/)
    await servicios.solicitudes.corregirCantidad('s-405', registrados - 1, SUPERVISOR)
    await expect(servicios.solicitudes.comenzarRegistro('s-405', SUPERVISOR)).rejects.toThrow(/exactamente/)
    await servicios.solicitudes.corregirCantidad('s-405', registrados, SUPERVISOR)
    expect((await servicios.solicitudes.comenzarRegistro('s-405', SUPERVISOR)).estado).toBe('en_proceso')
  })

  it('no deja agregar más documentos de los declarados', async () => {
    const { servicios, registrados } = preparada()
    const modelo = (await listarTodo(servicios.documentos, { filtros: { solicitudId: 's-405' } })).find((d) => d.estado !== 'anulado')!
    await servicios.solicitudes.corregirCantidad('s-405', registrados, SUPERVISOR)
    await expect(servicios.documentos.guardar(modelo, SUPERVISOR)).rejects.toThrow(/no se pueden agregar más/)
  })

  it('solo la corrige el Supervisor y queda en el historial', async () => {
    const { servicios } = preparada()
    await expect(servicios.solicitudes.corregirCantidad('s-405', 3, AUXILIAR)).rejects.toThrow(/Supervisor/)
    await expect(servicios.solicitudes.corregirCantidad('s-405', 0, SUPERVISOR)).rejects.toThrow(/entero/)
    await servicios.solicitudes.corregirCantidad('s-405', 3, SUPERVISOR)
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: 's-405' } })
    expect(eventos.some((e) => e.accion === 'Corrigió la cantidad de documentos' && e.valorAnterior === '12' && e.valorNuevo === '3')).toBe(true)
  })
})
