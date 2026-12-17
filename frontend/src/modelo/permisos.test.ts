import { posiblesReemplazos } from './permisos'
import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { CLAVE_ALMACEN_DATOS, VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { ACCIONES, convertirRol, convertirRoles, esOperativo, PERMISOS, puede, puedeAsignarSolicitudes, puedeGestionarOperaciones, ROLES } from './index'

describe('la tabla de permisos', () => {
  it('hay cinco roles y cada acción tiene su fila', () => {
    expect([...ROLES]).toEqual(['colaborador', 'auxiliar', 'gestor', 'usuario', 'administrador'])
    expect(Object.keys(PERMISOS).sort()).toEqual([...ACCIONES].sort())
  })

  it('el Auxiliar hace todo el flujo, salvo asignar solicitudes; el administrador puede todo lo del Supervisor y además administra', () => {
    for (const accion of ACCIONES) {
      expect(puede(accion, 'colaborador'), accion).toBe(accion !== 'administrar' && accion !== 'pedir_documentos')
      expect(puede(accion, 'auxiliar'), `${accion} auxiliar`).toBe(accion !== 'administrar' && accion !== 'asignar_responsable' && accion !== 'pedir_documentos')
      expect(puede(accion, 'administrador'), accion).toBe(accion !== 'pedir_documentos')
    }
    expect(esOperativo('colaborador') && esOperativo('auxiliar') && !esOperativo('administrador')).toBe(true)
  })

  it('el Usuario solo pide documentos y consulta el archivo', () => {
    for (const accion of ACCIONES) expect(puede(accion, 'usuario'), accion).toBe(accion === 'pedir_documentos' || accion === 'buscar')
    expect(esOperativo('usuario')).toBe(false)
  })

  it('el Auxiliar asigna solo si es el reemplazo designado', () => {
    expect(puedeAsignarSolicitudes('colaborador')).toBe(true)
    expect(puedeAsignarSolicitudes('auxiliar')).toBe(false)
    expect(puedeAsignarSolicitudes('auxiliar', true)).toBe(true)
    expect(puedeAsignarSolicitudes('administrador')).toBe(true)
    expect(puedeAsignarSolicitudes('usuario', true)).toBe(false)
  })

  it('Supervisor, Auxiliar y Administrador pueden gestionar etapas y responsables en Operaciones', () => {
    expect(puedeGestionarOperaciones('colaborador')).toBe(true)
    expect(puedeGestionarOperaciones('auxiliar')).toBe(true)
    expect(puedeGestionarOperaciones('administrador')).toBe(true)
    expect(puedeGestionarOperaciones('gestor')).toBe(false)
    expect(puedeGestionarOperaciones('usuario')).toBe(false)
  })
})

describe('los roles de antes se convierten', () => {
  it('Archivo Central pasa a Supervisor, Usuario final a Usuario y los demás roles de antes a Auxiliar', () => {
    expect(convertirRol('archivo_central')).toBe('colaborador')
    expect(convertirRol('usuario_final')).toBe('usuario')
    for (const viejo of ['produccion', 'digitalizacion', 'calidad', 'otro']) expect(convertirRol(viejo), viejo).toBe('auxiliar')
    for (const actual of ['colaborador', 'auxiliar', 'gestor', 'usuario', 'administrador']) expect(convertirRol(actual)).toBe(actual)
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

describe('el formato «mixto» ya no existe', () => {
  it('los datos de ejemplo solo tienen solicitudes físicas o digitales', () => {
    for (const s of originales.solicitudes) expect(['fisico', 'digital'], s.id).toContain(s.formato)
  })

  it('lo guardado con «mixto» pasa a «físico» al cargar, sin subir la versión de los datos', async () => {
    const almacenamiento = memoria()
    const viejas = originales.solicitudes.map((s, i) => ({ ...s, formato: i === 0 ? 'mixto' : s.formato }))
    almacenamiento.setItem(CLAVE_ALMACEN_DATOS, JSON.stringify({ version: VERSION_DATOS, tablas: { solicitudes: viejas } }))
    const sv = serviciosDePrueba(structuredClone(originales), almacenamiento)
    const lista = (await sv.solicitudes.listar({ tamanoPagina: 500 })).elementos
    expect(lista.some((s) => (s.formato as string) === 'mixto')).toBe(false)
    expect(lista.find((s) => s.id === originales.solicitudes[0]!.id)!.formato).toBe('fisico')
  })
})

describe('posiblesReemplazos', () => {
  const personas = [
    { id: 'adm', activo: true, roles: ['administrador'] },
    { id: 'sup', activo: true, roles: ['colaborador'], auxiliaresIds: ['aux'] },
    { id: 'aux', activo: true, roles: ['auxiliar'] },
  ]

  it('el Administrador elige Supervisores; el Supervisor, a sus Auxiliares', () => {
    expect(posiblesReemplazos({ usuarioId: 'adm', rol: 'administrador' }, personas)).toEqual(['sup'])
    expect(posiblesReemplazos({ usuarioId: 'sup', rol: 'colaborador' }, personas)).toEqual(['aux'])
  })
})
