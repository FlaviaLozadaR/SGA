import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { crearEsquema, datosAValores } from './formulario'
import {
  conTipoContenedor,
  estaEnLaLista,
  leerLaLista,
  nombreEnLaLista,
  OPCION_OTRO,
  problemaDeLaListaDeContenedores,
  problemaDelTipoContenedor,
  textoDeLaLista,
} from '@/modelo/reglas/tiposContenedor'

const MARCO: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const FINAL: Actor = { usuarioId: 'u-andrea', rol: 'auxiliar' }
const ADMIN: Actor = { usuarioId: 'u-paola', rol: 'administrador' }

const nuevosServicios = (almacenamiento = null as ReturnType<typeof memoria> | null) => serviciosDePrueba(structuredClone(originales), almacenamiento)
const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

describe('la lista por defecto', () => {
  it('trae solo «Cosido»; «Otro…» es la opción del selector, no un valor', () => {
    expect(originales.tiposContenedor).toEqual(['Cosido'])
    expect(originales.configuracion.tiposContenedor).toEqual(['Cosido'])
    expect(OPCION_OTRO).toBe('Otro…')
  })

  it('los documentos guardados con Carpeta o Anillado siguen mostrándolo (el dato no cambia)', () => {
    const tipos = originales.documentos.map((d) => d.contenedor?.split(' ')[0])
    expect(tipos).toContain('Carpeta')
    expect(tipos).toContain('Anillado')
  })
})

describe('agregar un tipo nuevo', () => {
  it('se agrega al final, sin duplicados y sin distinguir mayúsculas, tildes ni espacios', () => {
    expect(conTipoContenedor(['Cosido'], '  Archivador  ')).toEqual(['Cosido', 'Archivador'])
    expect(conTipoContenedor(['Cosido', 'Archivador'], 'archivador')).toEqual(['Cosido', 'Archivador'])
    expect(conTipoContenedor(['Cosido', 'Sobre ancho'], 'SOBRE   ancho')).toEqual(['Cosido', 'Sobre ancho'])
    expect(conTipoContenedor(['Cosido', 'Cañería'], 'canería')).toEqual(['Cosido', 'Cañería'])
    expect(conTipoContenedor(['Cosido'], '   ')).toEqual(['Cosido'])
  })

  it('si ya existe, el documento usa el nombre de la lista', () => {
    expect(nombreEnLaLista(['Cosido', 'Carpeta'], 'carpeta')).toBe('Carpeta')
    expect(nombreEnLaLista(['Cosido'], '  Nuevo  tipo ')).toBe('Nuevo tipo')
    expect(estaEnLaLista(['Cosido'], 'COSIDO')).toBe(true)
  })

  it('el nombre no puede estar vacío, ser largo, llevar «;» ni ser «Otro…»', () => {
    expect(problemaDelTipoContenedor(' ')).toMatch(/Escribe el nombre/)
    expect(problemaDelTipoContenedor('x'.repeat(31))).toMatch(/hasta 30/)
    expect(problemaDelTipoContenedor('a;b')).toMatch(/punto y coma/)
    expect(problemaDelTipoContenedor('Otro…')).toMatch(/Otro…/)
    expect(problemaDelTipoContenedor('otro...')).toMatch(/Otro…/)
    expect(problemaDelTipoContenedor('Archivador')).toBeNull()
  })

  it('el formulario rechaza un tipo de contenedor que no sirve y acepta los viejos (Carpeta)', () => {
    const esquema = crearEsquema({ modo: 'borrador', descriptores: [], exigeMotivoDuplicado: false })
    const base = datosAValores({ datos: { gerenciaId: 'g-mant', tipoDocumentalId: 'td-contrato-sap' } as never, caja: null, tipoContenedorPorDefecto: 'Cosido', descriptores: [] })
    const errores = (tipoContenedor: string) => {
      const r = esquema.safeParse({ ...base, tipoContenedor })
      return r.success ? [] : r.error.issues.filter((i) => i.path[0] === 'tipoContenedor').map((i) => i.message)
    }
    expect(errores('a;b')).toHaveLength(1)
    expect(errores('Carpeta')).toEqual([])
  })

  it('el servicio lo agrega una sola vez y devuelve el nombre tal como quedó', async () => {
    const sv = nuevosServicios()
    const a = await sv.tiposContenedor.agregar('  Archivador ', MARCO)
    expect(a).toEqual({ lista: ['Cosido', 'Archivador'], nombre: 'Archivador' })
    const b = await sv.tiposContenedor.agregar('ARCHIVADOR', MARCO)
    expect(b).toEqual({ lista: ['Cosido', 'Archivador'], nombre: 'Archivador' })
    expect(await sv.tiposContenedor.listar()).toEqual(['Cosido', 'Archivador'])
    // Lo ve el resto del sistema: el formulario lee la lista de los catálogos comunes.
    expect((await sv.obtenerCatalogos()).configuracion.tiposContenedor).toEqual(['Cosido', 'Archivador'])
    await rechaza(sv.tiposContenedor.agregar('a;b', MARCO), 'datos_invalidos')
  })

  it('la cambian el Supervisor y el administrador', async () => {
    const sv = nuevosServicios()
    await sv.tiposContenedor.agregar('Archivador', FINAL)
    await sv.tiposContenedor.reemplazar('Cosido; Archivador; Otro', ADMIN)
    expect(await sv.tiposContenedor.listar()).toEqual(['Cosido', 'Archivador', 'Otro'])
  })
})

