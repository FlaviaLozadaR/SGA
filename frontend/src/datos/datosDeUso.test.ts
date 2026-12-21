import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { crearServiciosMock } from '@/servicios/mock'
import { listarTodo } from '@/servicios'
import { conClaveDeDatos } from '@/servicios/mock/almacenConClave'
import { CLAVE_ALMACEN_DATOS } from '@/servicios/mock/almacen'
import { sinDatosDeTrabajo, TABLAS_DE_TRABAJO } from './datosDeUso'

describe('la app arranca desde cero', () => {
  const vacio = sinDatosDeTrabajo(datos)

  it('no trae solicitudes, documentos, cajas ni nada de lo que se genera al trabajar', () => {
    for (const tabla of TABLAS_DE_TRABAJO) expect(vacio[tabla], tabla).toHaveLength(0)
  })

  it('conserva las personas, sus roles y la configuración', () => {
    expect(vacio.usuarios).toHaveLength(datos.usuarios.length)
    expect(vacio.usuarios.length).toBeGreaterThan(0)
    expect(vacio.permisos).toEqual(datos.permisos)
    expect(vacio.gerencias).toEqual(datos.gerencias)
    expect(vacio.tiposDocumentales).toEqual(datos.tiposDocumentales)
    expect(vacio.campos).toEqual(datos.campos)
    expect(vacio.categorias).toEqual(datos.categorias)
    expect(vacio.tiposDeCarpeta).toEqual(datos.tiposDeCarpeta)
  })

  it('no toca los datos de ejemplo que usan las pruebas', () => {
    expect(datos.solicitudes.length).toBeGreaterThan(0)
    expect(datos.documentos.length).toBeGreaterThan(0)
  })

  it('los servicios arrancan con los listados vacíos y sin fallar', async () => {
    const servicios = crearServiciosMock({} as never, vacio)
    expect(await listarTodo(servicios.solicitudes)).toHaveLength(0)
    expect(await listarTodo(servicios.documentos)).toHaveLength(0)
    expect(await listarTodo(servicios.cajas)).toHaveLength(0)
    expect(await listarTodo(servicios.carpetas)).toHaveLength(0)
    expect(await listarTodo(servicios.prestamos)).toHaveLength(0)
    expect((await servicios.obtenerCatalogos()).tiposDocumentales.length).toBeGreaterThan(0)
  })
})

describe('guardar bajo otra clave', () => {
  it('lo guardado con los datos de ejemplo no se mezcla con lo nuevo', () => {
    const memoria = new Map<string, string>([[CLAVE_ALMACEN_DATOS, 'viejo']])
    const almacen = conClaveDeDatos({ getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => void memoria.set(k, v), removeItem: (k) => void memoria.delete(k) }, 'otra')!
    expect(almacen.getItem(CLAVE_ALMACEN_DATOS)).toBeNull()
    almacen.setItem(CLAVE_ALMACEN_DATOS, 'nuevo')
    expect(memoria.get('otra')).toBe('nuevo')
    expect(memoria.get(CLAVE_ALMACEN_DATOS)).toBe('viejo')
    almacen.removeItem(CLAVE_ALMACEN_DATOS)
    expect(memoria.has('otra')).toBe(false)
    expect(memoria.get(CLAVE_ALMACEN_DATOS)).toBe('viejo')
  })

  it('sin almacenamiento sigue sin almacenamiento', () => {
    expect(conClaveDeDatos(null, 'x')).toBeNull()
  })
})
