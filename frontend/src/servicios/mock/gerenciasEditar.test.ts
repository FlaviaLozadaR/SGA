import { describe, expect, it } from 'vitest'
import type { Actor } from '@/modelo'
import { listarTodo } from '../contratos'
import { crearServiciosMock } from './index'

const admin = { usuarioId: 'u-admin', rol: 'administrador' } as unknown as Actor
const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' } as unknown as Actor
const nuevo = () => crearServiciosMock({} as never)

describe('editar y eliminar gerencias', () => {
  it('solo el administrador', async () => {
    const s = nuevo()
    await expect(s.gerencias.editar('g-arch', { sigla: 'ARX', nombre: 'x' }, supervisor)).rejects.toThrow(/administrador/)
    await expect(s.gerencias.eliminar('g-arch', supervisor)).rejects.toThrow(/administrador/)
  })
  it('cambia la sigla y el nombre, y rechaza una sigla repetida en su dependencia', async () => {
    const s = nuevo()
    const g = await s.gerencias.editar('g-arch', { sigla: 'ARCHIVO', nombre: 'Archivo central' }, admin)
    expect(g.codigo).toBe('ARCHIVO')
    expect(g.nombre).toBe('Archivo central')
    await expect(s.gerencias.editar('g-fin', { sigla: 'cas', nombre: '' }, admin)).rejects.toThrow(/Ya existe/)
  })
  it('no elimina la raíz ni una gerencia con subáreas o con uso', async () => {
    const s = nuevo()
    await expect(s.gerencias.eliminar('g-peb', admin)).rejects.toThrow(/raíz/)
    await expect(s.gerencias.eliminar('g-corp', admin)).rejects.toThrow(/subárea/)
  })
  it('elimina una gerencia nueva y sin uso', async () => {
    const s = nuevo()
    const g = await s.gerencias.crear({ padreId: 'g-corp', sigla: 'PRU', nombre: 'Prueba' }, admin)
    await s.gerencias.eliminar(g.id, admin)
    expect((await listarTodo(s.gerencias)).some((x) => x.id === g.id)).toBe(false)
  })
})
