import { normalizarTexto } from '@/lib/texto'
import {
  encontrarDuplicados,
  esCampoPropio,
  idDeCampoPropio,
  type Campo,
  type DatosDocumento,
  type Documento,
  type Proveedor,
  type Solicitud,
  type TipoDocumental,
} from '@/modelo'
import { descriptoresDelTipo, type DescriptorCampo } from './campos'
import { crearEsquema, datosAValores, leerValor, tituloSugerido, valoresADatos } from './formulario'

/**
 * Registro masivo: muchos documentos de un mismo tipo y de una misma solicitud, pegados desde Excel. Entran como borrador, sin
 * caja ni contenedor: esos dos datos se completan al revisar cada borrador en «Crear documento».
 * Todo está aquí como funciones puras: las reglas son las mismas del formulario de «Crear documento» (`crearEsquema`), así que
 * lo que vale en uno vale en el otro.
 */

export interface ColumnaMasiva {
  /** `titulo`, `cantidadPaginas`, `numeroContenedor` o la clave del campo del tipo. */
  id: string
  etiqueta: string
  obligatoria: boolean
  control: DescriptorCampo['control'] | 'entero'
  opciones: string[]
  ejemplo?: string
}

const FIJAS: ColumnaMasiva[] = [
  { id: 'titulo', etiqueta: 'Título', obligatoria: false, control: 'texto', opciones: [], ejemplo: 'Si lo dejas vacío, el sistema arma uno' },
  { id: 'cantidadPaginas', etiqueta: 'Páginas', obligatoria: true, control: 'entero', opciones: [], ejemplo: '12' },
]

/** Las columnas de la tabla: dos fijas y después los campos del tipo documental, en su orden. */
export function columnasDelTipo(tipo: TipoDocumental | undefined, campos: readonly Campo[]): ColumnaMasiva[] {
  return [
    ...FIJAS,
    ...descriptoresDelTipo(tipo, campos).map((d) => ({
      id: d.clave as string,
      etiqueta: d.etiqueta,
      obligatoria: d.obligatorio,
      control: d.control,
      opciones: d.opciones,
      ...(d.ejemplo ? { ejemplo: d.ejemplo } : {}),
    })),
  ]
}

export interface ContextoMasivo {
  solicitud: Solicitud
  tipo: TipoDocumental
  campos: readonly Campo[]
  proveedores: readonly Proveedor[]
  /** Los documentos que ya existen, para avisar de duplicados. */
  existentes: readonly Documento[]
}

export interface FilaValidada {
  /** Una fila sin ningún dato no cuenta: ni se valida ni se sube. */
  vacia: boolean
  /** Un mensaje por columna con problema. */
  errores: Record<string, string>
  /** Lo que se envía al repositorio. Solo está si la fila no tiene errores. */
  datos: DatosDocumento | null
}

const esVacia = (fila: readonly string[]) => fila.every((celda) => celda.trim() === '')

const comoCasilla = (texto: string): string | null => {
  const t = normalizarTexto(texto)
  if (['si', 'true', '1', 'x', 'verdadero'].includes(t)) return 'true'
  if (['no', 'false', '0', 'falso'].includes(t)) return 'false'
  return null
}

/** Pasa lo escrito en las celdas a los valores del formulario normal. Lo que no se entiende queda tal cual, para que se marque. */
function construirValores(fila: readonly string[], columnas: readonly ColumnaMasiva[], descriptores: readonly DescriptorCampo[], contexto: ContextoMasivo) {
  const { solicitud, tipo } = contexto
  const valores = datosAValores({
    datos: {
      gerenciaId: solicitud.gerenciaId,
      tipoDocumentalId: tipo.id,
      formato: solicitud.formato,
      nivelSeguridad: solicitud.nivelSeguridad,
      seDigitaliza: true,
      seEscanea: solicitud.formato === 'fisico',
      version: 'original',
    },
    caja: null,
    tipoContenedorPorDefecto: '',
    descriptores,
  })
  const extra: Record<string, string> = {}

  columnas.forEach((columna, i) => {
    const texto = (fila[i] ?? '').trim()
    if (columna.id === 'titulo') return
    if (columna.id === 'cantidadPaginas') {
      valores.cantidadPaginas = texto
      return
    }
    const descriptor = descriptores.find((d) => d.clave === columna.id)
    if (!descriptor || texto === '') return
    let valor = texto
    if (descriptor.control === 'lista') {
      valor = descriptor.opciones.find((o) => normalizarTexto(o) === normalizarTexto(texto)) ?? texto
    } else if (descriptor.control === 'casilla') {
      valor = comoCasilla(texto) ?? texto
    } else if (descriptor.control === 'proveedor') {
      const buscado = normalizarTexto(texto)
      const proveedor = contexto.proveedores.find((p) => [p.id, p.codigo, p.nombre, p.empresa].some((x) => normalizarTexto(x) === buscado))
      if (!proveedor) {
        extra[columna.id] = `No existe el proveedor «${texto}».`
        return
      }
      valor = proveedor.id
    }
    if (esCampoPropio(descriptor.clave)) valores.valoresCampos[idDeCampoPropio(descriptor.clave)] = valor
    else (valores as unknown as Record<string, string>)[descriptor.clave] = valor
  })

  const titulo = (fila[columnas.findIndex((c) => c.id === 'titulo')] ?? '').trim()
  valores.titulo = titulo || tituloSugerido(tipo, valores)
  return { valores, extra }
}

