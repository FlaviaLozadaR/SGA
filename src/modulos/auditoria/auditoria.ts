import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { normalizarTexto } from '@/lib/texto'
import { claveDeCocido, hesDelDocumento, PREFIJO_CODIGO_CONTENEDOR, type Caja, type Contenedor, type Documento, type TipoDocumental } from '@/modelo'
import { ordenarPorFamilia } from '../solicitudes/familiaDeDocumentos'

/** La columna puede traer solo pedidos, solo cajas o códigos mezclados: cada valor se reconoce por separado. */
export type TipoColumna = 'numeroPedido' | 'caja' | 'codigo'

export interface ColumnaDetectada {
  indice: number
  tipo: TipoColumna
}

/**
 * Qué es cada valor de la planilla. Los códigos de Archivo Central (AC) son de 9 dígitos y se distinguen por su inicio: el
 * cocido empieza con 043, el documento con 0142 y la caja con 013 o 023.
 */
export type TipoDeCodigo = 'pedido' | 'documento' | 'caja' | 'cocido' | 'desconocido'

export const ETIQUETAS_TIPO_DE_CODIGO: Record<TipoDeCodigo, string> = {
  pedido: 'Pedido',
  documento: 'Documento',
  caja: 'Caja',
  cocido: 'Cocido',
  desconocido: 'No reconocido',
}

export interface FilaBusqueda {
  clave: string
  /** Los documentos publicados que se encontraron. */
  documentos: Documento[]
  /** Qué es el valor (pedido, caja, cocido, código de documento). */
  tipo?: TipoDeCodigo
  /** Por qué no se encontró nada, si no se encontró nada. */
  motivoSinResultados?: string
}

const CABECERAS_PEDIDO = ['pedido', 'nro pedido', 'num pedido', 'numero de pedido', 'purchase order', 'po number', 'orden de servicio', 'ges']
const CABECERAS_CAJA = ['caja', 'nro caja', 'num caja', 'numero de caja', 'codigo de caja']
/** Una columna de códigos de Archivo Central: puede traer cajas, cocidos y documentos mezclados. */
const CABECERAS_CODIGO = ['codigo', 'cocido', 'contenedor', 'barras', 'documento']

const esPedido = (v: string) => /^45\d{8}$/.test(v)
const esNueveDigitos = (v: string) => /^\d{9}$/.test(v)

