import { describe, expect, it } from 'vitest'
import { filtrarDocumentos, type DocumentoElegible } from './SelectorDocumento'

const documentos: DocumentoElegible[] = [
  { id: 'd-1', codigoBarras: '014230208', titulo: 'Boletín de medición BM-9990', numeroPedido: '4560474628' },
  { id: 'd-2', codigoBarras: '014230209', titulo: 'Contrato de mantenimiento de líneas', numeroPedido: '4500123456' },
  { id: 'd-3', codigoBarras: '000114230', titulo: 'Factura sin pedido', numeroPedido: null },
]
const codigos = (consulta: string) => filtrarDocumentos(documentos, consulta).map((d) => d.codigoBarras)

describe('filtrarDocumentos', () => {
  it('sin texto devuelve todos', () => {
    expect(codigos('')).toHaveLength(3)
    expect(codigos('   ')).toHaveLength(3)
  })

  it('filtra por parte del código', () => {
    expect(codigos('42302')).toEqual(['014230208', '014230209'])
    expect(codigos('0209')).toEqual(['014230209'])
  })

  it('filtra por parte del título, sin tildes ni mayúsculas', () => {
    expect(codigos('boletin')).toEqual(['014230208'])
    expect(codigos('LÍNEAS')).toEqual(['014230209'])
  })

  it('filtra por parte del número de pedido', () => {
    expect(codigos('4560')).toEqual(['014230208'])
    expect(codigos('500123')).toEqual(['014230209'])
  })

  it('con varias palabras exige todas, en cualquier orden y de campos distintos', () => {
    expect(codigos('contrato 4500')).toEqual(['014230209'])
    expect(codigos('4500 contrato')).toEqual(['014230209'])
    expect(codigos('contrato 4560')).toEqual([])
  })

  it('un código completo pegado o escaneado va primero, aunque otros lo contengan', () => {
    // «014230208» está dentro de otros textos solo si coincide; aquí 000114230 contiene «14230».
    expect(codigos('014230208')).toEqual(['014230208'])
    expect(codigos(' 014230209 ')[0]).toBe('014230209')
  })

  it('un código completo tiene prioridad sobre coincidencias parciales', () => {
    const conParcial: DocumentoElegible[] = [
      { id: 'a', codigoBarras: '000000001', titulo: 'Anexo 014230208', numeroPedido: null },
      { id: 'b', codigoBarras: '014230208', titulo: 'Otro', numeroPedido: null },
    ]
    expect(filtrarDocumentos(conParcial, '014230208').map((d) => d.id)).toEqual(['b', 'a'])
  })

  it('devuelve vacío si nada coincide', () => {
    expect(codigos('zzz')).toEqual([])
  })

  it('no modifica la lista original', () => {
    const copia = [...documentos]
    filtrarDocumentos(documentos, '0')
    expect(documentos).toEqual(copia)
  })
})
