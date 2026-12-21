import type { Documento } from '@/modelo'
import { etapaDelDocumento } from '@/modelo/reglas/etapasDelFlujo'
import { categoriaDelTipo, subtipoDelTipo, type ContextoDeDescarga } from './descargaMasiva'

// «Desde Excel de Auditoría»: se lee el Excel del auditor, se cruza (tipo BUSCARX) contra los documentos del sistema y lo
// encontrado se empaqueta usando las columnas del propio Excel. Aquí solo hay lógica; la pantalla está en DescargaDesdeExcel.tsx.

// ---------- Leer el Excel ----------

export interface TablaDeExcel {
  columnas: string[]
  /** Cada fila tiene tantas celdas como columnas. */
  filas: string[][]
}

const texto = (v: unknown): string => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim()

/** Primera fila = títulos. Quita las filas totalmente vacías y las columnas sin título ni datos; un título vacío se llama «Columna N». */
export function tablaDesdeMatriz(matriz: readonly (readonly unknown[])[]): TablaDeExcel | null {
  const cruda = matriz.map((f) => f.map(texto))
  const inicio = cruda.findIndex((f) => f.some((c) => c !== ''))
  if (inicio < 0) return null
  const encabezados = cruda[inicio]!
  const cuerpo = cruda.slice(inicio + 1).filter((f) => f.some((c) => c !== ''))
  const ancho = Math.max(encabezados.length, ...cuerpo.map((f) => f.length))
  const usadas: number[] = []
  for (let i = 0; i < ancho; i++) if ((encabezados[i] ?? '') !== '' || cuerpo.some((f) => (f[i] ?? '') !== '')) usadas.push(i)
  if (usadas.length === 0) return null
  const vistos = new Map<string, number>()
  const columnas = usadas.map((i) => {
    const base = (encabezados[i] ?? '') || `Columna ${i + 1}`
    const n = (vistos.get(base.toLowerCase()) ?? 0) + 1
    vistos.set(base.toLowerCase(), n)
    return n === 1 ? base : `${base} (${n})`
  })
  return { columnas, filas: cuerpo.map((f) => usadas.map((i) => f[i] ?? '')) }
}

/** Lo que se pega desde Excel (columnas separadas por tabulación). También acepta «;» o «,» si no hay tabulaciones. */
export function tablaDesdeTexto(pegado: string): TablaDeExcel | null {
  const lineas = pegado.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '')
  if (lineas.length === 0) return null
  const separador = lineas.some((l) => l.includes('\t')) ? '\t' : lineas.some((l) => l.includes(';')) ? ';' : ','
  return tablaDesdeMatriz(lineas.map((l) => l.split(separador).map((c) => c.replace(/^"|"$/g, ''))))
}

/** Lee un .xlsx, .xls o .csv (la primera hoja). */
export async function leerArchivoDeExcel(archivo: Blob): Promise<TablaDeExcel> {
  const XLSX = await import('xlsx')
  const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true })
  const hoja = libro.Sheets[libro.SheetNames[0] ?? '']
  if (!hoja) throw new Error('El archivo no tiene hojas.')
  const tabla = tablaDesdeMatriz(XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: false, defval: '' }))
  if (!tabla) throw new Error('El archivo no tiene datos: la primera fila debe tener los encabezados.')
  return tabla
}

// ---------- Cruce ----------

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Con «coincidencia flexible» se ignoran mayúsculas, acentos, espacios y ceros a la izquierda (`00123` = `123`). */
export function normalizarClave(valor: string, flexible: boolean): string {
  const limpio = sinAcentos(valor.trim()).toLowerCase()
  if (!flexible) return limpio
  return limpio.replace(/\s+/g, '').replace(/^0+(?=[0-9a-z])/, '')
}

export interface CampoDeCruce {
  id: string
  etiqueta: string
}

const CAMPOS_FIJOS: CampoDeCruce[] = [
  { id: 'codigo', etiqueta: 'Código de Documento' },
  { id: 'barras', etiqueta: 'Código de Barras' },
  { id: 'solicitud', etiqueta: 'Código de Solicitud' },
  { id: 'pedido', etiqueta: 'Número de pedido' },
  { id: 'contrato', etiqueta: 'Contrato Marco/Pedido' },
  { id: 'descripcion', etiqueta: 'Descripción' },
]