/** Detecta qué columna usar y de qué tipo, revisando cabeceras y luego el patrón de los valores. */
export function detectarColumna(filas: string[][]): ColumnaDetectada | null {
  if (filas.length === 0) return null
  const cabecera = (filas[0] ?? []).map((c) => normalizarTexto(c))

  for (let i = 0; i < cabecera.length; i++) {
    const texto = cabecera[i] ?? ''
    if (CABECERAS_PEDIDO.some((c) => texto.includes(normalizarTexto(c)))) return { indice: i, tipo: 'numeroPedido' }
    if (CABECERAS_CAJA.some((c) => texto.includes(normalizarTexto(c)))) return { indice: i, tipo: 'caja' }
  }
  // Si no hay una columna de pedidos ni de cajas, se busca una de códigos de Archivo Central (pueden venir mezclados).
  for (let i = 0; i < cabecera.length; i++) {
    const texto = cabecera[i] ?? ''
    if (texto === 'ac' || CABECERAS_CODIGO.some((c) => texto.includes(c))) return { indice: i, tipo: 'codigo' }
  }

  // Sin cabecera reconocida: heurística por los primeros valores de la columna 0.
  const muestra = filas.slice(0, 6).map((f) => (f[0] ?? '').trim())
  const hayPedido = muestra.some(esPedido)
  const hayNueve = muestra.some(esNueveDigitos)
  if (hayPedido && hayNueve) return { indice: 0, tipo: 'codigo' }
  if (hayPedido) return { indice: 0, tipo: 'numeroPedido' }
  if (hayNueve) return { indice: 0, tipo: 'caja' }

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

/** Lo que hace falta para buscar: los documentos, las cajas y los cocidos con código. */
export interface ContextoDeBusqueda {
  documentos: readonly Documento[]
  cajas: readonly Caja[]
  contenedores: readonly Contenedor[]
}

/** Qué es un valor de la planilla: se mira primero si existe como pedido y después su forma (9 dígitos y su inicio). */
export function clasificarValor(valor: string, contexto: ContextoDeBusqueda): TipoDeCodigo {
  if (esPedido(valor) || contexto.documentos.some((d) => d.numeroPedido === valor)) return 'pedido'
  if (esNueveDigitos(valor)) {
    if (valor.startsWith(PREFIJO_CODIGO_CONTENEDOR)) return 'cocido'
    if (contexto.documentos.some((d) => d.codigoBarras === valor)) return 'documento'
    if (contexto.cajas.some((c) => c.numero === valor)) return 'caja'
    if (valor.startsWith('014')) return 'documento'
    if (valor.startsWith('013') || valor.startsWith('023')) return 'caja'
  }
  return 'desconocido'
}

const publicado = (d: Documento) => d.estado === 'publicado'
const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`

/**
 * Para cada valor de la planilla, los documentos publicados que le corresponden: los de un pedido, el documento de un código de
 * barras, todos los de una caja o todos los de un cocido. Si no hay ninguno, dice por qué. Se conserva el orden de la planilla.
 */
export function buscarPorCodigos(valores: readonly string[], contexto: ContextoDeBusqueda): FilaBusqueda[] {
  return valores.map((clave) => {
    const tipo = clasificarValor(clave, contexto)
    const resultado = (todos: readonly Documento[], noExiste: string, sinPublicados: string): FilaBusqueda => {
      const documentos = todos.filter(publicado)
      return { clave, tipo, documentos, ...(documentos.length === 0 ? { motivoSinResultados: todos.length === 0 ? noExiste : sinPublicados } : {}) }
    }

    if (tipo === 'pedido') {
      const delPedido = contexto.documentos.filter((d) => d.numeroPedido === clave)
      return resultado(delPedido, 'No hay documentos con este número de pedido.', `Hay ${plural(delPedido.length, 'documento', 'documentos')} con este pedido, pero ninguno está publicado.`)
    }
    if (tipo === 'documento') {
      const documento = contexto.documentos.find((d) => d.codigoBarras === clave)
      return resultado(
        documento ? [documento] : [],
        'No existe un documento con este código de barras.',
        `El documento existe, pero está ${documento ? ETIQUETAS_ESTADO_DOCUMENTO[documento.estado].toLowerCase() : ''}: solo se descargan los publicados.`,
      )
    }
    if (tipo === 'caja') {
      const caja = contexto.cajas.find((c) => c.numero === clave)
      if (!caja) return { clave, tipo, documentos: [], motivoSinResultados: 'No existe una caja con este número.' }
      const deLaCaja = contexto.documentos.filter((d) => d.cajaId === caja.id && d.estado !== 'anulado')
      return resultado(deLaCaja, 'La caja no tiene documentos.', 'La caja existe, pero no tiene documentos publicados.')
    }
    if (tipo === 'cocido') {
      const cocido = contexto.contenedores.find((c) => c.codigo === clave)
      if (!cocido) return { clave, tipo, documentos: [], motivoSinResultados: 'No existe un cocido con este código (los cocidos reciben su código al guardar un documento o al imprimir su etiqueta).' }
      const claveDelCocido = claveDeCocido(cocido.cajaId, cocido.texto)
      const deLCocido = contexto.documentos.filter((d) => d.cajaId === cocido.cajaId && d.contenedor !== null && d.estado !== 'anulado' && claveDeCocido(d.cajaId!, d.contenedor) === claveDelCocido)
      return resultado(deLCocido, 'El cocido no tiene documentos.', 'El cocido existe, pero no tiene documentos publicados.')
    }
    return { clave, tipo, documentos: [], motivoSinResultados: 'No se reconoce como número de pedido, caja, cocido ni código de documento.' }
  })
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
  const yaIncluidos = new Set<string>()
  const plan: ArchivoDelPlan[] = []
  for (const fila of filas) {
    // Un documento que ya salió con otro valor (por ejemplo, su pedido y su caja en la misma planilla) no se baja dos veces.
    const documentos = ordenarPorFamilia(fila.documentos).filter((d) => !yaIncluidos.has(d.id))
    for (const d of documentos) yaIncluidos.add(d.id)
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
  'Tipo de valor',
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
  const tipoDe = new Map(filas.map((f) => [f.clave, f.tipo ? ETIQUETAS_TIPO_DE_CODIGO[f.tipo] : '']))
  const delPlan = plan.map(({ clave, documento: d, nombre }) => {
    const resultado = resultados.get(d.id) ?? { formato: 'pdf' as const, observacion: '' }
    return [
      clave,
      tipoDe.get(clave) ?? '',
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
  // Un documento que le tocaba a dos valores sale una sola vez; el segundo valor lo dice aquí.
  const planDe = new Map(plan.map((p) => [p.documento.id, p]))
  const repetidos = filas.flatMap((f) =>
    f.documentos
      .filter((d) => planDe.get(d.id)?.clave !== undefined && planDe.get(d.id)!.clave !== f.clave)
      .map((d) => {
        const incluido = planDe.get(d.id)!
        const resultado = resultados.get(d.id) ?? { formato: 'pdf' as const, observacion: '' }
        return [f.clave, tipoDe.get(f.clave) ?? '', `${incluido.nombre}.${EXTENSION_DE[resultado.formato]}`, d.codigoBarras, '', d.titulo, '', '', '', '', '', '', `Ya incluido con el valor ${incluido.clave}`]
      }),
  )
  const vacias = Array.from({ length: CABECERA_DEL_INFORME.length - 3 }, () => '')
  const sinResultados = filas.filter((f) => f.documentos.length === 0).map((f) => [f.clave, tipoDe.get(f.clave) ?? '', '', ...vacias.slice(0, -1), f.motivoSinResultados ?? 'No hay documentos publicados con este valor'])
  return [[...CABECERA_DEL_INFORME], ...delPlan, ...repetidos, ...sinResultados]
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