describe('editar la lista', () => {
  it('lee los valores separados por «;», sin vacíos ni repetidos', () => {
    expect(leerLaLista(' Cosido ; Carpeta;; carpeta ; Sobre ')).toEqual(['Cosido', 'Carpeta', 'Sobre'])
    expect(textoDeLaLista(['Cosido', 'Carpeta'])).toBe('Cosido; Carpeta')
    expect(leerLaLista('cosido; Carpeta')).toEqual(['Cosido', 'Carpeta'])
  })

  it('«Cosido» no se puede quitar', () => {
    expect(problemaDeLaListaDeContenedores(leerLaLista('Carpeta; Sobre'))).toMatch(/«Cosido» no se puede quitar/)
    expect(problemaDeLaListaDeContenedores(leerLaLista('Cosido; Carpeta'))).toBeNull()
    expect(problemaDeLaListaDeContenedores(leerLaLista('Cosido; Otro…'))).toMatch(/Otro…/)
  })

  it('el servicio guarda la lista editada y rechaza la que quita «Cosido»', async () => {
    const sv = nuevosServicios()
    expect(await sv.tiposContenedor.reemplazar('Cosido; Carpeta; Archivador', MARCO)).toEqual(['Cosido', 'Carpeta', 'Archivador'])
    await rechaza(sv.tiposContenedor.reemplazar('Carpeta', MARCO), 'datos_invalidos')
    expect(await sv.tiposContenedor.listar()).toEqual(['Cosido', 'Carpeta', 'Archivador'])
  })

  it('renombrar o quitar un valor no cambia ningún documento ya guardado', async () => {
    const sv = nuevosServicios()
    const antes = (await listarTodo(sv.documentos)).map((d) => [d.id, d.contenedor])
    await sv.tiposContenedor.reemplazar('Cosido; Carpetas', MARCO) // «Carpeta» y «Anillado» ya no están en la lista
    const despues = (await listarTodo(sv.documentos)).map((d) => [d.id, d.contenedor])
    expect(despues).toEqual(antes)
    expect(despues.some(([, c]) => String(c).startsWith('Carpeta '))).toBe(true)
    expect(despues.some(([, c]) => String(c).startsWith('Anillado '))).toBe(true)
  })

  it('los cambios sobreviven a una recarga sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = nuevosServicios(almacenamiento)
    await sv.tiposContenedor.agregar('Archivador', MARCO)
    const otra = nuevosServicios(almacenamiento)
    expect(await otra.tiposContenedor.listar()).toEqual(['Cosido', 'Archivador'])
    expect(Object.keys(JSON.parse(almacenamiento.contenido['archivo-digital.datos']!).tablas)).toEqual(['tiposContenedor'])
  })
})
