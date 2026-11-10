import { normalizarTexto } from '@/lib/texto'
import { hesDelDocumento, type Documento, type TipoDocumental } from '@/modelo'

export type TipoColumna = 'numeroPedido' | 'caja'

export interface ColumnaDetectada {
  indice: number
  tipo: TipoColumna
}

export interface FilaBusqueda {
  clave: string
  documentos: Documento[]
}

const CABECERAS_PEDIDO = ['pedido', 'nro pedido', 'num pedido', 'numero de pedido', 'purchase order', 'po number', 'orden de servicio', 'ges']
const CABECERAS_CAJA = ['caja', 'nro caja', 'num caja', 'numero de caja', 'codigo de caja']

/** Detecta qué columna usar y de qué tipo, revisando cabeceras y luego el patrón de los valores. */
export function detectarColumna(filas: string[][]): ColumnaDetectada | null {
  if (filas.length === 0) return null
  const cabecera = (filas[0] ?? []).map((c) => normalizarTexto(c))

  for (let i = 0; i < cabecera.length; i++) {
    const texto = cabecera[i] ?? ''
    if (CABECERAS_PEDIDO.some((c) => texto.includes(normalizarTexto(c)))) return { indice: i, tipo: 'numeroPedido' }
    if (CABECERAS_CAJA.some((c) => texto.includes(normalizarTexto(c)))) return { indice: i, tipo: 'caja' }
  }

  // Sin cabecera reconocida: heurística por los primeros valores de la columna 0.
  const muestra = filas.slice(0, 6).map((f) => (f[0] ?? '').trim())
  if (muestra.some((v) => /^45\d{8}$/.test(v))) return { indice: 0, tipo: 'numeroPedido' }
  if (muestra.some((v) => /^\d{9}$/.test(v))) return { indice: 0, tipo: 'caja' }

  return null
}

/** Extrae los valores únicos de la columna detectada; omite la primera fila si es texto. */
export function extraerValores(filas: string[][], columna: ColumnaDetectada): string[] {
  const primera = (filas[0]?.[columna.indice] ?? '').trim()
  const inicio = primera && !/^\d/.test(primera) ? 1 : 0
  const vistos = new Set<string>()
  const resultado: string[] = []
  for (const fila of filas.slice(inicio)) {
    const valor = (fila[columna.indice] ?? '').trim()
    if (valor && !vistos.has(valor)) {
      vistos.add(valor)
      resultado.push(valor)
    }
  }
  return resultado
}

/**
 * Para cada clave (número de pedido o de caja), devuelve los documentos publicados que coinciden.
 * `mapaIdCaja` traduce número de caja → cajaId interno (vacío si solo se busca por pedido).
 */
export function buscarPorClaves(
  claves: string[],
  documentos: readonly Documento[],
  tipo: TipoColumna,
  mapaIdCaja: Map<string, string> = new Map(),
): FilaBusqueda[] {
  const publicados = documentos.filter((d) => d.estado === 'publicado')
  return claves.map((clave) => ({
    clave,
    documentos: publicados.filter((d) => {
      if (tipo === 'numeroPedido') return d.numeroPedido === clave
      const cajaId = mapaIdCaja.get(clave) ?? clave
      return d.cajaId === cajaId
    }),
  }))
}

/** Los títulos de una fila: los primeros y «y N más», para que no ocupen media pantalla cuando son muchos. */
export function resumenDeTitulos(titulos: readonly string[], maximo = 2): string {
  if (titulos.length === 0) return '—'
  if (titulos.length <= maximo) return titulos.join(' · ')
  return `${titulos.slice(0, maximo).join(' · ')} y ${titulos.length - maximo} más`
}

/** Nombre del archivo dentro del .zip: `{clave}.txt` si es único, `{clave}-N.txt` si hay varios. */
export function nombreEnZip(clave: string, indice: number, total: number): string {
  return total === 1 ? `${clave}.txt` : `${clave}-${indice + 1}.txt`
}

/** Contenido del .txt de metadatos de un documento (igual que en Búsqueda). */
export function contenidoTxt(doc: Documento, tipos: readonly TipoDocumental[]): string {
  const tipo = tipos.find((t) => t.id === doc.tipoDocumentalId)?.nombre ?? doc.tipoDocumentalId
  return [
    `Título: ${doc.titulo}`,
    `Código de barras: ${doc.codigoBarras}`,
    `Tipo documental: ${tipo}`,
    `Fecha del documento: ${doc.fechaDocumento ?? 'No registrada'}`,
    `Número de pedido: ${doc.numeroPedido ?? '—'}`,
    `Contrato marco: ${doc.contratoMarco ?? '—'}`,
    `HES: ${hesDelDocumento(doc) ?? '—'}`,
    '',
    'Documento de ejemplo. En producción, aquí se descargaría el archivo PDF escaneado.',
  ].join('\n')
}
