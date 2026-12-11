import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { cargarVistaDeLaGerencia } from '../inicio/gerenciaDelGestor'
import { conGerenciasAdicionales, gerenciasAdicionales, gerenciasVisibles, puedeConsultarDocumento } from '@/modelo/reglas/visualizacion'

const gerencias = originales.gerencias
const ADMIN: Actor = { usuarioId: originales.usuarios.find((u) => u.roles.includes('administrador'))!.id, rol: 'administrador' }
const USUARIO = originales.usuarios.find((u) => u.roles[0] === 'usuario')!.id
const fila = (gerenciaId: string, principal = false, buscar = true) => ({ gerenciaId, principal, entregar: false, buscar, verImagen: true, prestar: false })

describe('qué gerencias ve cada rol', () => {
  it('el equipo de archivo ve todas', () => {
    for (const rol of ['administrador', 'colaborador', 'auxiliar'] as const) expect(gerenciasVisibles(rol, [], gerencias)).toBeNull()
  })

  it('Usuario y Gestor ven su principal y las adicionales, con sus subáreas', () => {
    for (const rol of ['usuario', 'gestor'] as const) {
      const ve = gerenciasVisibles(rol, [fila('g-mant', true), fila('g-corp')], gerencias)!
      expect(ve.has('g-mant')).toBe(true)
      expect(ve.has('g-corp')).toBe(true)
      expect(ve.has('g-peb')).toBe(false)
    }
  })

  it('la principal cuenta aunque no tenga «Buscar»; una adicional sin «Buscar», no', () => {
    const ve = gerenciasVisibles('usuario', [fila('g-mant', true, false), fila('g-corp', false, false)], gerencias)!
    expect([...ve]).toContain('g-mant')
    expect(ve.has('g-corp')).toBe(false)
  })

  it('RR. HH. no llega de rebote al marcar una gerencia superior: hay que marcarla', () => {
    expect(gerenciasVisibles('usuario', [fila('g-peb')], gerencias)!.has('g-rrhh')).toBe(false)
    expect(gerenciasVisibles('usuario', [fila('g-corp')], gerencias)!.has('g-rrhh')).toBe(false)
    expect(gerenciasVisibles('usuario', [fila('g-peb'), fila('g-rrhh')], gerencias)!.has('g-rrhh')).toBe(true)
  })
})

describe('las filas de permisos al elegir gerencias adicionales', () => {
  it('agrega con «Buscar» e imagen, y al quitar conserva solo lo que además entrega o presta', () => {
    const filas = [fila('g-mant', true), fila('g-corp'), { ...fila('g-ope'), entregar: true }]
    const despues = conGerenciasAdicionales(filas, ['g-sup'])
    expect(despues.find((f) => f.gerenciaId === 'g-sup')).toMatchObject({ principal: false, buscar: true, verImagen: true })
    expect(despues.some((f) => f.gerenciaId === 'g-corp')).toBe(false)
    expect(despues.find((f) => f.gerenciaId === 'g-ope')).toMatchObject({ entregar: true, buscar: false, verImagen: false })
    expect(despues.find((f) => f.principal)).toEqual(filas[0])
  })
})

describe('abrir un documento por su dirección', () => {
  const persona = { rol: 'usuario' as const, usuarioId: 'u-x', filas: [fila('g-mant', true)] }
  const ajeno = { solicitanteId: 'u-otro', gerenciaId: 'g-corp' }

  it('el Usuario no abre lo de otra gerencia, salvo que sea de su propia entrega', () => {
    expect(puedeConsultarDocumento({ gerenciaId: 'g-corp', estado: 'publicado' }, ajeno, persona, gerencias)).toBe(false)
    expect(puedeConsultarDocumento({ gerenciaId: 'g-mant', estado: 'publicado' }, ajeno, persona, gerencias)).toBe(true)
    expect(puedeConsultarDocumento({ gerenciaId: 'g-mant', estado: 'en_calidad' }, ajeno, persona, gerencias)).toBe(false)
    expect(puedeConsultarDocumento({ gerenciaId: 'g-corp', estado: 'en_calidad' }, { ...ajeno, solicitanteId: 'u-x' }, persona, gerencias)).toBe(true)
  })

  it('el Gestor abre lo de sus gerencias en cualquier etapa', () => {
    const gestor = { rol: 'gestor' as const, usuarioId: 'u-g', filas: [fila('g-mant', true), fila('g-sup')] }
    expect(puedeConsultarDocumento({ gerenciaId: 'g-sup', estado: 'en_calidad' }, ajeno, gestor, gerencias)).toBe(true)
    expect(puedeConsultarDocumento({ gerenciaId: 'g-corp', estado: 'publicado' }, ajeno, gestor, gerencias)).toBe(false)
  })
})

describe('guardar los permisos de visualización', () => {
  const preparados = () => serviciosDePrueba(structuredClone(originales), null)

  it('guarda, deja el historial y se puede quitar', async () => {
    const servicios = preparados()
    const suyas = () => listarTodo(servicios.permisos, { filtros: { usuarioId: USUARIO } })
    await servicios.usuariosAdministrados.cambiarVisualizacion(USUARIO, ['g-ope', 'g-corp'], ADMIN)
    expect(gerenciasAdicionales(await suyas()).sort()).toEqual(['g-corp', 'g-ope'])
    await servicios.usuariosAdministrados.cambiarVisualizacion(USUARIO, [], ADMIN)
    expect(gerenciasAdicionales(await suyas())).toEqual([])
    expect((await suyas()).some((p) => p.principal)).toBe(true)
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'usuario', entidadId: USUARIO } })
    expect(eventos.filter((e) => e.accion === 'Cambió los permisos de visualización')).toHaveLength(2)
  })

  it('solo el Administrador, y RR. HH. solo si es de RR. HH.', async () => {
    const servicios = preparados()
    await expect(servicios.usuariosAdministrados.cambiarVisualizacion(USUARIO, ['g-ope'], { usuarioId: ADMIN.usuarioId, rol: 'colaborador' })).rejects.toThrow(/administrador/)
    await expect(servicios.usuariosAdministrados.cambiarVisualizacion(USUARIO, ['g-rrhh'], ADMIN)).rejects.toThrow(/RRHH/)
  })

  it('el número de archivados incluye las gerencias adicionales, sin arrastrar RR. HH.', async () => {
    const servicios = preparados()
    const persona = { id: USUARIO }
    expect((await cargarVistaDeLaGerencia(servicios, persona)).archivadosQueVe).toBe(0)
    await servicios.usuariosAdministrados.cambiarVisualizacion(USUARIO, ['g-peb'], ADMIN)
    const sinRrhh = originales.documentos.filter((d) => d.estado === 'publicado' && d.gerenciaId !== 'g-rrhh').length
    expect((await cargarVistaDeLaGerencia(servicios, persona)).archivadosQueVe).toBe(sinRrhh)
  })
})
