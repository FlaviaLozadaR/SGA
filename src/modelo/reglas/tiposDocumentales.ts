import { normalizarTexto } from '@/lib/texto'
import { DEFINICION_CAMPOS_BASE, type CampoAdministrado, type CampoBase, type Id, type TipoAdministrado } from '@/modelo'

/**
 * Reglas de la administración de tipos documentales, en un solo lugar: las consultan la pantalla (para avisar antes) y el
 * repositorio (para rechazar). Decisiones del prototipo, sin confirmar con el cliente.
 */

export const MAXIMO_NOMBRE_TIPO = 80
export const MAXIMO_TIEMPO = 9999

// ---------- Nombre, tiempos y gerencias ----------

export function problemaDelNombreDelTipo(nombre: string, tipos: readonly Pick<TipoAdministrado, 'id' | 'nombre'>[], excluirId?: Id): string | null {
  const limpio = nombre.trim()
  if (limpio === '') return 'Escribe el nombre del tipo documental.'
  if (limpio.length > MAXIMO_NOMBRE_TIPO) return `El nombre admite hasta ${MAXIMO_NOMBRE_TIPO} letras.`
  const repetido = tipos.some((t) => t.id !== excluirId && normalizarTexto(t.nombre) === normalizarTexto(limpio))
  return repetido ? `Ya existe un tipo documental «${limpio}».` : null
}

/** Un tiempo es un número entero, de 0 en adelante. En CE, 0 significa que el tipo no llega a custodia externa. */
export function problemaDelTiempo(texto: string): string | null {
  const limpio = texto.trim()
  if (limpio === '') return 'Escribe un número (0 si no aplica).'
  if (!/^\d+$/.test(limpio)) return 'Escribe un número entero, sin decimales ni signo.'
  if (Number(limpio) > MAXIMO_TIEMPO) return `El máximo es ${MAXIMO_TIEMPO}.`
  return null
}

export const problemaDeLasGerencias = (gerenciaIds: readonly Id[]): string | null =>
  gerenciaIds.length === 0 ? 'Marca al menos una gerencia.' : null

export interface DatosDeTipo {
  nombre: string
  tiempoAI: string
  tiempoAC: string
  tiempoCE: string
}

export type ProblemasDeTipo = Partial<Record<'nombre' | 'tiempoAI' | 'tiempoAC' | 'tiempoCE', string>>

export function problemasDelTipo(datos: DatosDeTipo, tipos: readonly Pick<TipoAdministrado, 'id' | 'nombre'>[], excluirId?: Id): ProblemasDeTipo {
  const problemas: ProblemasDeTipo = {}
  const nombre = problemaDelNombreDelTipo(datos.nombre, tipos, excluirId)
  if (nombre) problemas.nombre = nombre
  for (const clave of ['tiempoAI', 'tiempoAC', 'tiempoCE'] as const) {
    const problema = problemaDelTiempo(datos[clave])
    if (problema) problemas[clave] = problema
  }
  return problemas
}

