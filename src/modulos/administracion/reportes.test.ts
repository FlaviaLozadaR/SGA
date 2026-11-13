import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import {
  ordenarRoles,
  problemaDeLaUrlDelReporte,
  problemaDelNombreDelReporte,
  problemaDeLosRolesDelReporte,
  problemasDelReporte,
} from './reportes'

const ADMIN: Actor = { usuarioId: 'u-paola', rol: 'administrador' }
const PRODUCCION: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const ROLES = originales.configuracion.rolesDeReporte
const nuevos = (almacenamiento = null as ReturnType<typeof memoria> | null) => serviciosDePrueba(structuredClone(originales), almacenamiento)
const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

describe('los reportes de ejemplo y los roles', () => {
  it('los roles son los 15 de la pantalla del SGA, sin repetir', () => {
    expect(ROLES).toEqual([
      'AAJUR', 'AC_VR', 'AIAC', 'AICBS', 'CAJA VIRTUAL', 'CAJAS VACIA', 'CE MEDIOS MAC.', 'CE TUBOS', 'DESCARTE', 'DOC. PRESTADO', 'PRODUCCION', 'AC', 'DIC', 'CE', 'Reciclaje',
    ])
    expect(new Set(ROLES).size).toBe(ROLES.length)
  })

  it('los reportes de ejemplo son válidos: nombre único, dirección correcta y solo roles de la lista', () => {
    expect(originales.reportes.length).toBeGreaterThan(0)
    for (const r of originales.reportes) {
      expect(problemasDelReporte(r, originales.reportes, ROLES, r.id), r.nombre).toEqual({})
      expect(ordenarRoles(r.roles, ROLES), r.nombre).toEqual(r.roles)
    }
  })
})

describe('validaciones', () => {
  it('el nombre es obligatorio, corto y no se repite (sin distinguir mayúsculas ni tildes)', () => {
    expect(problemaDelNombreDelReporte('  ', [])).toMatch(/Escribe el nombre/)
    expect(problemaDelNombreDelReporte('x'.repeat(101), [])).toMatch(/hasta 100/)
    expect(problemaDelNombreDelReporte('CAJAS VACÍAS', [{ id: 'rp-1', nombre: 'Cajas vacías' }])).toMatch(/Ya existe/)
    expect(problemaDelNombreDelReporte('Cajas vacías', [{ id: 'rp-1', nombre: 'Cajas vacías' }], 'rp-1')).toBeNull()
  })

  it('la dirección es una URL completa o una ruta del sistema, sin espacios', () => {
    expect(problemaDeLaUrlDelReporte('')).toMatch(/Escribe la dirección/)
    expect(problemaDeLaUrlDelReporte('reporte.html')).toMatch(/debe empezar con/)
    expect(problemaDeLaUrlDelReporte('/mi reporte')).toMatch(/espacios/)
    expect(problemaDeLaUrlDelReporte('/' + 'a'.repeat(501))).toMatch(/hasta 500/)
    expect(problemaDeLaUrlDelReporte('https://ejemplo.invalid/r?id=1')).toBeNull()
    expect(problemaDeLaUrlDelReporte('/reportes/mis-cajas')).toBeNull()
  })

  it('hay que marcar al menos un rol, y solo de la lista', () => {
    expect(problemaDeLosRolesDelReporte([], ROLES)).toMatch(/al menos un rol/)
    expect(problemaDeLosRolesDelReporte(['INVENTADO'], ROLES)).toMatch(/solo roles de la lista/)
    expect(problemaDeLosRolesDelReporte(['AC', 'CE'], ROLES)).toBeNull()
  })

  it('los roles se guardan en el orden de la lista oficial', () => {
    expect(ordenarRoles(['CE', 'AC', 'PRODUCCION'], ROLES)).toEqual(['PRODUCCION', 'AC', 'CE'])
  })
})

