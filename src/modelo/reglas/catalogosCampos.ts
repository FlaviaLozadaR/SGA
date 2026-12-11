import { normalizarTexto } from '@/lib/texto'
import { CATALOGOS_DE_CAMPOS, NOMBRES_TIPO_DE_DATO, type CampoAdministrado, type Id, type TipoDeDato } from '@/modelo'

/**
 * Reglas de la administración de catálogos y campos, en un solo lugar: las consultan la pantalla (para avisar antes) y el
 * repositorio (para rechazar). Decisiones del prototipo, sin confirmar con el cliente: ver el README.
 */

export const MAXIMO_NOMBRE = 80

// ---------- Listas de opciones ----------

/** «Rojo; Verde ; Azul» → ['Rojo', 'Verde', 'Azul']. Las opciones van separadas por punto y coma. */
export const opcionesDeTexto = (texto: string): string[] => texto.split(';').map((opcion) => opcion.trim())

/** Las opciones como se escriben en el cuadro de texto. */
export const textoDeOpciones = (opciones: readonly string[]): string => opciones.join('; ')

/**
 * Qué le falta a una lista, o `null` si está bien. Debe tener al menos una opción, sin opciones vacías ni repetidas
 * (sin distinguir mayúsculas ni tildes). Un punto y coma al final no cuenta como opción vacía.
 */
export function problemaDeLaLista(texto: string): string | null {
  let opciones = opcionesDeTexto(texto)
  if (opciones.length > 1 && opciones.at(-1) === '') opciones = opciones.slice(0, -1)
  if (opciones.every((opcion) => opcion === '')) return 'Escribe al menos una opción, separadas por punto y coma.'
  if (opciones.some((opcion) => opcion === '')) return 'La lista tiene una opción vacía: revisa los puntos y comas.'
  const vistas = new Set<string>()
  for (const opcion of opciones) {
    const clave = normalizarTexto(opcion)
    if (vistas.has(clave)) return `La opción «${opcion}» está repetida.`
    vistas.add(clave)
  }
  return null
}

/** Las opciones de una lista ya validada, sin el punto y coma final. */
export function opcionesValidas(texto: string): string[] {
  const opciones = opcionesDeTexto(texto)
  return opciones.length > 1 && opciones.at(-1) === '' ? opciones.slice(0, -1) : opciones
}

// ---------- Nombre y catálogo ----------

export function problemaDelNombre(nombre: string, catalogo: string, campos: readonly CampoAdministrado[], excluirId?: Id): string | null {
  const limpio = nombre.trim()
  if (limpio === '') return 'Escribe el nombre del campo.'
  if (limpio.length > MAXIMO_NOMBRE) return `El nombre admite hasta ${MAXIMO_NOMBRE} letras.`
  const repetido = campos.some((c) => c.id !== excluirId && c.catalogo === catalogo && normalizarTexto(c.nombre) === normalizarTexto(limpio))
  return repetido ? `Ya existe un campo «${limpio}» en el catálogo «${catalogo}».` : null
}

export const problemaDelCatalogo = (catalogo: string): string | null =>
  (CATALOGOS_DE_CAMPOS as readonly string[]).includes(catalogo) ? null : 'Elige un catálogo de la lista.'

// ---------- Un campo nuevo o editado ----------

export interface DatosDeCampo {
  catalogo: string
  nombre: string
  tipoDato: TipoDeDato
  /** Solo si es una lista: las opciones separadas por punto y coma. */
  lista: string
}

export type ProblemasDeCampo = Partial<Record<'catalogo' | 'nombre' | 'lista' | 'tipoDato', string>>

/** Los problemas de un campo, por cuadro. Vacío si está bien. `excluirId` es el campo que se edita (no choca consigo mismo). */
export function problemasDelCampo(datos: DatosDeCampo, campos: readonly CampoAdministrado[], excluirId?: Id): ProblemasDeCampo {
  const problemas: ProblemasDeCampo = {}
  const catalogo = problemaDelCatalogo(datos.catalogo)
  if (catalogo) problemas.catalogo = catalogo
  const nombre = problemaDelNombre(datos.nombre, datos.catalogo, campos, excluirId)
  if (nombre) problemas.nombre = nombre
  if (datos.tipoDato === 'L') {
    const lista = problemaDeLaLista(datos.lista)
    if (lista) problemas.lista = lista
  }
  return problemas
}

