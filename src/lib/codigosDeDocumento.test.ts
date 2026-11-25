import { describe, expect, it } from 'vitest'
import { siglaDelTipo, siguienteCodigoDeDocumento } from './tiposDocumentales'

describe('código del documento (DOC-AAA-0000)', () => {
  it('cada Tipo documental tiene sus tres letras', () => {
    expect(siglaDelTipo({ nombre: 'Administración Tributaria', grupo: 'Administración Tributaria', subtipo: 'Estados Financieros' })).toBe('ATR')
    expect(siglaDelTipo({ nombre: 'Proceso de Contratación › Cartas', grupo: 'Proceso de Contratación', subtipo: 'Cartas' })).toBe('PRC')
    expect(siglaDelTipo({ nombre: 'Correspondencia', grupo: 'Correspondencia', subtipo: 'Correspondencia' })).toBe('COR')
  })

  it('un tipo creado a mano usa las tres primeras letras de su nombre', () => {
    expect(siglaDelTipo({ nombre: 'Planos nuevos' })).toBe('PLA')
  })

  it('el siguiente código sigue al mayor de su sigla, y empieza en 0001', () => {
    expect(siguienteCodigoDeDocumento('ATR', [])).toBe('DOC-ATR-0001')
    expect(siguienteCodigoDeDocumento('ATR', ['DOC-ATR-0915', 'DOC-PRC-1200', null, 'BM-REF-0001', 'DOC-ATR-0101'])).toBe('DOC-ATR-0916')
  })
})

describe('documentos guardados antes de tener código', () => {
  it('lo reciben al cargar, sin restablecer los datos', async () => {
    const { datos } = await import('@/datos')
    const { crearServiciosMock } = await import('@/servicios/mock')
    const { CLAVE_ALMACEN_DATOS, VERSION_DATOS } = await import('@/servicios/mock/almacen')
    const { memoria } = await import('@/servicios/mock/pruebas')
    const { OcrSimulado } = await import('@/servicios/ocr/ocr-simulado')
    const { listarTodo } = await import('@/servicios')
    const sinCodigo = structuredClone(datos.documentos).map((d) => ({ ...d, codigoDocumento: null }))
    const almacenamiento = memoria({ [CLAVE_ALMACEN_DATOS]: JSON.stringify({ version: VERSION_DATOS, tablas: { documentos: sinCodigo } }) })
    const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), structuredClone(datos), { almacenamiento, ahora: () => '2026-11-05T10:30:00' })
    const documentos = await listarTodo(servicios.documentos)
    for (const documento of documentos.filter((d) => !d.documentoPadreId)) expect(documento.codigoDocumento, documento.id).toMatch(/^DOC-[A-Z]{3}-\d{4}$/)
    expect(new Set(documentos.map((d) => d.codigoDocumento).filter(Boolean)).size).toBe(documentos.filter((d) => d.codigoDocumento).length)
  })
})