// ---------- Eliminar ----------

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`

/** Un tipo solo se elimina si no tiene documentos (ni solicitudes que lo pidan). Devuelve el motivo si no se puede. */
export function motivoNoSePuedeEliminarElTipo(tipo: Pick<TipoAdministrado, 'documentos' | 'solicitudes'>): string | null {
  if (tipo.documentos > 0) return `No se puede eliminar: tiene ${plural(tipo.documentos, 'documento', 'documentos')}.`
  if (tipo.solicitudes > 0) return `No se puede eliminar: ${plural(tipo.solicitudes, 'solicitud lo pide', 'solicitudes lo piden')}.`
  return null
}

// ---------- La lista de campos de un tipo ----------

/** Una fila de la ventana «Editar campos». Los datos fijos del documento se ven, pero no se cambian ni se quitan. */
export type FilaDeCampos =
  | { clase: 'fijo'; clave: string; campo: CampoBase; etiqueta: string; obligatorio: boolean }
  | { clase: 'propio'; clave: string; catalogo: string; campoId: Id | ''; obligatorio: boolean; cargaMasiva: boolean }

/** Las filas del tipo en el orden del formulario: datos fijos y campos propios van mezclados. */
export function filasDelTipo(tipo: Pick<TipoAdministrado, 'campos' | 'camposBase'>, campos: readonly Pick<CampoAdministrado, 'id' | 'catalogo'>[]): FilaDeCampos[] {
  const ordenadas: { orden: number; fila: FilaDeCampos }[] = [
    ...tipo.camposBase.map((c, indice) => ({
      orden: c.orden ?? indice - 1000,
      fila: {
        clase: 'fijo' as const,
        clave: `fijo-${c.campo}`,
        campo: c.campo,
        etiqueta: c.etiqueta ?? DEFINICION_CAMPOS_BASE[c.campo].etiqueta,
        obligatorio: c.obligatorio,
      },
    })),
    ...tipo.campos.map((c) => ({
      orden: c.orden,
      fila: {
        clase: 'propio' as const,
        clave: `propio-${c.campoId}`,
        catalogo: campos.find((x) => x.id === c.campoId)?.catalogo ?? '',
        campoId: c.campoId,
        obligatorio: c.obligatorio,
        cargaMasiva: c.cargaMasiva,
      },
    })),
  ]
  return ordenadas.sort((a, b) => a.orden - b.orden).map((x) => x.fila)
}

/** Sube (-1) o baja (+1) una fila. */
export function moverFila<T>(filas: readonly T[], indice: number, paso: -1 | 1): T[] {
  const destino = indice + paso
  if (destino < 0 || destino >= filas.length) return [...filas]
  const copia = [...filas]
  ;[copia[indice], copia[destino]] = [copia[destino] as T, copia[indice] as T]
  return copia
}

/** Qué le falta a la lista de campos, o `null` si está bien: cada fila propia con su campo y sin repetir. */
export function problemaDeLosCampos(filas: readonly FilaDeCampos[]): string | null {
  const vistos = new Set<Id>()
  for (const fila of filas) {
    if (fila.clase !== 'propio') continue
    if (fila.campoId === '') return 'Elige el catálogo y el campo de cada fila, o quita la fila.'
    if (vistos.has(fila.campoId)) return 'Un mismo campo no puede estar dos veces en el tipo.'
    vistos.add(fila.campoId)
  }
  return null
}

// ---------- La tabla: búsqueda, filtro, orden y páginas ----------

export const COLUMNAS_ORDENABLES_TIPOS = ['nombre', 'tiempoAI', 'tiempoAC', 'tiempoCE', 'ingreso', 'produccion', 'calidad', 'digitalizacion', 'cantidadCampos', 'documentos'] as const
export type ColumnaTipos = (typeof COLUMNAS_ORDENABLES_TIPOS)[number]

export interface ConsultaDeTipos {
  /** Se busca en el nombre, sin tildes ni mayúsculas. */
  texto?: string
  /** Una gerencia, o vacío para todas. */
  gerenciaId?: Id
  orden?: { columna: ColumnaTipos; direccion: 'asc' | 'desc' }
  /** Desde 1. */
  pagina?: number
  porPagina?: number
}

export interface ResultadoDeTipos {
  filas: TipoAdministrado[]
  total: number
  pagina: number
  totalPaginas: number
  desde: number
  hasta: number
}

export function consultarTipos(tipos: readonly TipoAdministrado[], consulta: ConsultaDeTipos = {}): ResultadoDeTipos {
  const texto = normalizarTexto(consulta.texto ?? '')
  const filtrados = tipos.filter(
    (t) => (!consulta.gerenciaId || t.gerenciaIds.includes(consulta.gerenciaId)) && (texto === '' || normalizarTexto(t.nombre).includes(texto)),
  )
  const { columna, direccion } = consulta.orden ?? { columna: 'nombre' as const, direccion: 'asc' as const }
  const signo = direccion === 'asc' ? 1 : -1
  const valor = (t: TipoAdministrado): string | number => {
    if (columna === 'nombre') return normalizarTexto(t.nombre)
    if (columna === 'ingreso' || columna === 'produccion' || columna === 'calidad' || columna === 'digitalizacion') return t.enEtapa[columna]
    return t[columna]
  }
  const ordenados = [...filtrados].sort((a, b) => {
    const [x, y] = [valor(a), valor(b)]
    if (x !== y) return (x < y ? -1 : 1) * signo
    // Si empatan, siempre por nombre: el orden no salta entre una consulta y otra.
    return normalizarTexto(a.nombre).localeCompare(normalizarTexto(b.nombre))
  })

  const porPagina = Math.max(1, consulta.porPagina ?? 10)
  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / porPagina))
  const pagina = Math.min(Math.max(1, consulta.pagina ?? 1), totalPaginas)
  const inicio = (pagina - 1) * porPagina
  const filas = ordenados.slice(inicio, inicio + porPagina)
  return { filas, total: ordenados.length, pagina, totalPaginas, desde: filas.length === 0 ? 0 : inicio + 1, hasta: inicio + filas.length }
}

/** Los subtipos se llaman «Tipo › Subtipo»: se juntan bajo su tipo, en el orden en que vienen. */
export interface GrupoDeTipos {
  nombre: string
  /** El tipo que se llama como el grupo, si existe: sus opciones van en la fila del grupo. */
  propio: TipoAdministrado | null
  subtipos: TipoAdministrado[]
}

export function agruparTipos(tipos: readonly TipoAdministrado[]): GrupoDeTipos[] {
  const grupos = new Map<string, GrupoDeTipos>()
  for (const tipo of tipos) {
    const [nombre, ...resto] = tipo.nombre.split(' › ')
    const grupo = grupos.get(nombre!) ?? { nombre: nombre!, propio: null, subtipos: [] }
    if (resto.length === 0) grupo.propio = tipo
    else grupo.subtipos.push(tipo)
    grupos.set(nombre!, grupo)
  }
  return [...grupos.values()]
}

/** Los plazos se guardan en la unidad del tipo (meses); la ventana los muestra en años. */
export const aniosDeRetencion = (valor: number, unidad: string): number => (unidad === 'meses' ? Math.round((valor / 12) * 100) / 100 : valor)

export function problemaDeLosAnios(texto: string): string | null {
  const anios = Number(texto)
  if (texto.trim() === '' || !Number.isFinite(anios) || anios < 0) return 'Escribe los años (0 si no aplica).'
  return anios > 99 ? 'El máximo es 99 años.' : null
}

/** «24 meses» o, si son años justos, «2 años». */
export function duracionEnPalabras(meses: number): string {
  if (meses > 0 && meses % 12 === 0) {
    const anios = meses / 12
    return `${anios} ${anios === 1 ? 'año' : 'años'}`
  }
  return `${meses} ${meses === 1 ? 'mes' : 'meses'}`
}

/**
 * El recorrido de un documento de este tipo, en una frase: cuánto tiempo pasa en cada archivo y cuánto en total. Con 0 en
 * Custodia Externa, el tipo no llega a ella.
 */
export function resumenDeRetencion({ tiempoAI, tiempoAC, tiempoCE }: { tiempoAI: number; tiempoAC: number; tiempoCE: number }): string {
  const partes = [`${duracionEnPalabras(tiempoAI)} en el Archivo Intermedio`, `${duracionEnPalabras(tiempoAC)} en el Archivo Central`]
  partes.push(tiempoCE > 0 ? `${duracionEnPalabras(tiempoCE)} en Custodia Externa` : 'no pasa a Custodia Externa')
  return `${partes.join(', luego ')}. En total: ${duracionEnPalabras(tiempoAI + tiempoAC + tiempoCE)}.`
}
