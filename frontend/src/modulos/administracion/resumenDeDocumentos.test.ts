import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento } from '@/modelo'
import { resumenDeDocumentos } from './operaciones'

const base = datos.documentos[0]!
const pdf = (paginas: number | null) => ({ nombre: 'a.pdf', tamano: 1, paginas, subidoPorId: 'u-marco', fecha: '2026-11-05T10:00:00' })
const documento = (id: string, cambios: Partial<Documento>): Documento => ({ ...base, id, pdf: null, ...cambios })

describe('las tarjetas de Seguimiento', () => {
  it('cuenta documentos y, por cada PDF, sus páginas como imágenes', () => {
    const dos = documento('a', { pdf: pdf(2) })
    expect(resumenDeDocumentos([dos, dos, documento('b', { pdf: pdf(3) }), documento('c', {}), documento('d', { pdf: pdf(null) }), null])).toEqual({
      documentos: 4,
      conPdf: 3,
      imagenes: 5,
      sinContar: 1,
    })
  })
})
