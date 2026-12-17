import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento } from '@/modelo'
import { destinoDelPdf } from './cargaDePdf'

const base = datos.documentos[0]!
const documento = (cambios: Partial<Documento>): Documento => ({ ...base, codigoDocumento: 'DOC-ITE-0506', estado: 'por_digitalizar', pdf: null, ...cambios })

describe('carga masiva de PDF desde Seguimiento', () => {
  it('enlaza el PDF con el documento de su mismo código', () => {
    expect(destinoDelPdf('DOC-ITE-0506.pdf', [documento({})])).toMatchObject({ documento: { codigoDocumento: 'DOC-ITE-0506' } })
  })

  it('rechaza el que no coincide, el que no está en Digitalización, el repetido y el que ya tiene PDF', () => {
    const motivo = (nombre: string, documentos: Documento[]) => (destinoDelPdf(nombre, documentos) as { motivo: string }).motivo
    expect(motivo('escaneo.pdf', [documento({})])).toMatch(/ningún documento/)
    expect(motivo('DOC-ITE-0506.pdf', [documento({ estado: 'borrador' })])).toMatch(/no está en Digitalización/)
    expect(motivo('DOC-ITE-0506.pdf', [documento({}), documento({ id: 'otro' })])).toMatch(/más de un documento/)
    const conPdf = documento({ pdf: { nombre: 'a.pdf', tamano: 1, paginas: 1, subidoPorId: 'u-marco', fecha: '2026-11-05T10:00:00' } })
    expect(motivo('DOC-ITE-0506.pdf', [conPdf])).toMatch(/ya tiene PDF/)
  })
})
