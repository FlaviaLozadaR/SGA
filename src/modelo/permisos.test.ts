import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { CLAVE_ALMACEN_DATOS, VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { ACCIONES, convertirRol, convertirRoles, esOperativo, PERMISOS, puede, puedeAsignarSolicitudes, ROLES } from './index'

describe('la tabla de permisos', () => {
  it('hay tres roles y cada acción tiene su fila', () => {
    expect([...ROLES]).toEqual(['colaborador', 'auxiliar', 'administrador'])
    expect(Object.keys(PERMISOS).sort()).toEqual([...ACCIONES].sort())
  })

  it('el Auxiliar hace todo el flujo, salvo asignar solicitudes; el administrador solo administra', () => {
    for (const accion of ACCIONES) {
      expect(puede(accion, 'colaborador'), accion).toBe(accion !== 'administrar')
      expect(puede(accion, 'auxiliar'), `${accion} auxiliar`).toBe(accion !== 'administrar' && accion !== 'asignar_responsable')
      expect(puede(accion, 'administrador'), accion).toBe(accion === 'administrar')
    }
    expect(esOperativo('colaborador') && esOperativo('auxiliar') && !esOperativo('administrador')).toBe(true)
  })

  it('el Auxiliar asigna solo si es el reemplazo designado', () => {
    expect(puedeAsignarSolicitudes('colaborador')).toBe(true)
    expect(puedeAsignarSolicitudes('auxiliar')).toBe(false)
    expect(puedeAsignarSolicitudes('auxiliar', true)).toBe(true)
    expect(puedeAsignarSolicitudes('administrador', true)).toBe(false)
  })
})

describe('los roles de antes se convierten', () => {
  it('Archivo Central pasa a Colaborador y los demás roles de antes pasan a Auxiliar', () => {
    expect(convertirRol('archivo_central')).toBe('colaborador')
    for (const viejo of ['produccion', 'digitalizacion', 'calidad', 'usuario_final', 'otro']) expect(convertirRol(viejo), viejo).toBe('auxiliar')
    for (const actual of ['colaborador', 'auxiliar', 'administrador']) expect(convertirRol(actual)).toBe(actual)
  })

  it('una persona con varios roles queda con uno solo', () => {
    expect(convertirRoles(['calidad', 'digitalizacion'])).toEqual(['auxiliar'])
    expect(convertirRoles(['archivo_central', 'produccion'])).toEqual(['colaborador'])
    expect(convertirRoles(['produccion', 'administrador'])).toEqual(['administrador'])
    expect(convertirRoles([])).toEqual(['auxiliar'])
  })

  it('los usuarios guardados con los roles de antes se convierten al cargar, sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const viejos = originales.usuarios.map((u, i) => ({ ...u, roles: i === 0 ? ['archivo_central', 'produccion'] : u.roles.includes('administrador') ? ['administrador'] : ['calidad'] }))
    almacenamiento.setItem(CLAVE_ALMACEN_DATOS, JSON.stringify({ version: VERSION_DATOS, tablas: { usuarios: viejos } }))
    const sv = serviciosDePrueba(structuredClone(originales), almacenamiento)
    const usuarios = (await sv.usuarios.listar({ tamanoPagina: 500 })).elementos
    expect(usuarios.length).toBe(originales.usuarios.length)
    for (const u of usuarios.slice(1)) expect(u.roles, u.id).toEqual([originales.usuarios.find((o) => o.id === u.id)!.roles.includes('administrador') ? 'administrador' : 'auxiliar'])
    expect(usuarios[0]!.roles).toEqual(['colaborador'])
  })
})
