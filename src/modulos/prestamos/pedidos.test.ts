import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor, Prestamo } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { contarPedidos, etapaDePedido, modalidadDe, pedidosDeLaEtapa } from './pedidos'

const OSCAR: Actor = { usuarioId: 'u-oscar', rol: 'usuario' }
const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const SAMUEL: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const AARON: Actor = { usuarioId: 'u-ruben', rol: 'auxiliar' }
const nuevos = () => serviciosDePrueba(structuredClone(originales), null, '2026-11-16T10:00:00')

// Un publicado que Óscar todavía no tiene pedido (los préstamos de ejemplo ya usan algunos).
const publicado = originales.documentos.find((d) => d.estado === 'publicado' && !originales.prestamos.some((p) => p.documentoId === d.id))!

const rechaza = async (promesa: Promise<unknown>, texto: RegExp) => {
  await expect(promesa).rejects.toThrow(texto)
}

describe('el recorrido de un pedido: pide, se asigna, se prepara y se entrega', () => {
  it('el Usuario pide un documento publicado y queda en proceso, sin responsable', async () => {
    const s = nuevos()
    const pedido = await s.prestamos.solicitar(publicado.id, 'digital', OSCAR)
    expect(pedido).toMatchObject({ solicitanteId: 'u-oscar', estado: 'en_proceso', modalidad: 'digital', responsableId: null, fechaEnvio: '2026-11-16' })
    expect(etapaDePedido(pedido)).toBe('por_asignar')
  })

  it('el Supervisor lo asigna, el responsable lo entrega y queda entregado', async () => {
    const s = nuevos()
    const { id } = await s.prestamos.solicitar(publicado.id, 'fisico', OSCAR)
    const [asignado] = await s.prestamos.asignar([id], 'u-marco', SUPERVISOR)
    expect(etapaDePedido(asignado!)).toBe('en_preparacion')
    const entregado = await s.prestamos.entregar(id, SAMUEL)
    expect(entregado).toMatchObject({ estado: 'en_mi_poder', fechaEntrega: '2026-11-16' })
    expect(etapaDePedido(entregado)).toBe('entregado')
  })

  it('cada paso queda en el historial del pedido', async () => {
    const s = nuevos()
    const { id } = await s.prestamos.solicitar(publicado.id, 'digital', OSCAR)
    await s.prestamos.asignar([id], 'u-marco', SUPERVISOR)
    await s.prestamos.entregar(id, SAMUEL)
    const eventos = (await listarTodo(s.historial, { filtros: { entidad: 'prestamo', entidadId: id } })).map((e) => e.accion)
    expect(eventos).toEqual(expect.arrayContaining(['Solicitó el documento', 'Asignó el pedido', 'Entregó el pedido']))
  })
})

describe('quién puede hacer cada paso', () => {
  it('solo se piden documentos publicados, una sola vez mientras el pedido siga vigente', async () => {
    const s = nuevos()
    const borrador = originales.documentos.find((d) => d.estado !== 'publicado')!
    await rechaza(s.prestamos.solicitar(borrador.id, 'digital', OSCAR), /publicados/)
    await s.prestamos.solicitar(publicado.id, 'digital', OSCAR)
    await rechaza(s.prestamos.solicitar(publicado.id, 'fisico', OSCAR), /Ya tienes un pedido/)
  })

  it('solo el Supervisor asigna, y solo a un Auxiliar o Supervisor activo', async () => {
    const s = nuevos()
    const { id } = await s.prestamos.solicitar(publicado.id, 'digital', OSCAR)
    await rechaza(s.prestamos.asignar([id], 'u-marco', SAMUEL), /Solo el Supervisor asigna/)
    await rechaza(s.prestamos.asignar([id], 'u-paola', SUPERVISOR), /Auxiliar o un Supervisor activo/)
  })

  it('no se entrega sin responsable, ni lo entrega otro Auxiliar, ni el Usuario', async () => {
    const s = nuevos()
    const { id } = await s.prestamos.solicitar(publicado.id, 'digital', OSCAR)
    await rechaza(s.prestamos.entregar(id, SUPERVISOR), /asignar el pedido/)
    await s.prestamos.asignar([id], 'u-marco', SUPERVISOR)
    await rechaza(s.prestamos.entregar(id, AARON), /Solo quien tiene asignado/)
    await rechaza(s.prestamos.entregar(id, OSCAR), /Solo el Supervisor o un Auxiliar/)
    // El Supervisor sí puede entregar cualquiera.
    expect((await s.prestamos.entregar(id, SUPERVISOR)).estado).toBe('en_mi_poder')
  })
})

describe('la lista de pedidos', () => {
  const base = { documentoId: 'd-1', fechaEnvio: null, fechaDevolucion: null, proceso: 'AC' as const }
  const lista: Prestamo[] = [
    { ...base, id: 'pm-1', solicitanteId: 'a', estado: 'por_enviar' },
    { ...base, id: 'pm-2', solicitanteId: 'a', estado: 'en_proceso' },
    { ...base, id: 'pm-3', solicitanteId: 'b', estado: 'en_proceso', responsableId: 'x' },
    { ...base, id: 'pm-4', solicitanteId: 'a', estado: 'en_mi_poder', modalidad: 'digital' },
    { ...base, id: 'pm-5', solicitanteId: 'a', estado: 'devuelto' },
  ]

  it('reparte por etapa y deja fuera lo que todavía no salió hacia Archivo y lo ya devuelto', () => {
    expect(contarPedidos(lista)).toEqual({ por_asignar: 1, en_preparacion: 1, entregado: 1 })
    expect(pedidosDeLaEtapa(lista, 'por_asignar').map((p) => p.id)).toEqual(['pm-2'])
  })

  it('un Usuario ve solo los suyos', () => {
    expect(contarPedidos(lista, 'a')).toEqual({ por_asignar: 1, en_preparacion: 0, entregado: 1 })
    expect(contarPedidos(lista, 'b')).toEqual({ por_asignar: 0, en_preparacion: 1, entregado: 0 })
  })

  it('un préstamo antiguo, sin modalidad, es de papel', () => {
    expect(modalidadDe(lista[1]!)).toBe('fisico')
    expect(modalidadDe(lista[3]!)).toBe('digital')
  })
})
