import { describe, expect, it } from 'vitest'
import { pdfEsDelDocumento } from '@/modelo'

const documento = { codigoDocumento: 'DOC-ITE-0506', codigoBarras: '014230102' }

describe('el nombre del PDF es el código del documento', () => {
  it('acepta el código exacto, sin importar mayúsculas', () => {
    expect(pdfEsDelDocumento('DOC-ITE-0506.pdf', documento)).toBe(true)
    expect(pdfEsDelDocumento('doc-ite-0506.PDF', documento)).toBe(true)
  })

  it('rechaza cualquier otro nombre o formato', () => {
    for (const nombre of ['DOC-ITE-0507.pdf', 'DOC-ITE-0506 (1).pdf', 'escaneo.pdf', 'DOC-ITE-0506.docx', '014230102.pdf']) {
      expect(pdfEsDelDocumento(nombre, documento), nombre).toBe(false)
    }
  })
})
