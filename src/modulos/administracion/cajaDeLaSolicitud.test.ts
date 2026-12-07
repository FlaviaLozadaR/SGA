import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { cajasDeCadaEtapa, compartidoDeLaSolicitud, problemasDelFolio, type Actor, type DatosDocumento } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

describe('la caja, el contenedor y el folio son de la solicitud', () => {
  it('lo anotado al guardar un documento vale para todos los de su solicitud', async () => {
    const servicios = serviciosDePrueba(structuredClone(originales), null)
    const documentos = await listarTodo(servicios.documentos)
    const borrador = documentos.find((d) => d.estado === 'borrador' && documentos.filter((x) => x.solicitudId === d.solicitudId && x.estado !== 'anulado').length > 1)!
    const datos: DatosDocumento = { ...borrador, folio: '5', cajasPorEtapa: { trabajo: 'C-77' }, contenedoresPorEtapa: { trabajo: 'Cosido 09' } }
    await servicios.documentos.guardar(datos, SUPERVISOR, borrador.id)

    const todos = (await listarTodo(servicios.documentos, { filtros: { solicitudId: borrador.solicitudId } })).filter((d) => d.estado !== 'anulado' && d.estado !== 'publicado')
    expect(todos.length).toBeGreaterThan(1)
    for (const d of todos) {
      expect(d.folio, d.id).toBe('5')
      expect(d.cajasPorEtapa?.trabajo, d.id).toBe('C-77')
      expect(d.contenedoresPorEtapa?.trabajo, d.id).toBe('Cosido 09')
    }
    expect(compartidoDeLaSolicitud(todos)).toMatchObject({ folio: '5', cajas: { trabajo: { caja: 'C-77', contenedor: 'Cosido 09' } } })
  })

  it('el folio es un número entero mayor que cero', () => {
    expect(problemasDelFolio({ folio: '3' })).toEqual([])
    expect(problemasDelFolio({ folio: '' })[0]).toMatch(/cuántas hojas/)
  })
})

describe('cada etapa anota su propia caja', () => {
  it('la de una etapa no borra la de la anterior, y vale para todos los documentos', async () => {
    const servicios = serviciosDePrueba(structuredClone(originales), null)
    const documentos = await listarTodo(servicios.documentos)
    const borrador = documentos.find((d) => d.estado === 'borrador' && documentos.filter((x) => x.solicitudId === d.solicitudId && x.estado !== 'anulado').length > 1)!
    const guardar = (cambio: Partial<DatosDocumento>) => servicios.documentos.guardar({ ...borrador, ...cambio }, SUPERVISOR, borrador.id)
    await guardar({ cajasPorEtapa: { produccion: 'C-1', trabajo: 'C-1' }, contenedoresPorEtapa: { produccion: 'Cosido 01', trabajo: 'Cosido 01' } })
    await guardar({ cajasPorEtapa: { calidad: 'C-2', trabajo: 'C-2' }, contenedoresPorEtapa: { calidad: 'Cosido 05', trabajo: 'Cosido 05' } })

    const todos = (await listarTodo(servicios.documentos, { filtros: { solicitudId: borrador.solicitudId } })).filter((d) => d.estado !== 'anulado' && d.estado !== 'publicado')
    for (const d of todos) expect(d.cajasPorEtapa, d.id).toMatchObject({ produccion: 'C-1', calidad: 'C-2', trabajo: 'C-2' })
    expect(cajasDeCadaEtapa(todos)).toEqual({ produccion: { caja: 'C-1', contenedor: 'Cosido 01' }, calidad: { caja: 'C-2', contenedor: 'Cosido 05' } })
  })
})

describe('folio de una solicitud digital', () => {
  it('es la cantidad de sus documentos y lo pone el sistema al enviarla a Calidad', async () => {
    const copia = structuredClone(originales)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'en_proceso', formato: 'digital', cantidadDocumentos: 3 })
    const modelo = copia.documentos.find((d) => d.solicitudId === 's-405' && d.estado === 'por_digitalizar')!
    copia.documentos = copia.documentos.filter((d) => d.solicitudId !== 's-405')
    for (let i = 0; i < 3; i++) copia.documentos.push({ ...modelo, id: `d-dig-${i}`, codigoBarras: String(900000000 + i), codigoDocumento: null, estado: 'borrador', folio: null })
    const servicios = serviciosDePrueba(copia, null)
    await servicios.solicitudes.enviarACalidad('s-405', SUPERVISOR)
    const documentos = await listarTodo(servicios.documentos, { filtros: { solicitudId: 's-405' } })
    expect(documentos.map((d) => d.folio)).toEqual(['3', '3', '3'])
  })
})

describe('corregir a mano el folio de una digital', () => {
  it('vale lo escrito hasta que se vuelve al automático', async () => {
    const copia = structuredClone(originales)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'en_proceso', formato: 'digital', cantidadDocumentos: 3 })
    const servicios = serviciosDePrueba(copia, null)
    const folios = async () => new Set((await listarTodo(servicios.documentos, { filtros: { solicitudId: 's-405' } })).filter((d) => d.estado !== 'anulado').map((d) => d.folio))
    expect((await servicios.solicitudes.corregirFolio('s-405', '12', SUPERVISOR)).folioCorregido).toBe('12')
    expect(await folios()).toEqual(new Set(['12']))
    expect((await servicios.solicitudes.corregirFolio('s-405', null, SUPERVISOR)).folioCorregido).toBeNull()
    expect((await folios()).size).toBe(1)
    await expect(servicios.solicitudes.corregirFolio('s-405', 'abc', SUPERVISOR)).rejects.toThrow(/número entero/)
  })
})
