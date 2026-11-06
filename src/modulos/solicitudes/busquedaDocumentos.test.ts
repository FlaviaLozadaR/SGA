import { describe, expect, it } from 'vitest'
import { filtrarOpciones } from '@/components/comunes/SelectorConBuscador'
import { textoBusquedaDocumento } from './busquedaDocumentos'

interface Fila {
  codigoBarras: string
  titulo: string
  numeroPedido: string | null
  contenedor: string | null
  caja: string | null
}

const filas: Fila[] = [
  { codigoBarras: '014230104', titulo: 'Boletín de medición BM-2310', numeroPedido: '4500134410', contenedor: 'Sobre 01', caja: '023000541' },
  { codigoBarras: '014230105', titulo: 'Contrato de servicios', numeroPedido: '4500123789', contenedor: 'Carpeta 01', caja: '023000541' },
  { codigoBarras: '014230106', titulo: 'Informe de fiscalización', numeroPedido: null, contenedor: 'Anillado 02', caja: '013000642' },
  { codigoBarras: '014230107', titulo: 'Factura de proveedor', numeroPedido: '4500142963', contenedor: null, caja: null },
]
const buscar = (consulta: string) =>
  filtrarOpciones(filas, consulta, (f) => textoBusquedaDocumento(f, f.caja)).map((f) => f.codigoBarras)

describe('búsqueda de documentos de una solicitud', () => {
  it('sin texto trae todos', () => {
    expect(buscar('')).toHaveLength(4)
  })

  it('busca por código de barras, completo o parcial', () => {
    expect(buscar('014230105')).toEqual(['014230105'])
    expect(buscar('2301')).toHaveLength(4)
    expect(buscar('30106')).toEqual(['014230106'])
  })

  it('busca por título, sin tildes ni mayúsculas', () => {
    expect(buscar('BOLETIN')).toEqual(['014230104'])
    expect(buscar('fiscalizacion')).toEqual(['014230106'])
  })

  it('busca por número de pedido', () => {
    expect(buscar('4500123789')).toEqual(['014230105'])
    expect(buscar('45001')).toEqual(['014230104', '014230105', '014230107'])
  })

  it('busca por contenedor', () => {
    expect(buscar('carpeta')).toEqual(['014230105'])
    expect(buscar('anillado 02')).toEqual(['014230106'])
  })

  it('busca por número de caja', () => {
    expect(buscar('023000541')).toEqual(['014230104', '014230105'])
    expect(buscar('642')).toEqual(['014230106'])
  })

  it('con varias palabras exige todas, en cualquier orden y de campos distintos', () => {
    expect(buscar('sobre 023000541')).toEqual(['014230104'])
    expect(buscar('023000541 sobre')).toEqual(['014230104'])
    expect(buscar('contrato 4500123789 carpeta')).toEqual(['014230105'])
    expect(buscar('sobre carpeta')).toEqual([])
  })

  it('un documento sin pedido, contenedor o caja se encuentra igual por lo demás', () => {
    expect(buscar('factura')).toEqual(['014230107'])
    expect(buscar('undefined null')).toEqual([])
  })

  it('sin coincidencias devuelve vacío', () => {
    expect(buscar('zzz')).toEqual([])
  })
})
