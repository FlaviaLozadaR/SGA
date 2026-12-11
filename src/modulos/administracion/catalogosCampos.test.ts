import { describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import { vistaDeCampos } from '@/modelo/reglas/usoDeCampos'
import { CATALOGOS_DE_CAMPOS, type CampoAdministrado } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import {
  consultarCampos,
  motivoNoSePuedeCambiarElTipo,
  motivoNoSePuedeEliminar,
  opcionesValidas,
  problemaDeLaLista,
  problemaDelNombre,
  problemasDelCampo,
  textoDeRango,
} from '@/modelo/reglas/catalogosCampos'

const ADMIN = { usuarioId: 'u-admin', rol: 'administrador' as const }
const PRODUCCION = { usuarioId: 'u-daniela', rol: 'auxiliar' as const }

const clonar = (): DatosEjemplo => JSON.parse(JSON.stringify(originales)) as DatosEjemplo
const campos = vistaDeCampos(originales.campos, originales.catalogos, originales.tiposDocumentales, originales.documentos)
const campo = (catalogo: string, nombre: string) => campos.find((c) => c.catalogo === catalogo && c.nombre === nombre) as CampoAdministrado

describe('datos de ejemplo de campos', () => {
  it('hay más de cien, con catálogos válidos y ids únicos', () => {
    expect(campos.length).toBeGreaterThan(100)
    expect(campos.every((c) => (CATALOGOS_DE_CAMPOS as readonly string[]).includes(c.catalogo))).toBe(true)
    expect(new Set(campos.map((c) => c.id)).size).toBe(campos.length)
  })
  it('solo las listas tienen opciones, y hay campos sin uso para probar el borrado', () => {
    expect(campos.every((c) => (c.tipoDato === 'L') === Boolean(c.opciones?.length))).toBe(true)
    expect(campos.filter((c) => c.tiposQueLoUsan === 0 && c.documentos === 0).length).toBeGreaterThan(0)
  })
})

describe('validaciones', () => {
  it('el nombre es obligatorio', () => {
    expect(problemaDelNombre('   ', 'Actas', campos)).toMatch(/nombre/i)
  })
  it('no se repite dentro del mismo catálogo (sin distinguir mayúsculas ni tildes)', () => {
    expect(problemaDelNombre('area', 'Actas', campos)).toMatch(/Ya existe/)
    expect(problemaDelNombre('almacen', 'Almacenes', campos)).toMatch(/Ya existe/)
  })
  it('sí se puede repetir en otro catálogo', () => {
    expect(problemaDelNombre('Area', 'Almacenes', campos)).toBeNull()
  })
  it('al editar, un campo no choca consigo mismo', () => {
    const area = campo('Actas', 'Area')
    expect(problemaDelNombre('Area', 'Actas', campos, area.id)).toBeNull()
  })
  it('una lista necesita al menos una opción, sin vacías ni repetidas', () => {
    expect(problemaDeLaLista('')).toMatch(/al menos una/)
    expect(problemaDeLaLista(' ; ')).toMatch(/vacía|al menos/)
    expect(problemaDeLaLista('A;;B')).toMatch(/vacía/)
    expect(problemaDeLaLista('Rojo; rojo')).toMatch(/repetida/)
    expect(problemaDeLaLista('Rojo; Verde')).toBeNull()
  })
  it('un punto y coma al final no es una opción vacía', () => {
    expect(problemaDeLaLista('Rojo; Verde;')).toBeNull()
    expect(opcionesValidas('Rojo; Verde;')).toEqual(['Rojo', 'Verde'])
  })
  it('la lista solo se exige si el tipo es L', () => {
    expect(problemasDelCampo({ catalogo: 'Actas', nombre: 'Nuevo', tipoDato: 'T', lista: '' }, campos)).toEqual({})
    expect(problemasDelCampo({ catalogo: 'Actas', nombre: 'Nuevo', tipoDato: 'L', lista: '' }, campos).lista).toBeDefined()
  })
  it('el catálogo debe ser uno de la lista', () => {
    expect(problemasDelCampo({ catalogo: '', nombre: 'Nuevo', tipoDato: 'T', lista: '' }, campos).catalogo).toBeDefined()
  })
})

describe('borrado y cambio de tipo', () => {
  it('solo se elimina un campo sin tipos ni documentos', () => {
    expect(motivoNoSePuedeEliminar({ tiposQueLoUsan: 0, documentos: 0 })).toBeNull()
    expect(motivoNoSePuedeEliminar({ tiposQueLoUsan: 1, documentos: 0 })).toMatch(/en uso/)
    expect(motivoNoSePuedeEliminar({ tiposQueLoUsan: 0, documentos: 3 })).toMatch(/3 documentos/)
  })
  it('un campo con documentos no cambia de tipo; sin documentos sí', () => {
    expect(motivoNoSePuedeCambiarElTipo({ tipoDato: 'T', documentos: 5 }, 'N')).toMatch(/No se puede cambiar/)
    expect(motivoNoSePuedeCambiarElTipo({ tipoDato: 'T', documentos: 5 }, 'T')).toBeNull()
    expect(motivoNoSePuedeCambiarElTipo({ tipoDato: 'T', documentos: 0 }, 'N')).toBeNull()
  })
})

describe('tabla: filtro, búsqueda, orden y páginas', () => {
  it('filtra por catálogo', () => {
    const r = consultarCampos(campos, { catalogo: 'Actas', porPagina: 100 })
    expect(r.total).toBe(campos.filter((c) => c.catalogo === 'Actas').length)
    expect(r.filas.every((c) => c.catalogo === 'Actas')).toBe(true)
  })
  it('busca sin distinguir tildes ni mayúsculas, también en las opciones', () => {
    expect(consultarCampos(campos, { texto: 'ORDEN DEL DIA' }).filas.map((c) => c.nombre)).toEqual(['Orden del día'])
    expect(consultarCampos(campos, { texto: 'yacuiba' }).filas.map((c) => c.nombre)).toEqual(['Municipio'])
  })
  it('búsqueda y filtro se combinan', () => {
    const r = consultarCampos(campos, { texto: 'matricula', catalogo: 'CSMS Salud' })
    expect(r.total).toBe(1)
  })
  it('sin coincidencias: 0 registros y un solo página', () => {
    const r = consultarCampos(campos, { texto: 'zzzz' })
    expect(r).toMatchObject({ total: 0, desde: 0, hasta: 0, totalPaginas: 1, pagina: 1 })
    expect(textoDeRango(r)).toBe('Mostrando 0 registros')
  })
  it('ordena por columna en los dos sentidos', () => {
    const asc = consultarCampos(campos, { orden: { columna: 'documentos', direccion: 'asc' }, porPagina: 500 }).filas.map((c) => c.documentos)
    const desc = consultarCampos(campos, { orden: { columna: 'documentos', direccion: 'desc' }, porPagina: 500 }).filas.map((c) => c.documentos)
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    expect(desc).toEqual([...asc].reverse())
  })
  it('pagina: 10 por página, rangos y textos', () => {
    const p1 = consultarCampos(campos, { porPagina: 10, pagina: 1 })
    expect(p1.filas).toHaveLength(10)
    expect(textoDeRango(p1)).toBe(`Mostrando 1 al 10 de ${campos.length} registros`)
    const ultima = consultarCampos(campos, { porPagina: 10, pagina: 99 })
    expect(ultima.pagina).toBe(ultima.totalPaginas)
    expect(ultima.hasta).toBe(campos.length)
    expect(textoDeRango(ultima)).toBe(`Mostrando ${ultima.desde} al ${campos.length} de ${campos.length} registros`)
  })
  it('las páginas no repiten ni pierden campos', () => {
    const paginas = [1, 2, 3, 4, 5].map((pagina) => consultarCampos(campos, { porPagina: 25, pagina }))
    const ids = paginas.flatMap((r) => r.filas).map((c) => c.id)
    expect(new Set(ids).size).toBe(campos.length)
  })
  it('singular cuando hay un solo registro', () => {
    expect(textoDeRango({ desde: 1, hasta: 1, total: 1 })).toBe('Mostrando 1 al 1 de 1 registro')
  })
})

describe('servicio de campos administrados', () => {
  it('crea un campo sin uso y lo guarda', async () => {
    const sv = serviciosDePrueba(clonar())
    const nuevo = await sv.camposAdministrados.crear({ catalogo: 'Viajes', nombre: ' Aerolínea ', tipoDato: 'L', lista: 'LATAM; BoA;' }, ADMIN)
    expect(nuevo).toMatchObject({ nombre: 'Aerolínea', opciones: ['LATAM', 'BoA'], tiposQueLoUsan: 0, documentos: 0 })
    expect((await listarTodo(sv.camposAdministrados)).some((c) => c.id === nuevo.id)).toBe(true)
  })
  it('rechaza un nombre repetido en el mismo catálogo', async () => {
    const sv = serviciosDePrueba(clonar())
    await expect(sv.camposAdministrados.crear({ catalogo: 'Actas', nombre: 'area', tipoDato: 'T', lista: '' }, ADMIN)).rejects.toBeInstanceOf(ErrorServicio)
  })
  it('solo el administrador cambia campos', async () => {
    const sv = serviciosDePrueba(clonar())
    const area = campo('Actas', 'Area')
    await expect(sv.camposAdministrados.crear({ catalogo: 'Actas', nombre: 'X', tipoDato: 'T', lista: '' }, PRODUCCION)).rejects.toThrow(/administrador/)
    await expect(sv.camposAdministrados.actualizarLista(area.id, 'A; B', PRODUCCION)).rejects.toThrow(/administrador/)
    await expect(sv.camposAdministrados.eliminar(campo('Actas', 'Participantes').id, PRODUCCION)).rejects.toThrow(/administrador/)
  })
  it('elimina solo un campo sin uso', async () => {
    const sv = serviciosDePrueba(clonar())
    const libre = campo('Actas', 'Participantes')
    await sv.camposAdministrados.eliminar(libre.id, ADMIN)
    expect((await listarTodo(sv.camposAdministrados)).some((c) => c.id === libre.id)).toBe(false)
    await expect(sv.camposAdministrados.eliminar(campo('Registro de Proveedores', 'Código de Proveedor').id, ADMIN)).rejects.toThrow(/en uso/)
    // Si solo lo usa un tipo documental (sin documentos) tampoco se elimina.
    const soloEnTipos = campos.find((c) => c.tiposQueLoUsan > 0 && c.documentos === 0)
    expect(soloEnTipos).toBeDefined()
    await expect(sv.camposAdministrados.eliminar((soloEnTipos as CampoAdministrado).id, ADMIN)).rejects.toThrow(/en uso/)
  })
  it('edita la lista y valida las opciones', async () => {
    const sv = serviciosDePrueba(clonar())
    const area = campo('Actas', 'Area')
    const editado = await sv.camposAdministrados.actualizarLista(area.id, 'Uno; Dos; Tres', ADMIN)
    expect(editado.opciones).toEqual(['Uno', 'Dos', 'Tres'])
    await expect(sv.camposAdministrados.actualizarLista(area.id, 'Uno; uno', ADMIN)).rejects.toThrow(/repetida/)
    await expect(sv.camposAdministrados.actualizarLista(area.id, '', ADMIN)).rejects.toThrow(/al menos una/)
    await expect(sv.camposAdministrados.actualizarLista(campo('Actas', 'Comunidad').id, 'A', ADMIN)).rejects.toThrow(/tipo lista/)
  })
  it('cambia el nombre y, sin documentos, el tipo; con documentos, no', async () => {
    const sv = serviciosDePrueba(clonar())
    const libre = campo('Actas', 'Participantes')
    const cambiado = await sv.camposAdministrados.actualizar(libre.id, { nombre: 'Asistentes', tipoDato: 'N' }, ADMIN)
    expect(cambiado).toMatchObject({ nombre: 'Asistentes', tipoDato: 'N' })
    const enUso = campo('Contrato', 'Objeto')
    await expect(sv.camposAdministrados.actualizar(enUso.id, { nombre: enUso.nombre, tipoDato: 'N' }, ADMIN)).rejects.toThrow(/No se puede cambiar el tipo/)
    // El nombre sí se puede cambiar aunque esté en uso.
    expect((await sv.camposAdministrados.actualizar(enUso.id, { nombre: 'Objeto 2', tipoDato: 'T' }, ADMIN)).nombre).toBe('Objeto 2')
  })
  it('al pasar a lista pide opciones; al salir de lista las quita', async () => {
    const sv = serviciosDePrueba(clonar())
    const libre = campo('Actas', 'Participantes')
    await expect(sv.camposAdministrados.actualizar(libre.id, { nombre: libre.nombre, tipoDato: 'L', lista: '' }, ADMIN)).rejects.toThrow(/al menos una/)
    const lista = await sv.camposAdministrados.actualizar(libre.id, { nombre: libre.nombre, tipoDato: 'L', lista: 'A; B' }, ADMIN)
    expect(lista.opciones).toEqual(['A', 'B'])
    const texto = await sv.camposAdministrados.actualizar(libre.id, { nombre: libre.nombre, tipoDato: 'T' }, ADMIN)
    expect(texto.opciones).toBeUndefined()
  })
})

describe('persistencia', () => {
  it('los cambios sobreviven a recargar sin cambiar la versión de los datos', async () => {
    const almacenamiento = memoria()
    const sv = serviciosDePrueba(clonar(), almacenamiento)
    const nuevo = await sv.camposAdministrados.crear({ catalogo: 'Viajes', nombre: 'Hotel', tipoDato: 'T', lista: '' }, ADMIN)
    await sv.camposAdministrados.eliminar(campo('Actas', 'Participantes').id, ADMIN)

    const guardado = JSON.parse(almacenamiento.contenido['archivo-digital.datos'] as string) as { version: number }
    expect(guardado.version).toBe(VERSION_DATOS)
    expect(VERSION_DATOS).toBe(6)

    const recargado = serviciosDePrueba(clonar(), almacenamiento)
    const lista = await listarTodo(recargado.camposAdministrados)
    expect(lista.some((c) => c.id === nuevo.id)).toBe(true)
    expect(lista.some((c) => c.nombre === 'Participantes' && c.catalogo === 'Actas')).toBe(false)
  })

  it('un campo fijado va primero aunque el orden lo pondría después, y el resto sigue en su orden', () => {
    const campos = [
      { id: 'a', catalogoId: 'c1', catalogo: 'Actas', nombre: 'Area', tipoDato: 'T', tiposQueLoUsan: 0, documentos: 0 },
      { id: 'b', catalogoId: 'c2', catalogo: 'Bases', nombre: 'Base', tipoDato: 'T', tiposQueLoUsan: 0, documentos: 0 },
      { id: 'c', catalogoId: 'c3', catalogo: 'Capacitaciones', nombre: 'ac', tipoDato: 'T', tiposQueLoUsan: 0, documentos: 0 },
    ] as const
    const sinFijar = consultarCampos(campos as never, {})
    expect(sinFijar.filas.map((c) => c.id)).toEqual(['a', 'b', 'c'])
    const fijado = consultarCampos(campos as never, { fijarPrimero: 'c' })
    expect(fijado.filas.map((c) => c.id)).toEqual(['c', 'a', 'b'])
    // Con páginas chicas, el fijado queda en la primera.
    expect(consultarCampos(campos as never, { fijarPrimero: 'c', porPagina: 1 }).filas.map((c) => c.id)).toEqual(['c'])
    // Un id que no existe no cambia nada.
    expect(consultarCampos(campos as never, { fijarPrimero: 'zzz' }).filas.map((c) => c.id)).toEqual(['a', 'b', 'c'])
  })
})