// ---------- Qué se puede hacer con un campo en uso ----------

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`

/** Cuánto se usa un campo, en palabras: «2 tipos documentales y 14 documentos». */
export const textoDeUso = (campo: Pick<CampoAdministrado, 'tiposQueLoUsan' | 'documentos'>) =>
  `${plural(campo.tiposQueLoUsan, 'tipo documental', 'tipos documentales')} y ${plural(campo.documentos, 'documento', 'documentos')}`

/** Un campo solo se elimina si no lo usa ningún tipo documental ni ningún documento. Devuelve el motivo si no se puede. */
export function motivoNoSePuedeEliminar(campo: Pick<CampoAdministrado, 'tiposQueLoUsan' | 'documentos'>): string | null {
  if (campo.tiposQueLoUsan === 0 && campo.documentos === 0) return null
  return `No se puede eliminar: está en uso (${textoDeUso(campo)}).`
}

/**
 * Decisión del prototipo: un campo que ya tiene valores guardados en documentos no cambia de tipo de dato (un número
 * guardado como texto, o al revés, dejaría datos sin sentido). Si solo lo usan tipos documentales, sí puede cambiar.
 */
export function motivoNoSePuedeCambiarElTipo(campo: Pick<CampoAdministrado, 'tipoDato' | 'documentos'>, nuevoTipo: TipoDeDato): string | null {
  if (nuevoTipo === campo.tipoDato || campo.documentos === 0) return null
  return `No se puede cambiar el tipo de dato: ${plural(campo.documentos, 'documento ya guardó', 'documentos ya guardaron')} valores de este campo.`
}

// ---------- La tabla: búsqueda, filtro, orden y páginas ----------

export const COLUMNAS_ORDENABLES = ['catalogo', 'nombre', 'tipoDato', 'tiposQueLoUsan', 'documentos', 'opciones'] as const
export type ColumnaCampos = (typeof COLUMNAS_ORDENABLES)[number]

export const OPCIONES_POR_PAGINA = [10, 25, 50, 100] as const

export interface ConsultaDeCampos {
  /** Se busca en el catálogo, el nombre, el tipo de dato y las opciones. Sin tildes ni mayúsculas. */
  texto?: string
  /** Un catálogo, o vacío para todos. */
  catalogo?: string
  orden?: { columna: ColumnaCampos; direccion: 'asc' | 'desc' }
  /** Un campo que va primero, sin importar el orden: el que se acaba de agregar. */
  fijarPrimero?: string
  /** Desde 1. */
  pagina?: number
  porPagina?: number
}

export interface ResultadoDeCampos {
  filas: CampoAdministrado[]
  /** Cuántos campos cumplen la búsqueda y el filtro, en todas las páginas. */
  total: number
  pagina: number
  totalPaginas: number
  /** Posición del primer y del último campo mostrados (0 y 0 si no hay). */
  desde: number
  hasta: number
}

const valorDeOrden = (campo: CampoAdministrado, columna: ColumnaCampos): string | number => {
  switch (columna) {
    case 'catalogo':
      return normalizarTexto(campo.catalogo)
    case 'nombre':
      return normalizarTexto(campo.nombre)
    case 'tipoDato':
      return NOMBRES_TIPO_DE_DATO[campo.tipoDato]
    case 'tiposQueLoUsan':
      return campo.tiposQueLoUsan
    case 'documentos':
      return campo.documentos
    case 'opciones':
      return campo.opciones?.length ?? 0
  }
}

const textoBuscable = (campo: CampoAdministrado) =>
  normalizarTexto([campo.catalogo, campo.nombre, NOMBRES_TIPO_DE_DATO[campo.tipoDato], campo.tipoDato, ...(campo.opciones ?? [])].join(' '))

export function consultarCampos(campos: readonly CampoAdministrado[], consulta: ConsultaDeCampos = {}): ResultadoDeCampos {
  const texto = normalizarTexto(consulta.texto ?? '')
  const filtrados = campos.filter((c) => (!consulta.catalogo || c.catalogo === consulta.catalogo) && (texto === '' || textoBuscable(c).includes(texto)))

  const { columna, direccion } = consulta.orden ?? { columna: 'catalogo' as const, direccion: 'asc' as const }
  const signo = direccion === 'asc' ? 1 : -1
  const ordenados = [...filtrados].sort((a, b) => {
    const [x, y] = [valorDeOrden(a, columna), valorDeOrden(b, columna)]
    if (x !== y) return (x < y ? -1 : 1) * signo
    // Si empatan, siempre por catálogo y nombre: el orden no salta entre una consulta y otra.
    return normalizarTexto(a.catalogo).localeCompare(normalizarTexto(b.catalogo)) || normalizarTexto(a.nombre).localeCompare(normalizarTexto(b.nombre))
  })

  const fijado = consulta.fijarPrimero ? ordenados.findIndex((c) => c.id === consulta.fijarPrimero) : -1
  if (fijado > 0) ordenados.unshift(...ordenados.splice(fijado, 1))

  const porPagina = Math.max(1, consulta.porPagina ?? OPCIONES_POR_PAGINA[0])
  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / porPagina))
  const pagina = Math.min(Math.max(1, consulta.pagina ?? 1), totalPaginas)
  const inicio = (pagina - 1) * porPagina
  const filas = ordenados.slice(inicio, inicio + porPagina)
  return {
    filas,
    total: ordenados.length,
    pagina,
    totalPaginas,
    desde: filas.length === 0 ? 0 : inicio + 1,
    hasta: inicio + filas.length,
  }
}

/** «Mostrando 11 al 20 de 54 registros». */
export const textoDeRango = ({ desde, hasta, total }: Pick<ResultadoDeCampos, 'desde' | 'hasta' | 'total'>) =>
  total === 0 ? 'Mostrando 0 registros' : `Mostrando ${desde} al ${hasta} de ${total} ${total === 1 ? 'registro' : 'registros'}`
