import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { descriptoresDelTipo } from './campos'
import {
  aplicarPegado,
  columnasDelTipo,
  columnasQueNoTraeElArchivo,
  filasDesdeMatriz,
  matrizDePlantilla,
  parsearPegado,
  resumirFilas,
  validarFilas,
  type ColumnaMasiva,
  type ContextoMasivo,
} from './registroMasivo'

const tipo = datos.tiposDocumentales.find((t) => t.id === 'td-contrato-sap') ?? datos.tiposDocumentales[0]!
const solicitud = datos.solicitudes.find((s) => s.estado === 'en_proceso') ?? datos.solicitudes[0]!
const contexto = (existentes = [] as ContextoMasivo['existentes']): ContextoMasivo => ({
  solicitud,
  tipo,
  campos: datos.campos,
  proveedores: datos.proveedores,
  existentes,
})
const columnas = columnasDelTipo(tipo, datos.campos)
const descriptores = descriptoresDelTipo(tipo, datos.campos)

let contador = 0
/** Un valor que el formulario aceptaría para esa columna. */
function valorValido(columna: ColumnaMasiva): string {
  contador += 1
  if (columna.id === 'titulo') return `Documento de prueba ${contador}`
  if (columna.id === 'cantidadPaginas') return '8'
  switch (columna.control) {
    case 'lista':
      return columna.opciones[0] ?? 'x'
    case 'fecha':
      return '15/03/2024'
    case 'numero':
      return String(1000 + contador)
    case 'casilla':
      return 'si'
    case 'proveedor':
      return datos.proveedores[0]!.nombre
    default:
      return `VALOR-${contador}`
  }
}
const filaValida = () => columnas.map(valorValido)
const indiceDe = (id: string) => columnas.findIndex((c) => c.id === id)

describe('las columnas', () => {
  it('son dos fijas (título y páginas) y después los campos del tipo, en su orden; no hay caja ni contenedor', () => {
    expect(columnas.slice(0, 2).map((c) => c.id)).toEqual(['titulo', 'cantidadPaginas'])
    expect(columnas.some((c) => c.id === 'numeroContenedor')).toBe(false)
    expect(columnas.slice(2).map((c) => c.id)).toEqual(descriptores.map((d) => d.clave))
    expect(columnas.slice(2).map((c) => c.obligatoria)).toEqual(descriptores.map((d) => d.obligatorio))
  })

  it('sin tipo solo quedan las fijas', () => {
    expect(columnasDelTipo(undefined, datos.campos)).toHaveLength(2)
  })
})

