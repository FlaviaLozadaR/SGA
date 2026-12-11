/**
 * Arma el PDF de las etiquetas, sin librerías aparte de la del código de barras: una etiqueta por página, del tamaño del
 * papel, con las barras y el texto dibujados (no es una foto, así que sale nítido). Todo ocurre en el computador.
 */
import JsBarcode from 'jsbarcode'

export interface EtiquetaParaPdf {
  /** Primera línea, en mayúsculas. */
  cabecera: string
  /** Lo que va en las barras y debajo de ellas. */
  codigo: string
  /** Líneas de abajo, de la más importante a la menos (caja y contenedor, título…). */
  lineas: readonly string[]
}

const PUNTOS_POR_MM = 72 / 25.4
/** Medidas del diseño de referencia, las mismas que usa la etiqueta en pantalla. */
const BASE_ANCHO_MM = 60
const BASE_ALTO_MM = 34
/** En Courier todas las letras miden lo mismo: 0,6 del tamaño. */
const ANCHO_DE_LETRA = 0.6

const FUERA_DE_LATIN1: Record<string, number> = { '–': 0x96, '—': 0x97, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94 }

/** Un texto como cadena de PDF en ASCII: tildes y eñes van escritas en octal. */
function cadenaPdf(texto: string): string {
  let salida = ''
  for (const letra of texto) {
    const codigo = letra.codePointAt(0) as number
    const byte = codigo >= 32 && codigo <= 126 ? codigo : codigo >= 160 && codigo <= 255 ? codigo : (FUERA_DE_LATIN1[letra] ?? 63)
    if (byte > 126) salida += `\\${byte.toString(8).padStart(3, '0')}`
    else salida += letra === '(' || letra === ')' || letra === '\\' ? `\\${letra}` : String.fromCharCode(byte)
  }
  return `(${salida})`
}

/** Las barras de un código: una cadena de «1» (barra) y «0» (espacio). */
function barrasDe(codigo: string): string {
  const resultado: { encodings?: { data: string }[] } = {}
  JsBarcode(resultado, codigo, { format: 'CODE128' })
  return (resultado.encodings ?? []).map((e) => e.data).join('')
}

const n = (valor: number) => Number(valor.toFixed(3)).toString()

function dibujar(etiqueta: EtiquetaParaPdf, ancho: number, alto: number, escala: number): string {
  const margen = 1.5 * escala * PUNTOS_POR_MM
  const separacion = 0.7 * escala * PUNTOS_POR_MM
  const partes: string[] = []
  // Sin líneas debajo del número, las barras van más altas y el conjunto queda centrado.
  const sola = etiqueta.lineas.length === 0
  const altoBarras = (sola ? 17 : 13) * escala * PUNTOS_POR_MM
  const tamanoCabecera = sola ? 11 : 7
  const tamanoCodigo = sola ? 12 : 11
  const sobra = sola ? Math.max(0, alto - 2 * margen - (tamanoCabecera + tamanoCodigo) * escala - altoBarras - 2 * separacion) : 0
  let arriba = alto - margen - sobra / 2

  const escribir = (texto: string, tamano: number, negrita: boolean) => {
    const cuerpo = tamano * escala
    if (arriba - cuerpo < margen * 0.5) return // lo que no entra abajo no se dibuja
    const caben = Math.floor((ancho - 2 * margen) / (cuerpo * ANCHO_DE_LETRA))
    const visible = texto.length > caben ? `${texto.slice(0, Math.max(0, caben - 3))}...` : texto
    const x = (ancho - visible.length * cuerpo * ANCHO_DE_LETRA) / 2
    arriba -= cuerpo
    partes.push(`BT /${negrita ? 'F2' : 'F1'} ${n(cuerpo)} Tf ${n(x)} ${n(arriba + cuerpo * 0.18)} Td ${cadenaPdf(visible)} Tj ET`)
    arriba -= separacion
  }

  escribir(etiqueta.cabecera.toUpperCase(), tamanoCabecera, true)

  const barras = barrasDe(etiqueta.codigo)
  // Blanco a los lados: los lectores lo necesitan para reconocer dónde empieza el código.
  const lado = margen + 3 * escala * PUNTOS_POR_MM
  const modulo = (ancho - 2 * lado) / barras.length
  arriba -= altoBarras
  for (const tramo of barras.matchAll(/1+/g)) {
    partes.push(`${n(lado + tramo.index * modulo)} ${n(arriba)} ${n(tramo[0].length * modulo)} ${n(altoBarras)} re f`)
  }
  arriba -= separacion

  escribir(etiqueta.codigo, tamanoCodigo, true)
  etiqueta.lineas.forEach((linea, i) => {
    if (linea) escribir(linea, i === 0 ? 7 : 6, false)
  })
  return partes.join('\n')
}

export function crearPdfDeEtiquetas(etiquetas: readonly EtiquetaParaPdf[], anchoMm: number, altoMm: number): Uint8Array {
  if (etiquetas.length === 0) throw new Error('Elige al menos una etiqueta.')
  const ancho = anchoMm * PUNTOS_POR_MM
  const alto = altoMm * PUNTOS_POR_MM
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)

  // Objetos: 1 = catálogo, 2 = lista de páginas, 3 y 4 = letras; luego, por cada etiqueta, su página y su contenido.
  const idPagina = (i: number) => 5 + i * 2
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${etiquetas.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] /Count ${etiquetas.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
  ]
  etiquetas.forEach((etiqueta, i) => {
    const contenido = dibujar(etiqueta, ancho, alto, escala)
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(ancho)} ${n(alto)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idPagina(i) + 1} 0 R >>`)
    objetos.push(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`)
  })

  // Todo el archivo es ASCII, así que la posición de cada objeto es su número de letra.
  let pdf = '%PDF-1.4\n'
  const posiciones = objetos.map((cuerpo, i) => {
    const posicion = pdf.length
    pdf += `${i + 1} 0 obj\n${cuerpo}\nendobj\n`
    return posicion
  })
  const inicioTabla = pdf.length
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
  pdf += posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioTabla}\n%%EOF\n`
  return new TextEncoder().encode(pdf)
}
