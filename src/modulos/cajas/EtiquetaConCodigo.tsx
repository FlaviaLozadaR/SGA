import JsBarcode from 'jsbarcode'
import { useEffect, useRef } from 'react'
import type { EtiquetaParaPdf } from '@/lib/pdf-de-etiquetas'

/** Así rotula el cliente todas sus etiquetas: solo el texto, sin logo. */
const MARCA_EN_LA_ETIQUETA = 'PETROBRAS'

export const pdfDeEtiqueta = (codigo: string): EtiquetaParaPdf => ({ cabecera: MARCA_EN_LA_ETIQUETA, codigo, lineas: [] })

/** Medidas de papel de uso real. */
export const TAMANOS = [
  { id: '70x35', etiqueta: 'Estándar · 70 × 35 mm', ancho: 70, alto: 35 },
  { id: '60x34', etiqueta: 'Documento o cosido · 60 × 34 mm', ancho: 60, alto: 34 },
  { id: '100x50', etiqueta: 'Caja · 100 × 50 mm', ancho: 100, alto: 50 },
] as const

/** Las etiquetas van una al lado de otra desde arriba. Sin margen de página, el navegador no agrega la fecha ni la dirección web. */
export const ESTILO_DE_IMPRESION =
  '@page { margin: 0; } .hoja-de-etiquetas { flex-wrap: wrap; justify-content: center; align-content: flex-start; gap: 4mm; padding: 10mm 5mm; box-decoration-break: clone; } .hoja-de-etiquetas > * { break-after: auto !important; break-inside: avoid; }'

/** Medidas del diseño de referencia, en milímetros: todo lo demás se escala a partir de ellas. */
const BASE_ANCHO_MM = 60
const BASE_ALTO_MM = 34

/**
 * La etiqueta, igual para documentos, cajas y cosidos: el nombre de la empresa, el código de barras y su número. El diseño
 * está pensado para 60 x 34 mm y se escala si el papel es de otra medida.
 */
export function EtiquetaConCodigo({ codigo, nombre, anchoMm, altoMm }: { codigo: string; /** Qué es, para los lectores de pantalla. */ nombre: string; anchoMm: number; altoMm: number }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, codigo, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      // Que las barras ocupen todo el ancho disponible y el alto que se les da, sea cual sea el tamaño.
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [codigo])

  return (
    <div
      className="flex flex-col justify-center overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.7) }}
      role="img"
      aria-label={nombre}
    >
      <p className="flex-none text-center font-bold leading-none tracking-[0.2em]" style={{ fontSize: pt(11) }}>
        {MARCA_EN_LA_ETIQUETA}
      </p>
      {/* Margen en blanco a los lados: los lectores lo necesitan para reconocer dónde empieza el código. */}
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(17), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(12) }}>
        {codigo}
      </p>
    </div>
  )
}
