import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Pagina } from '@/modelo'
import { LimpiezaReal } from '@/servicios/limpieza/limpieza-real'
import { nombreArchivoPdf } from './busqueda'
import { imagenesDeLasPaginas } from './imagenesDelDocumento'

const pagina = (numero: number, extra: Partial<Pagina> = {}): Pagina => ({
  id: `d-1-p${numero}`,
  documentoId: 'd-1',
  numero,
  archivo: 'x.png',
  estadoLimpieza: 'limpia',
  motivoDuda: null,
  hashOriginal: `orig${numero}`,
  hashLimpia: `limpia${numero}`,
  ...extra,
})

const urlDe = (indice: number, hash: string | null) => `http://servicio/paginas/d-1/${indice}/actual?v=${hash}`

describe('imágenes de un documento en Búsqueda', () => {
  it('son las páginas limpias que dejó Digitalización, en orden', () => {
    const imagenes = imagenesDeLasPaginas([pagina(2), pagina(1), pagina(3)], urlDe)
    expect(imagenes.map((i) => i.numero)).toEqual([1, 2, 3])
    expect(imagenes[0]!.url).toBe('http://servicio/paginas/d-1/1/actual?v=limpia1')
  })

  it('una página corregida a mano muestra la corregida, no la limpia', () => {
    const [imagen] = imagenesDeLasPaginas([pagina(1, { estadoLimpieza: 'corregida', hashCorregida: 'corregida1' })], urlDe)
    expect(imagen!.url).toContain('v=corregida1')
  })

  it('usa el índice del escaneo, que no cambia al reordenar o eliminar páginas', () => {
    // La página que quedó en el lugar 1 es la 3.ª del escaneo.
    const [imagen] = imagenesDeLasPaginas([pagina(1, { indice: 3 })], urlDe)
    expect(imagen!.url).toBe('http://servicio/paginas/d-1/3/actual?v=limpia1')
  })

  it('las páginas eliminadas no se muestran ni se descargan', () => {
    const imagenes = imagenesDeLasPaginas([pagina(1), pagina(2, { eliminada: true }), pagina(3)], urlDe)
    expect(imagenes.map((i) => i.numero)).toEqual([1, 3])
  })

  it('un documento de ejemplo, sin escaneo, no tiene imágenes (y se descarga como ficha)', () => {
    const sinEscaneo = datos.paginas.filter((p) => p.documentoId === datos.documentos[0]!.id)
    expect(imagenesDeLasPaginas(sinEscaneo, urlDe)).toEqual([])
    expect(imagenesDeLasPaginas([], urlDe)).toEqual([])
  })

  it('usa la misma dirección que Digitalización y Calidad: el servicio de limpieza', () => {
    const limpieza = new LimpiezaReal({ url: 'http://127.0.0.1:8765' })
    const [imagen] = imagenesDeLasPaginas([pagina(1)], (indice, hash) => limpieza.urlImagen('d-1', indice, 'actual', hash))
    expect(imagen!.url).toBe(limpieza.urlImagen('d-1', 1, 'actual', 'limpia1'))
    expect(imagen!.url).toMatch(/^http:\/\/127\.0\.0\.1:8765\/paginas\/d-1\/1\/actual\?v=/)
  })

  it('el PDF se llama como el código de barras', () => {
    expect(nombreArchivoPdf({ codigoBarras: '014230104' })).toBe('014230104.pdf')
  })
})
