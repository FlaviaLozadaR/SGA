import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { contenedorEnCaja } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' as const }
const auxiliar = { usuarioId: 'u-marco', rol: 'auxiliar' as const, esReemplazo: true }

/** La caja de ejemplo en Archivo Intermedio, con sus documentos publicados de una misma solicitud. */
async function preparar() {
  const sv = serviciosDePrueba(structuredClone(datos))
  const caja = (await listarTodo(sv.cajas)).find((c) => c.id === 'cx-380')!
  const suyos = (await listarTodo(sv.documentos)).filter((d) => contenedorEnCaja(caja, d) !== null)
  const solicitudId = suyos[0]!.solicitudId
  const laSolicitud = async () => (await listarTodo(sv.solicitudes)).find((s) => s.id === solicitudId)!
  const laCaja = async () => (await listarTodo(sv.cajas)).find((c) => c.id === 'cx-380')!
  return { sv, suyos, laSolicitud, laCaja }
}

describe('cerrar cajas y solicitudes organizadas', () => {
  it('al cerrar la caja con todos sus documentos, la solicitud queda organizada; al reabrirla deja de estarlo', async () => {
    const { sv, laSolicitud } = await preparar()
    const cerrada = await sv.cajas.marcarCerrada('cx-380', auxiliar)
    expect(cerrada.cierre).toMatchObject({ porId: 'u-marco' })
    expect((await laSolicitud()).organizada).toMatchObject({ porId: 'u-marco' })
    const abierta = await sv.cajas.reabrir('cx-380', supervisor)
    expect(abierta.cierre).toBeNull()
    expect((await laSolicitud()).organizada).toBeNull()
  })

  it('a una caja cerrada no se le meten documentos ni se le cambian de cosido', async () => {
    const { sv, suyos } = await preparar()
    await sv.cajas.marcarCerrada('cx-380', supervisor)
    await expect(sv.documentos.moverEnArchivoIntermedio([suyos[0]!.id], { cajaId: 'cx-380', contenedor: 'Nuevo 9' }, supervisor)).rejects.toThrow(/está cerrada/)
  })

  it('si sale un documento, la caja se reabre sola y queda en su historial', async () => {
    const { sv, suyos, laCaja, laSolicitud } = await preparar()
    await sv.cajas.marcarCerrada('cx-380', supervisor)
    await sv.documentos.moverEnArchivoIntermedio([suyos[0]!.id], null, supervisor)
    expect((await laCaja()).cierre).toBeNull()
    expect((await laSolicitud()).organizada).toBeNull()
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'caja' && e.entidadId === 'cx-380')
    expect(eventos.map((e) => e.accion)).toContain('Se reabrió la caja')
  })

  it('una caja cerrada antigua se puede reabrir, salvo que su número lo use otra abierta', async () => {
    const { sv } = await preparar()
    const cajas = await listarTodo(sv.cajas)
    const libre = cajas.find((c) => c.estado === 'cerrada' && !cajas.some((o) => o.estado !== 'cerrada' && o.numero === c.numero))!
    expect((await sv.cajas.reabrir(libre.id, supervisor)).estado).toBe('abierta')
    const repetida = cajas.find((c) => c.estado === 'cerrada' && cajas.some((o) => o.estado !== 'cerrada' && o.numero === c.numero))!
    await expect(sv.cajas.reabrir(repetida.id, supervisor)).rejects.toThrow(/ya lo usa otra caja/)
  })

  it('enviar la caja entera a Archivo Final la deja cerrada', async () => {
    const { sv, suyos, laCaja } = await preparar()
    await sv.cajas.marcarCerrada('cx-380', supervisor)
    await sv.documentos.despacharAArchivoExterno(suyos.map((d) => d.id), {}, supervisor)
    expect((await laCaja()).cierre).toBeTruthy()
  })
})