describe('validar filas', () => {
  it('una fila sin ningún dato no cuenta', () => {
    const [fila] = validarFilas([columnas.map(() => '')], columnas, contexto())
    expect(fila).toEqual({ vacia: true, errores: {}, datos: null })
  })

  it('una fila con todo bien no tiene errores y se convierte en los datos que recibe el repositorio', () => {
    const [fila] = validarFilas([filaValida()], columnas, contexto())
    expect(fila!.errores).toEqual({})
    expect(fila!.datos).toMatchObject({
      solicitudId: solicitud.id,
      tipoDocumentalId: tipo.id,
      gerenciaId: solicitud.gerenciaId,
      cantidadPaginas: 8,
      cajaId: null,
      contenedor: null,
      documentoPadreId: null,
    })
  })

  it('si no escribes el título, el sistema arma uno', () => {
    const fila = filaValida()
    fila[indiceDe('titulo')] = ''
    const [validada] = validarFilas([fila], columnas, contexto())
    expect(validada!.errores).toEqual({})
    expect(validada!.datos!.titulo.length).toBeGreaterThan(0)
  })

  it('un dato obligatorio vacío se marca en su columna, con un mensaje', () => {
    const obligatoria = columnas.find((c, i) => i >= 2 && c.obligatoria && c.control !== 'casilla')
    if (!obligatoria) return
    const fila = filaValida()
    fila[indiceDe(obligatoria.id)] = ''
    const [validada] = validarFilas([fila], columnas, contexto())
    expect(validada!.errores[obligatoria.id]).toMatch(/Completa/)
    expect(validada!.datos).toBeNull()
  })

  it('las páginas son obligatorias y deben ser un número entero; la caja y el contenedor no se piden', () => {
    const sinPaginas = filaValida()
    sinPaginas[indiceDe('cantidadPaginas')] = ''
    const conLetras = filaValida()
    conLetras[indiceDe('cantidadPaginas')] = 'doce'
    const [a, b, c] = validarFilas([sinPaginas, conLetras, filaValida()], columnas, contexto())
    expect(a!.errores.cantidadPaginas).toBeTruthy()
    expect(b!.errores.cantidadPaginas).toMatch(/entero/)
    expect(c!.errores).toEqual({})
  })

  it('sin páginas no se piden las páginas (se cuentan al adjuntar), el título lo arma el sistema, pero lo obligatorio se sigue exigiendo', () => {
    const fila = filaValida()
    fila[indiceDe('cantidadPaginas')] = ''
    fila[indiceDe('titulo')] = ''
    const [validada] = validarFilas([fila], columnas, contexto(), { sinPaginas: true })
    expect(validada!.errores).toEqual({})
    expect(validada!.datos?.cantidadPaginas).toBe(0)
    expect(validada!.datos?.titulo.trim()).not.toBe('')
    // Si es un número con letras, igual se marca.
    fila[indiceDe('cantidadPaginas')] = 'doce'
    expect(validarFilas([fila], columnas, contexto(), { sinPaginas: true })[0]!.errores.cantidadPaginas).toMatch(/entero/)
    // Un campo obligatorio vacío sigue impidiendo guardar.
    const obligatoria = columnas.find((c) => c.obligatoria && c.id !== 'cantidadPaginas')
    if (obligatoria) {
      const sinObligatoria = filaValida()
      sinObligatoria[indiceDe('cantidadPaginas')] = ''
      sinObligatoria[indiceDe(obligatoria.id)] = ''
      const [vacia] = validarFilas([sinObligatoria], columnas, contexto(), { sinPaginas: true })
      expect(vacia!.errores[obligatoria.id]).toBeTruthy()
      expect(vacia!.datos).toBeNull()
    }
  })

  it('una fecha inexistente, un número con letras y una opción que no está en la lista se marcan, en el tipo que los tenga', () => {
    const visto = new Set<string>()
    for (const t of datos.tiposDocumentales) {
      const cols = columnasDelTipo(t, datos.campos)
      const ctx = { ...contexto(), tipo: t }
      for (const [control, malo] of [['fecha', '31/02/2024'], ['numero', 'abc'], ['lista', 'alguna']] as const) {
        const columna = cols.find((c, i) => i >= 2 && c.control === control && (control !== 'lista' || c.opciones.length > 0))
        if (!columna) continue
        const fila = cols.map(valorValido)
        fila[cols.findIndex((c) => c.id === columna.id)] = malo
        const [validada] = validarFilas([fila], cols, ctx)
        expect(validada!.errores[columna.id], `${t.nombre} / ${columna.etiqueta}`).toBeTruthy()
        visto.add(control)
      }
    }
    // Los datos de ejemplo traen al menos un tipo con fecha y uno con lista: la prueba no queda vacía.
    expect(visto.has('fecha') || visto.has('lista') || visto.has('numero')).toBe(true)
  })

  it('una opción de la lista se acepta aunque cambien las mayúsculas', () => {
    const lista = columnas.find((c, i) => i >= 2 && c.control === 'lista' && c.opciones.length > 0)
    if (!lista) return
    const fila = filaValida()
    fila[indiceDe(lista.id)] = lista.opciones[0]!.toUpperCase()
    expect(validarFilas([fila], columnas, contexto())[0]!.errores[lista.id]).toBeUndefined()
  })

  it('un proveedor que no existe se marca; uno que existe se acepta por su nombre o su código', () => {
    const proveedor = columnas.find((c, i) => i >= 2 && c.control === 'proveedor')
    if (!proveedor) return
    const mala = filaValida()
    mala[indiceDe(proveedor.id)] = 'Empresa que no existe'
    const porCodigo = filaValida()
    porCodigo[indiceDe(proveedor.id)] = datos.proveedores[0]!.codigo
    const [a, b] = validarFilas([mala, porCodigo], columnas, contexto())
    expect(a!.errores[proveedor.id]).toMatch(/No existe el proveedor/)
    expect(b!.errores[proveedor.id]).toBeUndefined()
  })

  it('cada fila se valida por separado: las buenas siguen buenas aunque otra tenga errores', () => {
    const mala = filaValida()
    mala[indiceDe('cantidadPaginas')] = '0'
    const validadas = validarFilas([filaValida(), mala, columnas.map(() => ''), filaValida()], columnas, contexto())
    expect(validadas.map((f) => (f.vacia ? 'vacia' : Object.keys(f.errores).length === 0 ? 'ok' : 'error'))).toEqual(['ok', 'error', 'vacia', 'ok'])
    expect(resumirFilas(validadas)).toEqual({ conDatos: 3, validas: 2, conErrores: 1 })
  })

  it('avisa de un documento repetido entre las propias filas, y de uno que ya existe', () => {
    const conIdentificador = descriptores.find((d) => d.identificador)
    if (!conIdentificador) return
    const primera = filaValida()
    const igual = [...primera]
    const [a, b] = validarFilas([primera, igual], columnas, contexto())
    expect(a!.errores).toEqual({})
    expect(Object.values(b!.errores)[0]).toMatch(/Repetido: es igual a la fila 1/)

    // Si ya existe en el sistema, también se avisa.
    const existente = { ...datos.documentos[0]!, tipoDocumentalId: tipo.id, estado: 'publicado' as const, valoresCampos: { ...datos.documentos[0]!.valoresCampos } }
    const { valores } = { valores: primera }
    void valores
    const guardados = validarFilas([primera], columnas, contexto())[0]!.datos!
    const duplicado = { ...existente, ...guardados, id: 'd-existente', codigoBarras: '999999999', estado: 'publicado' as const }
    const [c] = validarFilas([primera], columnas, contexto([duplicado as never]))
    expect(Object.values(c!.errores)[0]).toMatch(/Ya existe un documento igual \(999999999\)/)
  })
})

