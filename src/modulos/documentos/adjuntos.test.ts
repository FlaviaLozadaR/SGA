import { describe, expect, it } from 'vitest'
import type { Documento } from '@/modelo'
import { adjuntosDelDocumento, codigoPadre, datosDelAdjunto, datosHeredadosDePadre, puedeAgregarAdjunto, tituloSugeridoDelAdjunto } from './adjuntos'

const doc = (id: string, overrides: Partial<Documento> = {}): Documento => ({
  id,
  codigoBarras: `01423${id.slice(-4)}`,
  solicitudId: 's-380',
  titulo: `Documento ${id}`,
  clase: null,
  tipoDocumentalId: 'td-bm',
  gerenciaId: 'g-sup',
  numeroPedido: null,
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: null,
  proveedorId: null,
  fechaInicio: null,
  fechaFinal: null,
  formato: 'fisico',
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  cantidadPaginas: 10,
  estado: 'publicado',
  nivelSeguridad: 'corporativa',
  cajaId: 'cx-380',
  contenedor: 'Sobre 01',
  loteId: null,
  gestorId: 'u-marco',
  fechaRegistro: '2026-10-08',
  documentoPadreId: null,
  valoresCampos: {},
  codigoDocumento: null,
  fechaDocumento: '2026-10-01',
  folio: null,
  observaciones: null,
  tema: null,
  motivoDuplicado: null,
  ...overrides,
})

const principal = doc('d-0041', { codigoBarras: '014230141' })
const adjunto1 = doc('d-0040', { codigoBarras: '014230140', documentoPadreId: 'd-0041' })
const adjunto2 = doc('d-0099', { codigoBarras: '014230199', documentoPadreId: 'd-0041' })
const otroDoc = doc('d-0050', { codigoBarras: '014230150' })
const todos = [principal, adjunto1, adjunto2, otroDoc]

describe('adjuntosDelDocumento', () => {
  it('devuelve solo los adjuntos directos del padre indicado', () => {
    const resultado = adjuntosDelDocumento(todos, 'd-0041')
    expect(resultado.map((d) => d.id).sort()).toEqual(['d-0040', 'd-0099'])
  })

  it('no incluye documentos sin padre ni adjuntos de otras ids', () => {
    expect(adjuntosDelDocumento(todos, 'd-0050')).toHaveLength(0)
  })

  it('devuelve lista vacía si ningún documento apunta a ese padre', () => {
    expect(adjuntosDelDocumento(todos, 'd-9999')).toEqual([])
  })
})

describe('codigoPadre', () => {
  it('devuelve el código de barras del documento principal', () => {
    expect(codigoPadre(adjunto1, todos)).toBe('014230141')
  })

  it('devuelve null si el documento no es un adjunto', () => {
    expect(codigoPadre(principal, todos)).toBeNull()
    expect(codigoPadre(otroDoc, todos)).toBeNull()
  })

  it('devuelve null si el padre no está en la lista', () => {
    const huerfano = doc('d-0010', { documentoPadreId: 'd-9999' })
    expect(codigoPadre(huerfano, todos)).toBeNull()
  })
})

describe('puedeAgregarAdjunto', () => {
  it('un documento raíz puede tener adjuntos', () => {
    expect(puedeAgregarAdjunto(principal)).toBe(true)
    expect(puedeAgregarAdjunto(otroDoc)).toBe(true)
  })

  it('un adjunto no puede tener otros adjuntos (máximo 1 nivel)', () => {
    expect(puedeAgregarAdjunto(adjunto1)).toBe(false)
    expect(puedeAgregarAdjunto(adjunto2)).toBe(false)
  })
})

describe('datosHeredadosDePadre', () => {
  it('hereda gerenciaId, cajaId, contenedor, nivelSeguridad y formato del padre', () => {
    const padre = doc('d-0041', {
      gerenciaId: 'g-prod',
      cajaId: 'cx-401',
      contenedor: 'Carpeta 02',
      nivelSeguridad: 'reservada',
      formato: 'digital',
    })
    const heredados = datosHeredadosDePadre(padre)
    expect(heredados).toEqual({
      gerenciaId: 'g-prod',
      cajaId: 'cx-401',
      contenedor: 'Carpeta 02',
      nivelSeguridad: 'reservada',
      formato: 'digital',
    })
  })

  it('si el padre no tiene caja ni contenedor, el adjunto también los hereda como null', () => {
    const padreSinCaja = doc('d-0041', { cajaId: null, contenedor: null })
    const heredados = datosHeredadosDePadre(padreSinCaja)
    expect(heredados.cajaId).toBeNull()
    expect(heredados.contenedor).toBeNull()
  })
})

describe('adjunto nuevo desde un archivo', () => {
  it('el título se propone con la primera línea con texto de la primera página', () => {
    expect(tituloSugeridoDelAdjunto([{ texto: '\n  \n BM-19  \nOtra línea' }, { texto: 'Segunda página' }], 'scan.pdf')).toBe('BM-19')
    expect(tituloSugeridoDelAdjunto([{ texto: 'x\n' + 'a'.repeat(120) }], 'scan.pdf')).toBe('a'.repeat(80))
  })

  it('prefiere la línea que nombra el documento a la de la empresa, y le suma el código de la hoja', () => {
    const hoja = 'ARCHIVO DE EJEMPLO S.A.\nBoletín de medición\nBoletín N° BM-6117\nDatos generales\nNúmero de pedido: 4560'
    expect(tituloSugeridoDelAdjunto([{ texto: hoja }], 'scan.jpg')).toBe('Boletín de medición BM-6117')
    expect(tituloSugeridoDelAdjunto([{ texto: 'ACME S.A.\nContrato de servicios CT-2026\nOtra línea' }], 'scan.jpg')).toBe('Contrato de servicios CT-2026')
  })

  it('sin texto leído, se propone el nombre del archivo sin extensión', () => {
    expect(tituloSugeridoDelAdjunto([], 'boletin_BM-20.jpg')).toBe('boletin BM 20')
    expect(tituloSugeridoDelAdjunto([{ texto: '   ' }], 'Contrato firmado.pdf')).toBe('Contrato firmado')
  })

  it('los datos del adjunto salen del principal, sin lo que identifica al documento', () => {
    const padre = doc('d-0001', { cajaId: 'c-1', contenedor: 'Cosido 03', codigoDocumento: 'OF-77', folio: '12', observaciones: 'nota', titulo: 'Principal' })
    const datos = datosDelAdjunto(padre, undefined, { titulo: '  BM-19 ', cantidadPaginas: 2 })
    expect(datos).toMatchObject({
      documentoPadreId: 'd-0001',
      solicitudId: padre.solicitudId,
      tipoDocumentalId: padre.tipoDocumentalId,
      gerenciaId: padre.gerenciaId,
      cajaId: 'c-1',
      contenedor: 'Cosido 03',
      titulo: 'BM-19',
      cantidadPaginas: 2,
      codigoDocumento: null,
      folio: null,
      observaciones: null,
      motivoDuplicado: null,
    })
    // El adjunto es un documento nuevo: no lleva el id ni el código de barras del principal.
    expect(datos).not.toHaveProperty('id')
    expect(datos).not.toHaveProperty('codigoBarras')
  })
})
