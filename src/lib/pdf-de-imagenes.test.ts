import { describe, expect, it } from 'vitest'
import { crearPdfDeJpegs } from './pdf-de-imagenes'

const latin1 = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes)
// Un JPEG mínimo de mentira: al PDF le da igual qué hay dentro, solo lo copia.
const jpeg = (largo: number) => Uint8Array.from({ length: largo }, (_, i) => (i === 0 ? 0xff : i === 1 ? 0xd8 : i % 251))

describe('PDF con las páginas de un documento', () => {
  const pdf = crearPdfDeJpegs([
    { jpeg: jpeg(300), ancho: 800, alto: 1100 },
    { jpeg: jpeg(120), ancho: 800, alto: 1000 },
  ])
  const texto = latin1(pdf)

  it('es un PDF: empieza y termina como corresponde', () => {
    expect(texto.startsWith('%PDF-1.4')).toBe(true)
    expect(texto.trimEnd().endsWith('%%EOF')).toBe(true)
  })

  it('tiene una página por imagen, con el alto según su proporción', () => {
    expect(texto).toContain('/Count 2')
    expect((texto.match(/\/Type \/Page /g) ?? []).length).toBe(2)
    expect(texto).toContain('/MediaBox [0 0 595 818]') // 595 × 1100 / 800
    expect(texto).toContain('/MediaBox [0 0 595 744]') // 595 × 1000 / 800
  })

  it('guarda cada imagen tal cual, con su largo', () => {
    expect(texto).toContain('/Width 800 /Height 1100')
    expect(texto).toContain('/Filter /DCTDecode /Length 300')
    expect(texto).toContain('/Filter /DCTDecode /Length 120')
  })

  it('la tabla de referencias apunta bien a cada objeto', () => {
    const inicioTabla = Number(/startxref\n(\d+)/.exec(texto)![1])
    expect(texto.slice(inicioTabla, inicioTabla + 4)).toBe('xref')
    const entradas = [...texto.slice(inicioTabla).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]))
    expect(entradas).toHaveLength(8) // catálogo + páginas + 3 objetos por página
    entradas.forEach((posicion, i) => expect(texto.slice(posicion, posicion + `${i + 1} 0 obj`.length), `objeto ${i + 1}`).toBe(`${i + 1} 0 obj`))
  })

  it('sin páginas no hay PDF', () => {
    expect(() => crearPdfDeJpegs([])).toThrow(/al menos una página/)
  })
})
