import { describe, expect, it } from 'vitest'
import { crearServiciosMock } from './index'
import { listarTodo } from '../contratos'
import type { Actor } from '@/modelo'

const admin = { usuarioId: 'u-admin', rol: 'administrador' } as unknown as Actor
const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' } as unknown as Actor
const nuevo = () => crearServiciosMock({} as never)

describe('categorías documentales', () => {
  it('lista las categorías de los tipos, con su descripción', async () => {
    const s = nuevo()
    const lista = await listarTodo(s.categorias)
    expect(lista.find((c) => c.nombre === 'Proceso de Contratación')?.descripcion).not.toBe('')
  })
  it('solo el administrador las cambia', async () => {
    await expect(nuevo().categorias.crear({ nombre: 'X', descripcion: 'y' }, supervisor)).rejects.toThrow()
  })
  it('crea, rechaza repetidas y elimina una vacía', async () => {
    const s = nuevo()
    const c = await s.categorias.crear({ nombre: 'Auditoría Interna', descripcion: 'Informes' }, admin)
    await expect(s.categorias.crear({ nombre: 'auditoría interna', descripcion: 'x' }, admin)).rejects.toThrow(/Ya existe/)
    await s.categorias.eliminar(c.id, admin)
    expect((await listarTodo(s.categorias)).some((x) => x.id === c.id)).toBe(false)
  })
  it('no elimina una categoría con tipos', async () => {
    const s = nuevo()
    const c = (await listarTodo(s.categorias)).find((x) => x.nombre === 'Proceso de Contratación')!
    await expect(s.categorias.eliminar(c.id, admin)).rejects.toThrow(/tiene 6 tipos/)
  })
  it('al renombrar, los tipos pasan al nombre nuevo', async () => {
    const s = nuevo()
    const c = (await listarTodo(s.categorias)).find((x) => x.nombre === 'Proceso de Contratación')!
    await s.categorias.editar(c.id, { nombre: 'Contratación', descripcion: c.descripcion }, admin)
    const tipos = await listarTodo(s.tiposDocumentales)
    expect(tipos.filter((t) => t.grupo === 'Contratación')).toHaveLength(6)
    expect(tipos.some((t) => t.nombre.startsWith('Proceso de Contratación'))).toBe(false)
  })
})