describe('pegar desde Excel', () => {
  it('separa filas por salto de línea y celdas por tabulador, y descarta la línea final vacía', () => {
    expect(parsearPegado('111\talguna\t11\r\n222\totra\t12\r\n')).toEqual([
      ['111', 'alguna', '11'],
      ['222', 'otra', '12'],
    ])
  })

  it('pone lo pegado desde la celda elegida, agrega filas y no pasa de la última columna', () => {
    const base = [['', '', ''], ['', '', '']]
    const resultado = aplicarPegado(base, [['a', 'b'], ['c', 'd'], ['e', 'f']], 1, 2, 3)
    expect(resultado).toEqual([
      ['', '', ''],
      ['', '', 'a'],
      ['', '', 'c'],
      ['', '', 'e'],
    ])
    expect(base).toEqual([['', '', ''], ['', '', '']])
  })
})

describe('archivos de Excel y plantilla', () => {
  it('con los títulos en la primera fila, acomoda las columnas aunque vengan en otro orden', () => {
    const matriz = [['Páginas', 'Título', 'Otra cosa'], [5, 'Libro 1', 'x'], [7, 'Libro 2', 'y']]
    const filas = filasDesdeMatriz(matriz, columnas)
    expect(filas).toHaveLength(2)
    expect(filas[0]![indiceDe('titulo')]).toBe('Libro 1')
    expect(filas[0]![indiceDe('cantidadPaginas')]).toBe('5')
    expect(filas[1]![indiceDe('cantidadPaginas')]).toBe('7')
    expect(filas[0]).toHaveLength(columnas.length)
  })

  it('avisa qué columnas del tipo no trae el archivo (por ejemplo, uno hecho para otro tipo)', () => {
    const deOtroTipo = [['Título', 'Páginas', 'Columna de otro tipo'], ['Libro', 5, 'x']]
    const faltan = columnasQueNoTraeElArchivo(deOtroTipo, columnas).map((c) => c.id)
    expect(faltan).toEqual(columnas.slice(2).map((c) => c.id))
    // Un archivo completo no tiene faltantes; uno sin títulos se lee por posición y no se avisa.
    expect(columnasQueNoTraeElArchivo([columnas.map((c) => c.etiqueta), columnas.map(() => 'x')], columnas)).toEqual([])
    expect(columnasQueNoTraeElArchivo([['Mi libro', '9']], columnas)).toEqual([])
  })

  it('sin títulos, toma las columnas en el orden de la tabla', () => {
    const filas = filasDesdeMatriz([['Mi libro', '9', 'X-1']], columnas)
    expect(filas[0]!.slice(0, 3)).toEqual(['Mi libro', '9', 'X-1'])
  })

  it('la plantilla trae los títulos de las columnas y una fila de ejemplo', () => {
    const [titulos, ejemplo] = matrizDePlantilla(columnas)
    expect(titulos).toEqual(columnas.map((c) => c.etiqueta))
    expect(ejemplo).toHaveLength(columnas.length)
  })
})

describe('subir las filas válidas', () => {
  it('cada fila válida se guarda como borrador de la solicitud, sin caja ni contenedor', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const validadas = validarFilas([filaValida(), filaValida(), columnas.map(() => '')], columnas, contexto())
    const guardados = []
    for (const fila of validadas) {
      if (!fila.datos) continue
      guardados.push(await sv.documentos.guardar(fila.datos, { usuarioId: 'u-marco', rol: 'auxiliar' }))
    }
    expect(guardados).toHaveLength(2)
    for (const doc of guardados) expect(doc).toMatchObject({ estado: 'borrador', solicitudId: solicitud.id, cajaId: null, contenedor: null, tipoDocumentalId: tipo.id })
    expect(new Set(guardados.map((d) => d.codigoBarras)).size).toBe(2)
    const todos = await listarTodo(sv.documentos, { filtros: { solicitudId: solicitud.id } })
    expect(todos.filter((d) => d.estado === 'borrador').length).toBeGreaterThanOrEqual(2)
  })

  it('el administrador también puede guardar documentos, y queda en el historial con su nombre; el Usuario no', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const fila = validarFilas([filaValida()], columnas, contexto())[0]!.datos!
    const creado = await sv.documentos.guardar(fila, { usuarioId: 'u-paola', rol: 'administrador' })
    expect(creado).toMatchObject({ estado: 'borrador', gestorId: 'u-paola' })
    const eventos = await listarTodo(sv.historial, { filtros: { entidad: 'documento', entidadId: creado.id } })
    expect(eventos.some((e) => e.usuarioId === 'u-paola')).toBe(true)
    await expect(sv.documentos.guardar(fila, { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow(/Supervisor/)
  })
})
