import { describe, expect, it } from 'vitest'
import type { PdfDelDocumento } from '@/modelo'
import { contenidosVisibles } from './visualizacion'

const pdf = { transcripcion: { paginas: ['Factura', 'Inspecciones Sucre'], origen: 'ocr' } } as PdfDelDocumento
const documentos = [
  { id: 'a', gerenciaId: 'g1', pdf },
  { id: 'b', gerenciaId: 'g2', pdf },
  { id: 'c', gerenciaId: 'g2', pdf: null },
]
const deEjemplo = { c: 'texto de ejemplo' }

describe('contenidosVisibles', () => {
  it('quien puede ver todo busca también en las transcripciones', () => {
    expect(contenidosVisibles(deEjemplo, documentos, null)).toEqual({ a: 'Factura\nInspecciones Sucre', b: 'Factura\nInspecciones Sucre', c: 'texto de ejemplo' })
  })

  it('sin «Ver imagen» en la gerencia no se busca en la transcripción', () => {
    expect(contenidosVisibles(deEjemplo, documentos, new Set(['g1']))).toEqual({ a: 'Factura\nInspecciones Sucre', c: 'texto de ejemplo' })
  })
})
