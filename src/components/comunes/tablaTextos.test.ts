import { describe, expect, it } from 'vitest'
import { mensajeSinResultados, textoConteo, UNIDAD_ELEMENTOS, type UnidadTabla } from './tablaTextos'

const documentos: UnidadTabla = { singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }

describe('textoConteo', () => {
  it('sin filtros dice solo el total', () => {
    expect(textoConteo(12, 12, documentos, false)).toBe('12 documentos')
    expect(textoConteo(1, 1, documentos, false)).toBe('1 documento')
  })

  it('con búsqueda o filtro dice «X de N»', () => {
    expect(textoConteo(12, 5, documentos, true)).toBe('5 de 12 documentos')
    expect(textoConteo(12, 0, documentos, true)).toBe('0 de 12 documentos')
    expect(textoConteo(1, 1, documentos, true)).toBe('1 de 1 documento')
  })

  it('por defecto habla de elementos', () => {
    expect(textoConteo(3, 2, UNIDAD_ELEMENTOS, true)).toBe('2 de 3 elementos')
  })
})

describe('mensajeSinResultados', () => {
  const base = { unidad: documentos, mensajeVacio: 'Sin documentos.' }

  it('sin búsqueda ni filtro, la tabla está vacía y se dice el mensaje de siempre', () => {
    expect(mensajeSinResultados({ ...base, consulta: '', filtro: '' })).toBe('Sin documentos.')
    expect(mensajeSinResultados({ ...base, consulta: '   ', filtro: '' })).toBe('Sin documentos.')
  })

  it('con búsqueda, nombra lo escrito y dice qué probar', () => {
    expect(mensajeSinResultados({ ...base, consulta: ' sobre 99 ', filtro: '' })).toBe(
      'Ningún documento coincide con «sobre 99». Prueba con otras palabras o quita los filtros.',
    )
  })

  it('con filtro de estado, nombra el estado', () => {
    expect(mensajeSinResultados({ ...base, consulta: '', filtro: 'Publicado' })).toBe(
      'Ningún documento tiene el estado «Publicado». Prueba con otras palabras o quita los filtros.',
    )
  })

  it('con las dos cosas, nombra las dos', () => {
    expect(mensajeSinResultados({ ...base, consulta: 'carpeta', filtro: 'Publicado' })).toBe(
      'Ningún documento coincide con «carpeta» en el estado «Publicado». Prueba con otras palabras o quita los filtros.',
    )
  })
})