describe('el servicio de reportes', () => {
  const datos = { nombre: 'Documentos por gerencia', url: '/reportes/por-gerencia', roles: ['CE', 'AC'] }

  it('solo el administrador cambia algo', async () => {
    const sv = nuevos()
    await rechaza(sv.reportes.crear(datos, PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.reportes.actualizar('rp-001', datos, PRODUCCION), 'accion_no_permitida')
    await rechaza(sv.reportes.eliminar('rp-001', PRODUCCION), 'accion_no_permitida')
    expect(await listarTodo(sv.reportes)).toHaveLength(originales.reportes.length)
  })

  it('crea un reporte con su id, los roles ordenados y su evento en la bitácora', async () => {
    const sv = nuevos()
    const nuevo = await sv.reportes.crear({ ...datos, nombre: '  Documentos por gerencia ' }, ADMIN)
    expect(nuevo).toEqual({ id: 'rp-004', nombre: 'Documentos por gerencia', url: '/reportes/por-gerencia', roles: ['AC', 'CE'] })
    expect(await listarTodo(sv.reportes)).toHaveLength(4)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'reporte' && e.entidadId === 'rp-004')
    expect(eventos.map((e) => [e.accion, e.usuarioId])).toEqual([['Creó el reporte', 'u-paola']])
  })

  it('rechaza lo que no sirve: nombre repetido, dirección mala, sin roles o con roles inventados', async () => {
    const sv = nuevos()
    await rechaza(sv.reportes.crear({ ...datos, nombre: 'cajas vacias' }, ADMIN), 'datos_invalidos')
    await rechaza(sv.reportes.crear({ ...datos, url: 'sin barra' }, ADMIN), 'datos_invalidos')
    await rechaza(sv.reportes.crear({ ...datos, roles: [] }, ADMIN), 'datos_invalidos')
    await rechaza(sv.reportes.crear({ ...datos, roles: ['INVENTADO'] }, ADMIN), 'datos_invalidos')
    expect(await listarTodo(sv.reportes)).toHaveLength(3)
  })

  it('edita un reporte y deja el evento solo si algo cambió', async () => {
    const sv = nuevos()
    const cambiado = await sv.reportes.actualizar('rp-002', { nombre: 'Cajas vacías (todas)', url: '/reportes/cajas-vacias', roles: ['AC'] }, ADMIN)
    expect(cambiado).toMatchObject({ id: 'rp-002', nombre: 'Cajas vacías (todas)', roles: ['AC'] })
    // Guardar lo mismo no agrega otro evento.
    await sv.reportes.actualizar('rp-002', { nombre: 'Cajas vacías (todas)', url: '/reportes/cajas-vacias', roles: ['AC'] }, ADMIN)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'reporte' && e.entidadId === 'rp-002')
    expect(eventos.map((e) => e.accion)).toEqual(['Cambió el reporte'])
    await rechaza(sv.reportes.actualizar('rp-999', datos, ADMIN), 'no_encontrado')
    // Un reporte puede conservar su propio nombre al editarse.
    await sv.reportes.actualizar('rp-001', { nombre: 'Documentos por pedido', url: '/otra', roles: ['AC'] }, ADMIN)
  })

  it('elimina un reporte y lo deja en la bitácora', async () => {
    const sv = nuevos()
    await sv.reportes.eliminar('rp-003', ADMIN)
    expect((await listarTodo(sv.reportes)).map((r) => r.id)).toEqual(['rp-001', 'rp-002'])
    expect((await listarTodo(sv.historial)).some((e) => e.entidad === 'reporte' && e.accion === 'Eliminó el reporte')).toBe(true)
    await rechaza(sv.reportes.eliminar('rp-003', ADMIN), 'no_encontrado')
  })

  it('los cambios sobreviven a una recarga sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = nuevos(almacenamiento)
    await sv.reportes.crear(datos, ADMIN)
    const otra = nuevos(almacenamiento)
    expect(await listarTodo(otra.reportes)).toHaveLength(4)
    expect(Object.keys(JSON.parse(almacenamiento.contenido['archivo-digital.datos']!).tablas).sort()).toEqual(['historial', 'reportes'])
  })
})