/** Valida todas las filas con las reglas del formulario, y avisa de duplicados con lo que ya existe y entre las propias filas. */
export function validarFilas(
  filas: readonly (readonly string[])[],
  columnas: readonly ColumnaMasiva[],
  contexto: ContextoMasivo,
  /** Con `sinPaginas`, todo lo obligatorio se exige menos las páginas: se cuentan al adjuntar el archivo. */
  opciones: { sinPaginas?: boolean } = {},
): FilaValidada[] {
  const descriptores = descriptoresDelTipo(contexto.tipo, contexto.campos)
  const esquema = crearEsquema({ modo: 'registro', descriptores, exigeMotivoDuplicado: false, exigePaginas: !opciones.sinPaginas })
  const vistos = new Map<string, number>()
  const identificadores = descriptores.filter((d) => d.identificador)

  return filas.map((fila, indice) => {
    if (esVacia(fila)) return { vacia: true, errores: {}, datos: null }
    const { valores, extra } = construirValores(fila, columnas, descriptores, contexto)
    const errores: Record<string, string> = { ...extra }

    const resultado = esquema.safeParse(valores)
    if (!resultado.success) {
      for (const problema of resultado.error.issues) {
        const [raiz, sub] = problema.path
        // La caja y el contenedor no se piden aquí: se completan al revisar cada borrador.
        if (raiz === 'cajaId' || raiz === 'tipoContenedor' || raiz === 'numeroContenedor') continue
        const id = raiz === 'valoresCampos' ? `valoresCampos.${String(sub)}` : String(raiz)
        const columna = columnas.some((c) => c.id === id) ? id : '_'
        errores[columna] ??= problema.message
      }
    }

    const datos = valoresADatos(valores, { solicitudId: contexto.solicitud.id, documentoPadreId: null, descriptores })

    if (Object.keys(errores).length === 0 && identificadores.length > 0) {
      const columnaAviso = identificadores[0]!.clave as string
      const duplicado = encontrarDuplicados(datos, contexto.existentes, contexto.tipo)[0]
      if (duplicado) errores[columnaAviso] = `Ya existe un documento igual (${duplicado.codigoBarras}).`
      else {
        const llave = identificadores.map((d) => normalizarTexto(leerValor(valores, d.clave))).join('|')
        const primero = vistos.get(llave)
        if (llave.replaceAll('|', '') !== '' && primero !== undefined) errores[columnaAviso] = `Repetido: es igual a la fila ${primero + 1}.`
        else vistos.set(llave, indice)
      }
    }
    return { vacia: false, errores, datos: Object.keys(errores).length === 0 ? datos : null }
  })
}

export interface ResumenMasivo {
  conDatos: number
  validas: number
  conErrores: number
}

export function resumirFilas(validadas: readonly FilaValidada[]): ResumenMasivo {
  const conDatos = validadas.filter((f) => !f.vacia)
  const validas = conDatos.filter((f) => Object.keys(f.errores).length === 0).length
  return { conDatos: conDatos.length, validas, conErrores: conDatos.length - validas }
}

// ---------- Pegar desde Excel y leer archivos ----------

/** El texto que copia Excel: filas separadas por salto de línea y celdas por tabulador. */
export function parsearPegado(texto: string): string[][] {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n')
  while (lineas.length > 0 && lineas[lineas.length - 1] === '') lineas.pop()
  return lineas.map((linea) => linea.split('\t').map((celda) => celda.trim()))
}

/** Pone lo pegado desde la celda (fila, columna) hacia abajo y a la derecha, agregando filas si hacen falta. */
export function aplicarPegado(filas: readonly (readonly string[])[], pegado: readonly (readonly string[])[], desdeFila: number, desdeColumna: number, columnas: number): string[][] {
  const nuevas = filas.map((f) => [...f])
  pegado.forEach((celdas, i) => {
    const fila = desdeFila + i
    while (nuevas.length <= fila) nuevas.push(Array<string>(columnas).fill(''))
    celdas.forEach((celda, j) => {
      const columna = desdeColumna + j
      if (columna < columnas) nuevas[fila]![columna] = celda
    })
  })
  return nuevas
}

/**
 * Las filas de un archivo de Excel, ya acomodadas en las columnas de la tabla. Si la primera fila trae los títulos de las
 * columnas se usan para acomodar (aunque vengan en otro orden); si no, se toman en el orden de la tabla.
 */
export function filasDesdeMatriz(matriz: readonly (readonly unknown[])[], columnas: readonly ColumnaMasiva[]): string[][] {
  const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())
  const [primera = [], ...resto] = matriz
  const titulos = primera.map((c) => normalizarTexto(texto(c)))
  const posiciones = columnas.map((c) => titulos.indexOf(normalizarTexto(c.etiqueta)))
  const traeTitulos = posiciones.some((p) => p >= 0)
  const cuerpo = traeTitulos ? resto : matriz
  return cuerpo.map((fila) => columnas.map((_, i) => texto(fila[traeTitulos ? (posiciones[i] ?? -1) : i])))
}

/**
 * Las columnas de la tabla que el archivo no trae, por su título. Solo tiene sentido si la primera fila son títulos; si no
 * hay ninguno que coincida (un archivo sin títulos), devuelve una lista vacía porque se leyó por posición.
 */
export function columnasQueNoTraeElArchivo(matriz: readonly (readonly unknown[])[], columnas: readonly ColumnaMasiva[]): ColumnaMasiva[] {
  const [primera = []] = matriz
  const titulos = primera.map((c) => normalizarTexto(c === null || c === undefined ? '' : String(c)))
  const traen = columnas.map((c) => titulos.includes(normalizarTexto(c.etiqueta)))
  if (!traen.some(Boolean)) return []
  return columnas.filter((_, i) => !traen[i])
}

/** La plantilla para descargar: los títulos de las columnas y una fila de ejemplo. */
export function matrizDePlantilla(columnas: readonly ColumnaMasiva[]): string[][] {
  return [columnas.map((c) => c.etiqueta), columnas.map((c) => c.ejemplo ?? (c.opciones[0] ?? ''))]
}

