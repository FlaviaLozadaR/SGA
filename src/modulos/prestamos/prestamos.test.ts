import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { ROLES, type Actor } from '@/modelo'
import { menuParaRol, ORDEN_SECCIONES, PANTALLAS } from '@/navegacion/pantallas'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { contarPorPestana, MENSAJE_SIN_DOCUMENTOS, PESTANAS_DE_PRESTAMO, prestamosDeLaPestana, TITULOS_DE_PESTANA } from './listado'

const ANDREA: Actor = { usuarioId: 'u-oscar', rol: 'usuario' } // Óscar, el Usuario de la demo, dueño de los préstamos de ejemplo
const OSCAR: Actor = { usuarioId: 'u-hernan', rol: 'auxiliar' } // otra persona
const nuevos = (almacenamiento = null as ReturnType<typeof memoria> | null) => serviciosDePrueba(structuredClone(originales), almacenamiento, '2026-11-13T09:00:00')
const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

describe('las pestañas de «Mis solicitudes de préstamos»', () => {
  it('son tres, con los nombres de la pantalla: Por Enviar, En Proceso y En mi Poder', () => {
    expect(PESTANAS_DE_PRESTAMO.map((p) => TITULOS_DE_PESTANA[p])).toEqual(['Por Enviar', 'En Proceso', 'En mi Poder'])
    expect(MENSAJE_SIN_DOCUMENTOS).toBe('No existen documentos en el listado')
  })

  it('cada persona ve solo lo suyo, y lo devuelto o cancelado no sale en ninguna pestaña', () => {
    const cuenta = contarPorPestana(originales.prestamos, 'u-oscar')
    expect(cuenta).toEqual({ por_enviar: 1, en_proceso: 1, en_mi_poder: 2 })
    for (const pestana of PESTANAS_DE_PRESTAMO) {
      expect(prestamosDeLaPestana(originales.prestamos, 'u-oscar', pestana).every((p) => p.solicitanteId === 'u-oscar' && p.estado === pestana)).toBe(true)
    }
    expect(contarPorPestana(originales.prestamos, 'u-paola')).toEqual({ por_enviar: 0, en_proceso: 0, en_mi_poder: 0 })
  })
})

describe('«Remover del Listado»', () => {
  it('quita de la lista un documento que todavía no se envió y lo deja en la bitácora', async () => {
    const sv = nuevos()
    const [pedido] = prestamosDeLaPestana(await listarTodo(sv.prestamos), 'u-oscar', 'por_enviar')
    await sv.prestamos.quitar(pedido!.id, ANDREA)
    expect(prestamosDeLaPestana(await listarTodo(sv.prestamos), 'u-oscar', 'por_enviar')).toEqual([])
    // Además del evento de cuando se pidió (ya estaba en los datos), queda el de quitarlo, con la persona.
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'prestamo' && e.entidadId === pedido!.id && e.accion === 'Quitó el documento de la lista')
    expect(eventos.map((e) => [e.accion, e.usuarioId])).toEqual([['Quitó el documento de la lista', 'u-oscar']])
  })

  it('no se quita lo que ya se envió, ni lo de otra persona, ni lo que no existe', async () => {
    const sv = nuevos()
    const lista = await listarTodo(sv.prestamos)
    const enProceso = prestamosDeLaPestana(lista, 'u-oscar', 'en_proceso')[0]!
    await rechaza(sv.prestamos.quitar(enProceso.id, ANDREA), 'accion_no_permitida')
    const porEnviar = prestamosDeLaPestana(lista, 'u-oscar', 'por_enviar')[0]!
    await rechaza(sv.prestamos.quitar(porEnviar.id, OSCAR), 'accion_no_permitida')
    await rechaza(sv.prestamos.quitar('pm-999', ANDREA), 'no_encontrado')
    expect(await listarTodo(sv.prestamos)).toHaveLength(originales.prestamos.length)
  })
})

describe('enviar la solicitud', () => {
  it('pasa los documentos a «En proceso» con la fecha de hoy y deja un evento por documento', async () => {
    const sv = nuevos()
    const [pedido] = prestamosDeLaPestana(await listarTodo(sv.prestamos), 'u-oscar', 'por_enviar')
    const enviados = await sv.prestamos.enviar([pedido!.id], ANDREA)
    expect(enviados[0]).toMatchObject({ id: pedido!.id, estado: 'en_proceso', fechaEnvio: '2026-11-13' })
    expect(contarPorPestana(await listarTodo(sv.prestamos), 'u-oscar')).toEqual({ por_enviar: 0, en_proceso: 2, en_mi_poder: 2 })
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'prestamo' && e.accion === 'Envió la solicitud de préstamo')
    expect(eventos.map((e) => [e.entidadId, e.valorAnterior, e.valorNuevo, e.usuarioId])).toEqual([[pedido!.id, 'por_enviar', 'en_proceso', 'u-oscar']])
  })

  it('rechaza una lista vacía, un préstamo ya enviado o ajeno; todo o nada', async () => {
    const sv = nuevos()
    const lista = await listarTodo(sv.prestamos)
    const porEnviar = prestamosDeLaPestana(lista, 'u-oscar', 'por_enviar')[0]!
    const enProceso = prestamosDeLaPestana(lista, 'u-oscar', 'en_proceso')[0]!
    await rechaza(sv.prestamos.enviar([], ANDREA), 'datos_invalidos')
    await rechaza(sv.prestamos.enviar([porEnviar.id, enProceso.id], ANDREA), 'accion_no_permitida')
    await rechaza(sv.prestamos.enviar([porEnviar.id], OSCAR), 'accion_no_permitida')
    // Como una falló, ninguna cambió.
    expect(prestamosDeLaPestana(await listarTodo(sv.prestamos), 'u-oscar', 'por_enviar')).toHaveLength(1)
  })

  it('los cambios sobreviven a una recarga sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = nuevos(almacenamiento)
    const [pedido] = prestamosDeLaPestana(await listarTodo(sv.prestamos), 'u-oscar', 'por_enviar')
    await sv.prestamos.enviar([pedido!.id], ANDREA)
    const otra = nuevos(almacenamiento)
    expect(contarPorPestana(await listarTodo(otra.prestamos), 'u-oscar').por_enviar).toBe(0)
    expect(Object.keys(JSON.parse(almacenamiento.contenido['archivo-digital.datos']!).tablas).sort()).toEqual(['historial', 'prestamos'])
  })
})

describe('«Mis solicitudes de préstamos» en el menú', () => {
  it('va justo debajo de «Entrega de documentos», en la sección Documentos', () => {
    const p = PANTALLAS.find((x) => x.id === 'mis-prestamos')!
    expect(p).toMatchObject({ ruta: '/documentos/mis-solicitudes-de-prestamos', titulo: 'Mis solicitudes de préstamos', seccion: 'Documentos' })
    const ids = PANTALLAS.filter((x) => x.seccion === 'Documentos').map((x) => x.id)
    expect(ids).toEqual(['entrega-documentos', 'mis-prestamos', 'busqueda-repositorio'])
    expect(ORDEN_SECCIONES.indexOf('Documentos')).toBe(ORDEN_SECCIONES.indexOf('Configuración') + 1)
  })

  it('la sección «Documentos» es solo del administrador: Archivo Central y los demás no la ven', () => {
    for (const rol of ROLES) {
      expect(menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id)).includes('mis-prestamos'), rol).toBe(rol === 'administrador')
    }
  })
})
