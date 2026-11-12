import { normalizarTexto } from '@/lib/texto'
import { ordenarPorFamilia } from '../solicitudes/familiaDeDocumentos'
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

// ---------- Los archivos de la descarga ----------

/** Lo que Windows no admite en un nombre de archivo. */
const CARACTERES_NO_VALIDOS = /[\\/:*?"<>|\u0000-\u001f]/g

/** Un nombre que se puede usar como archivo: sin caracteres no válidos, sin espacios repetidos ni punto o espacio al final. */
export const limpiarNombreDeArchivo = (texto: string): string =>
  texto.replace(CARACTERES_NO_VALIDOS, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '')

/**
 * El nombre automático de un archivo: el valor buscado si es el único documento (`4500123789.pdf`) o con su número si hay varios
 * (`4500123789_1.pdf`, `4500123789_2.pdf`…).
 */
export function nombreDelArchivo(clave: string, indice: number, total: number, extension = 'pdf'): string {
  const base = limpiarNombreDeArchivo(clave) || 'documento'
  return `${total === 1 ? base : `${base}_${indice + 1}`}.${extension}`
}

/** Un archivo de la descarga: el documento y el nombre (sin extensión) que le toca. */
export interface ArchivoDelPlan {
  clave: string
  documento: Documento
  /** Sin extensión: la pone quien lo escribe (.pdf, o .txt si el documento no tiene imagen). */
  nombre: string
}

/**
 * Todos los archivos que se van a bajar, con su nombre. Los documentos de cada valor van en orden de familia: cada adjunto
 * justo después de su principal. Ningún nombre se repite en el ZIP, aunque dos valores se limpien igual.
 */
export function planDeDescarga(filas: readonly FilaBusqueda[]): ArchivoDelPlan[] {
  const usados = new Set<string>()
  const plan: ArchivoDelPlan[] = []
  for (const fila of filas) {
    const documentos = ordenarPorFamilia(fila.documentos)
    documentos.forEach((documento, i) => {
      const base = nombreDelArchivo(fila.clave, i, documentos.length).replace(/\.pdf$/, '')
      let nombre = base
      for (let n = 2; usados.has(nombre.toLowerCase()); n += 1) nombre = `${base}_${n}`
      usados.add(nombre.toLowerCase())
      plan.push({ clave: fila.clave, documento, nombre })
    })
  }
  return plan
}

/** Qué salió en el archivo de un documento: su PDF escaneado, o una ficha de texto si no hay imagen (o no se pudo bajar). */
export interface ResultadoDelArchivo {
  formato: 'pdf' | 'ficha'
  observacion: string
}

export const EXTENSION_DE: Record<ResultadoDelArchivo['formato'], string> = { pdf: 'pdf', ficha: 'txt' }

export const CABECERA_DEL_INFORME = [
  'Valor buscado',
  'Archivo',
  'Código de barras',
  'Adjunto de',
  'Título',
  'Tipo documental',
  'Estado',
  'Caja',
  'Contenedor',
  'Páginas',
  'Contenido del archivo',
  'Observación',
] as const

/**
 * La hoja «informe» que va dentro del ZIP: una fila por documento, con el nombre que se le puso, y una fila por cada valor que
 * no encontró nada. Con ella se vuelve de un archivo renombrado al documento original.
 */
export function filasDelInforme(
  plan: readonly ArchivoDelPlan[],
  filas: readonly FilaBusqueda[],
  resultados: ReadonlyMap<string, ResultadoDelArchivo>,
  tipos: readonly TipoDocumental[],
  numeroDeCaja: (cajaId: string | null) => string,
  codigoDelPrincipal: (documento: Documento) => string,
): string[][] {
  const delPlan = plan.map(({ clave, documento: d, nombre }) => {
    const resultado = resultados.get(d.id) ?? { formato: 'pdf' as const, observacion: '' }
    return [
      clave,
      `${nombre}.${EXTENSION_DE[resultado.formato]}`,
      d.codigoBarras,
      codigoDelPrincipal(d),
      d.titulo,
      tipos.find((t) => t.id === d.tipoDocumentalId)?.nombre ?? d.tipoDocumentalId,
      d.estado,
      numeroDeCaja(d.cajaId),
      d.contenedor ?? '',
      String(d.cantidadPaginas),
      resultado.formato === 'pdf' ? 'PDF escaneado' : 'Ficha de texto (sin imagen)',
      resultado.observacion,
    ]
  })
  const sinResultados = filas
    .filter((f) => f.documentos.length === 0)
    .map((f) => [f.clave, '', '', '', '', '', '', '', '', '', '', 'No hay documentos publicados con este valor'])
  return [[...CABECERA_DEL_INFORME], ...delPlan, ...sinResultados]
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
    'Este documento no tiene imagen escaneada (o no se pudo bajar): por eso este archivo es una ficha de texto y no el PDF.',
  ].join('\n')
}
