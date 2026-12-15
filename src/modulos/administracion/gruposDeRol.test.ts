import { describe, expect, it } from 'vitest'
import type { Rol, UsuarioAdministrado } from '@/modelo'
import { consultarUsuarios, contarPorGrupoDeRol, estaEnElGrupoDeRol } from '@/modelo/reglas/usuarios'

const persona = (llave: string, rol: Rol, otrosRoles: Rol[] = []) =>
  ({ id: llave, llave, nombre: `Persona ${llave}`, rol, otrosRoles, gerenciaIds: [], gerenciaPrincipal: '' }) as unknown as UsuarioAdministrado

const gente = [persona('1', 'administrador'), persona('2', 'colaborador'), persona('3', 'auxiliar'), persona('4', 'auxiliar', ['colaborador']), persona('5', 'gestor'), persona('6', 'usuario'), persona('7', 'usuario')]

describe('grupos de rol de Roles y Usuarios', () => {
  it('el equipo de archivo son Administrador, Supervisor y Auxiliar, y cada persona cuenta una sola vez', () => {
    const cuentas = contarPorGrupoDeRol(gente)
    expect(cuentas).toEqual({ equipo: 4, administrador: 1, colaborador: 2, auxiliar: 2, gestor: 1, usuario: 2, todos: 7 })
  })

  it('un rol adicional también cuenta para el grupo', () => {
    expect(estaEnElGrupoDeRol(persona('x', 'auxiliar', ['colaborador']), 'colaborador')).toBe(true)
    expect(estaEnElGrupoDeRol(persona('x', 'usuario'), 'equipo')).toBe(false)
  })

  it('la consulta filtra por grupo y por texto a la vez, y sin grupo trae a todos', () => {
    const llaves = (grupoDeRol?: Parameters<typeof consultarUsuarios>[1] extends infer C ? (C extends { grupoDeRol?: infer G } ? G : never) : never, texto = '') =>
      consultarUsuarios(gente, { grupoDeRol, texto, porPagina: 50 }).filas.map((u) => u.llave)
    expect(llaves('equipo')).toEqual(['1', '2', '3', '4'])
    expect(llaves('usuario')).toEqual(['6', '7'])
    expect(llaves('equipo', 'persona 3')).toEqual(['3'])
    expect(llaves(undefined)).toHaveLength(7)
  })
})