/** Contra qué se puede cruzar: los datos fijos del documento y los campos de búsqueda de los tipos que se ofrecen. */
export function camposParaCruzar(ctx: ContextoDeDescarga): CampoDeCruce[] {
  const nombres = new Map((ctx.campos ?? []).map((c) => [c.id, c.nombre]))
  const vistos = new Set(CAMPOS_FIJOS.map((c) => c.etiqueta.toLowerCase()))
  const extra: CampoDeCruce[] = []
  for (const tipo of ctx.tipos) {
    if (tipo.visibleEnSelector === false) continue
    for (const campo of tipo.campos) {
      const nombre = nombres.get(campo.campoId)
      if (!nombre || vistos.has(nombre.toLowerCase())) continue
      vistos.add(nombre.toLowerCase())
      extra.push({ id: `c:${campo.campoId}`, etiqueta: nombre })
    }
  }
  return [...CAMPOS_FIJOS, ...extra.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'))]
}

/** El dato del documento con el que se compara. */
export function valorParaCruzar(campo: string, d: Documento, ctx: ContextoDeDescarga): string {
  if (campo.startsWith('c:')) return d.valoresCampos?.[campo.slice(2)] ?? ''
  switch (campo) {
    case 'codigo': return d.codigoDocumento ?? ''
    case 'barras': return d.codigoBarras ?? ''
    case 'solicitud': return ctx.solicitudes.find((s) => s.id === d.solicitudId)?.codigoGenerico ?? ''
    case 'pedido': return d.numeroPedido ?? ''
    case 'contrato': return d.contratoMarco ?? ''
    case 'descripcion': return d.titulo ?? ''
    default: return ''
  }
}

/** La columna del Excel que dice el tipo documental de cada fila («Tipo Documental», «Tipo» o «Subtipo»), o null si no la trae. */
export function columnaDeTipoDocumental(tabla: TablaDeExcel): number | null {
  const i = tabla.columnas.findIndex((c) => ['tipodocumental', 'tipo', 'subtipo', 'subtipodocumental'].includes(sinAcentos(c).toLowerCase().replace(/\s+/g, '')))
  return i >= 0 ? i : null
}

/** ¿Ese texto es un tipo documental que existe en el SGA? (Igual de estricto que el cruce: sin importar mayúsculas ni tildes.) */
export function tipoDocumentalExiste(valor: string, ctx: ContextoDeDescarga): boolean {
  const pedido = normalizarClave(valor, false)
  return pedido === '' || ctx.tipos.some((t) => [t.nombre, subtipoDelTipo(t)].some((n) => normalizarClave(n, false) === pedido))
}

/** Los tipos documentales escritos en el Excel que no existen en el SGA (sin repetir, tal como se escribieron). */
export function tiposQueNoExisten(tabla: TablaDeExcel, columnaDeTipo: number | null, ctx: ContextoDeDescarga): string[] {
  if (columnaDeTipo === null) return []
  const vistos = new Map<string, string>()
  for (const f of tabla.filas) {
    const v = (f[columnaDeTipo] ?? '').trim()
    if (v !== '' && !tipoDocumentalExiste(v, ctx) && !vistos.has(normalizarClave(v, false))) vistos.set(normalizarClave(v, false), v)
  }
  return [...vistos.values()]
}

export interface AcotarUniverso {
  categoria: string
  tipoId: string
  /** Varios tipos a la vez (los que se marcan al cargar el Excel); vacío = todos. */
  tiposIds: string[]
  desde: string
  hasta: string
  soloConcluidos: boolean
}

export const UNIVERSO_COMPLETO: AcotarUniverso = { categoria: '', tipoId: '', tiposIds: [], desde: '', hasta: '', soloConcluidos: false }

/** Los documentos contra los que se cruza. Los anulados nunca entran. «Concluidos» = ya en Archivo Intermedio o Final. */
export function universoDeCruce(documentos: readonly Documento[], a: AcotarUniverso, ctx: ContextoDeDescarga): Documento[] {
  return documentos.filter((d) => {
    if (d.estado === 'anulado') return false
    if (a.categoria && categoriaDelTipo(ctx.tipos.find((t) => t.id === d.tipoDocumentalId)) !== a.categoria) return false
    if (a.tipoId && d.tipoDocumentalId !== a.tipoId) return false
    if (a.tiposIds.length > 0 && !a.tiposIds.includes(d.tipoDocumentalId)) return false
    if (a.desde && d.fechaRegistro < a.desde) return false
    if (a.hasta && d.fechaRegistro > a.hasta) return false
    if (a.soloConcluidos && etapaDelDocumento(d, ctx.solicitudes.find((s) => s.id === d.solicitudId)) !== 'archivo') return false
    return true
  })
}

export type EstadoDeCruce = 'encontrado' | 'multiple' | 'no_encontrado'

export interface ResultadoDeFila {
  /** Posición de la fila en la tabla (0 es la primera fila de datos). */
  fila: number
  estado: EstadoDeCruce
  documentos: Documento[]
}

/** Busca, para cada fila, los documentos cuyo dato coincide con el de la columna clave. Una celda vacía nunca coincide. */
export function cruzar(tabla: TablaDeExcel, columna: number, campo: string, universo: readonly Documento[], ctx: ContextoDeDescarga, flexible: boolean, columnaDeTipo: number | null = null): ResultadoDeFila[] {
  const indice = new Map<string, Documento[]>()
  for (const d of universo) {
    const clave = normalizarClave(valorParaCruzar(campo, d, ctx), flexible)
    if (clave === '') continue
    indice.set(clave, [...(indice.get(clave) ?? []), d])
  }
  return tabla.filas.map((f, fila) => {
    const clave = normalizarClave(f[columna] ?? '', flexible)
    const tipoPedido = columnaDeTipo === null ? '' : normalizarClave(f[columnaDeTipo] ?? '', false)
    // Si el Excel trae su columna de tipo documental, cada fila se busca solo en ese tipo (una celda vacía no restringe).
    const delTipo = (d: Documento) => {
      if (tipoPedido === '') return true
      const t = ctx.tipos.find((x) => x.id === d.tipoDocumentalId)
      return !!t && [t.nombre, subtipoDelTipo(t)].some((n) => normalizarClave(n, false) === tipoPedido)
    }
    const documentos = clave === '' ? [] : (indice.get(clave) ?? []).filter(delTipo)
    return { fila, estado: documentos.length === 0 ? 'no_encontrado' : documentos.length === 1 ? 'encontrado' : 'multiple', documentos }
  })
}

/**
 * Lo que decide quien revisa, celda por celda. Una celda es una fila del Excel en una columna de tipo documental
 * (`claveDeCelda`). De entrada entra todo lo encontrado; se puede excluir una celda entera o, si encontró varios
 * documentos, desmarcar los que no se quieren.
 */
export interface DecisionesDeCeldas {
  /** Las celdas que no entran al paquete. */
  excluidas: readonly string[]
  /** Las celdas con varios documentos donde se marcó cuáles entran; las que no están aquí entran con todos. */
  elegidos: Readonly<Record<string, readonly string[]>>
}

export const SIN_DECISIONES: DecisionesDeCeldas = { excluidas: [], elegidos: {} }

export const claveDeCelda = (fila: number, tipoId: string | null): string => `${fila}::${tipoId ?? 'todos'}`

/** Los documentos que encontró una fila para esa columna de tipo (`null`: sin separar por tipo). */
export function candidatosDeCelda(r: ResultadoDeFila, tipoId: string | null): Documento[] {
  return tipoId === null ? r.documentos : r.documentos.filter((d) => d.tipoDocumentalId === tipoId)
}

/** Los documentos de la celda que sí van al paquete, según lo decidido. */
export function activosDeCelda(r: ResultadoDeFila, tipoId: string | null, decisiones: DecisionesDeCeldas): Documento[] {
  const candidatos = candidatosDeCelda(r, tipoId)
  const clave = claveDeCelda(r.fila, tipoId)
  if (decisiones.excluidas.includes(clave)) return []
  if (candidatos.length <= 1) return candidatos
  const marcados = decisiones.elegidos[clave]
  return marcados ? candidatos.filter((d) => marcados.includes(d.id)) : candidatos
}

/** Marca o desmarca un documento de una celda con varias coincidencias. */
export function alternarCandidato(decisiones: DecisionesDeCeldas, clave: string, todos: readonly string[], documentoId: string): DecisionesDeCeldas {
  const actuales = decisiones.elegidos[clave] ?? todos
  const siguientes = actuales.includes(documentoId) ? actuales.filter((id) => id !== documentoId) : [...actuales, documentoId]
  return { ...decisiones, elegidos: { ...decisiones.elegidos, [clave]: siguientes } }
}

/** Excluye una celda o la vuelve a incluir. */
export function alternarExclusion(decisiones: DecisionesDeCeldas, clave: string): DecisionesDeCeldas {
  const excluidas = decisiones.excluidas.includes(clave) ? decisiones.excluidas.filter((c) => c !== clave) : [...decisiones.excluidas, clave]
  return { ...decisiones, excluidas }
}

/** Qué se buscó, para mostrarlo en el panel de la celda: «Código de Documento = 000123 · Tipo: Contrato». */
export function criterioEjecutado(campo: string, valor: string, tipoPedido = ''): string {
  return `${campo} = ${valor.trim() || '(vacío)'}${tipoPedido.trim() ? ` · Tipo: ${tipoPedido.trim()}` : ''}`
}

export interface DocumentoDeFila {
  documento: Documento
  fila: number
}

/**
 * Los documentos que van al paquete, en el orden del Excel. `tipos` son las columnas de tipo que se ven (`[null]` si no se
 * separa por tipo). Si dos filas piden el mismo documento, entra una sola vez.
 */
export function documentosDelCruce(resultados: readonly ResultadoDeFila[], tipos: readonly (string | null)[], decisiones: DecisionesDeCeldas): DocumentoDeFila[] {
  const vistos = new Set<string>()
  const salida: DocumentoDeFila[] = []
  for (const r of resultados) {
    for (const tipo of tipos) {
      for (const documento of activosDeCelda(r, tipo, decisiones)) {
        if (vistos.has(documento.id)) continue
        vistos.add(documento.id)
        salida.push({ documento, fila: r.fila })
      }
    }
  }
  return salida
}

export interface ResumenDelCruce {
  total: number
  encontrados: number
  multiples: number
  noEncontrados: number
}

export function resumenDelCruce(resultados: readonly ResultadoDeFila[]): ResumenDelCruce {
  return {
    total: resultados.length,
    encontrados: resultados.filter((r) => r.estado === 'encontrado').length,
    multiples: resultados.filter((r) => r.estado === 'multiple').length,
    noEncontrados: resultados.filter((r) => r.estado === 'no_encontrado').length,
  }
}

/** La tabla de las filas que no se encontraron, para devolvérsela al auditor. */
export function tablaDeFaltantes(tabla: TablaDeExcel, resultados: readonly ResultadoDeFila[]): TablaDeExcel {
  return { columnas: tabla.columnas, filas: resultados.filter((r) => r.estado === 'no_encontrado').map((r) => tabla.filas[r.fila]!) }
}

export const ENCABEZADOS_ENRIQUECIDOS = ['Estado del cruce', 'Código SGA', 'Descripción SGA', 'Ruta en el ZIP', 'PDF incluido'] as const

const ETIQUETA_DE_ESTADO: Record<EstadoDeCruce, string> = { encontrado: 'Encontrado', multiple: 'Múltiples coincidencias', no_encontrado: 'No encontrado' }

/** El Excel del auditor con lo que el sistema encontró de cada fila. */
export function excelEnriquecido(
  tabla: TablaDeExcel,
  resultados: readonly ResultadoDeFila[],
  elegidos: readonly DocumentoDeFila[],
  rutas: ReadonlyMap<string, string>,
  conPdf: ReadonlySet<string>,
): (string | number)[][] {
  const porFila = new Map<number, Documento[]>()
  for (const e of elegidos) porFila.set(e.fila, [...(porFila.get(e.fila) ?? []), e.documento])
  const lineas = tabla.filas.flatMap((f, i): (string | number)[][] => {
    const r = resultados[i]!
    const docs = porFila.get(i) ?? []
    // Una fila con varios documentos sale en varias líneas: así cada documento tiene su ruta y su PDF.
    if (docs.length === 0) return [[...f, ETIQUETA_DE_ESTADO[r.estado], '', '', '', '']]
    return docs.map((d) => [...f, ETIQUETA_DE_ESTADO[r.estado], d.codigoDocumento ?? d.codigoBarras, d.titulo, rutas.get(d.id) ?? '', conPdf.has(d.id) ? 'Sí' : 'No'])
  })
  return [[...tabla.columnas, ...ENCABEZADOS_ENRIQUECIDOS], ...lineas]
}

/** Los valores de las columnas del Excel para cada documento elegido (para armar carpetas y nombres con ellas). */
export function columnasPorDocumento(tabla: TablaDeExcel, elegidos: readonly DocumentoDeFila[]): Map<string, Record<string, string>> {
  return new Map(elegidos.map((e) => [e.documento.id, Object.fromEntries(tabla.columnas.map((c, i) => [c, tabla.filas[e.fila]?.[i] ?? '']))]))
}
