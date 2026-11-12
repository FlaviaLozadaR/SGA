import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento } from '@/modelo'
import {
  buscarPorCodigos,
  clasificarValor,
  CABECERA_DEL_INFORME,
  contenidoTxt,
  detectarColumna,
  extraerValores,
  filasDelInforme,
  limpiarNombreDeArchivo,
  nombreDelArchivo,
  planDeDescarga,
  resumenDeTitulos,
} from './auditoria'

// ---------- Fixtures ----------

const doc = (id: string, overrides: Partial<Documento> = {}): Documento => ({
  id,
  codigoBarras: `01423${id.slice(-4)}`,
  solicitudId: 's-380',
  titulo: `Documento ${id}`,
  clase: null,
  tipoDocumentalId: 'td-bm',
  gerenciaId: 'g-sup',
  numeroPedido: '4500123789',
  numeroBoletin: null,
  detalleBoletin: null,
  ges: '4500000121',
  contratoMarco: null,
  proveedorId: null,
  fechaInicio: null,
  fechaFinal: null,
  formato: 'fisico',
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  cantidadPaginas: 10,
  estado: 'publicado',
  nivelSeguridad: 'corporativa',
  cajaId: 'cx-380',
  contenedor: 'Sobre 01',
  loteId: null,
  gestorId: 'u-marco',
  fechaRegistro: '2026-10-08',
  documentoPadreId: null,
  valoresCampos: {},
  codigoDocumento: null,
  fechaDocumento: '2026-10-01',
  folio: null,
  observaciones: null,
  tema: null,
  motivoDuplicado: null,
  ...overrides,
})

const docs = [
  doc('d-0001', { numeroPedido: '4500123789', estado: 'publicado', cajaId: 'cx-380' }),
  doc('d-0002', { numeroPedido: '4500123789', estado: 'publicado', cajaId: 'cx-380' }),
  doc('d-0003', { numeroPedido: '4500134410', estado: 'publicado', cajaId: 'cx-355' }),
  doc('d-0004', { numeroPedido: '4500134410', estado: 'borrador', cajaId: 'cx-380' }),
  doc('d-0005', { numeroPedido: '4500999999', estado: 'publicado', cajaId: 'cx-401' }),
]

// ---------- detectarColumna ----------

describe('detectarColumna', () => {
  it('detecta cabecera "Número de pedido" como numeroPedido', () => {
    const filas = [['Número de pedido'], ['4500123789']]
    const result = detectarColumna(filas)
    expect(result).toEqual({ indice: 0, tipo: 'numeroPedido' })
  })

  it('detecta variantes de cabecera de pedido (mayúsculas, tildes)', () => {
    expect(detectarColumna([['PEDIDO'], ['4500123789']])).toEqual({ indice: 0, tipo: 'numeroPedido' })
    expect(detectarColumna([['Nro. Pedido'], ['4500123789']])).toEqual({ indice: 0, tipo: 'numeroPedido' })
  })

  it('detecta cabecera "Caja" como caja', () => {
    const filas = [['Código de caja'], ['013000515']]
    expect(detectarColumna(filas)).toEqual({ indice: 0, tipo: 'caja' })
  })

  it('usa heurística cuando no hay cabecera reconocible pero los valores son pedidos (45xxxxxxxx)', () => {
    const filas = [['4500123789'], ['4500134410']]
    expect(detectarColumna(filas)).toEqual({ indice: 0, tipo: 'numeroPedido' })
  })

  it('usa heurística para cajas (9 dígitos)', () => {
    const filas = [['013000515'], ['013000516']]
    expect(detectarColumna(filas)).toEqual({ indice: 0, tipo: 'caja' })
  })

  it('detecta la columna correcta en un archivo de varias columnas', () => {
    const filas = [['Código', 'Pedido', 'Fecha'], ['X-1', '4500123789', '2026-01-01']]
    const result = detectarColumna(filas)
    expect(result).toEqual({ indice: 1, tipo: 'numeroPedido' })
  })

  it('devuelve null si no encuentra columna reconocible', () => {
    const filas = [['Nombre', 'Apellido'], ['Juan', 'Pérez']]
    expect(detectarColumna(filas)).toBeNull()
  })

  it('devuelve null para filas vacías', () => {
    expect(detectarColumna([])).toBeNull()
  })
})

// ---------- extraerValores ----------

describe('extraerValores', () => {
  it('extrae valores únicos de la columna indicada', () => {
    const filas = [['Pedido'], ['4500123789'], ['4500134410'], ['4500123789']]
    const columna = { indice: 0, tipo: 'numeroPedido' as const }
    expect(extraerValores(filas, columna)).toEqual(['4500123789', '4500134410'])
  })

  it('omite la primera fila si es un encabezado de texto', () => {
    const filas = [['Número de pedido'], ['4500123789'], ['4500134410']]
    const columna = { indice: 0, tipo: 'numeroPedido' as const }
    const result = extraerValores(filas, columna)
    expect(result).not.toContain('Número de pedido')
    expect(result).toEqual(['4500123789', '4500134410'])
  })

  it('no omite la primera fila si es un número (sin encabezado)', () => {
    const filas = [['4500123789'], ['4500134410']]
    const columna = { indice: 0, tipo: 'numeroPedido' as const }
    expect(extraerValores(filas, columna)).toEqual(['4500123789', '4500134410'])
  })

  it('descarta celdas vacías', () => {
    const filas = [['Pedido'], ['4500123789'], [''], ['4500134410']]
    const columna = { indice: 0, tipo: 'numeroPedido' as const }
    expect(extraerValores(filas, columna)).toEqual(['4500123789', '4500134410'])
  })
})

// ---------- Búsqueda por varios tipos de código ----------

const cajaDe = (id: string, numero: string) => ({ ...datos.cajas[0]!, id, numero })
const cocidoDe = (id: string, codigo: string, cajaId: string, texto: string) => ({
  id,
  codigo,
  cajaId,
  texto,
  estado: 'temporal' as const,
  codigoProvisional: codigo,
  unificadoEnId: null,
  fechaCreacion: '2026-11-05',
})
const contexto = (documentos: Documento[]) => ({
  documentos,
  cajas: [cajaDe('cx-380', '013000380'), cajaDe('cx-381', '023000381')],
  contenedores: [cocidoDe('ct-1', '043000001', 'cx-380', 'Sobre 01')],
})

describe('clasificarValor', () => {
  const ctx = contexto(docs)

  it('reconoce pedidos, códigos de documento, cajas y cocidos mezclados', () => {
    expect(clasificarValor('4500123789', ctx)).toBe('pedido')
    expect(clasificarValor(docs[0]!.codigoBarras, ctx)).toBe('documento')
    expect(clasificarValor('013000380', ctx)).toBe('caja')
    expect(clasificarValor('023000381', ctx)).toBe('caja')
    expect(clasificarValor('043000001', ctx)).toBe('cocido')
  })

  it('por su forma, aunque no exista: 014… documento, 013…/023… caja, 043… cocido, 45… pedido', () => {
    expect(clasificarValor('014239999', ctx)).toBe('documento')
    expect(clasificarValor('013999999', ctx)).toBe('caja')
    expect(clasificarValor('043999999', ctx)).toBe('cocido')
    expect(clasificarValor('4599999999', ctx)).toBe('pedido')
    expect(clasificarValor('hola', ctx)).toBe('desconocido')
    expect(clasificarValor('123', ctx)).toBe('desconocido')
  })
})

describe('buscarPorCodigos', () => {
  const ctx = contexto(docs)

  it('devuelve los documentos publicados por número de pedido', () => {
    const resultado = buscarPorCodigos(['4500123789'], ctx)
    expect(resultado).toHaveLength(1)
    expect(resultado[0]!.tipo).toBe('pedido')
    expect(resultado[0]!.documentos.map((d) => d.id)).toEqual(['d-0001', 'd-0002'])
  })

  it('no incluye documentos que no son publicados, y dice por qué no hay nada', () => {
    const resultado = buscarPorCodigos(['4500134410'], ctx)
    // d-0003 es publicado, d-0004 es borrador
    expect(resultado[0]!.documentos.map((d) => d.id)).toEqual(['d-0003'])
    const soloBorrador = buscarPorCodigos(['4500777777'], contexto([doc('d-0099', { numeroPedido: '4500777777', estado: 'borrador' })]))
    expect(soloBorrador[0]!.documentos).toEqual([])
    expect(soloBorrador[0]!.motivoSinResultados).toMatch(/ninguno está publicado/)
  })

  it('un valor sin coincidencia queda vacío, con su motivo', () => {
    const resultado = buscarPorCodigos(['4500000000'], ctx)
    expect(resultado[0]!.documentos).toHaveLength(0)
    expect(resultado[0]!.motivoSinResultados).toMatch(/No hay documentos con este número de pedido/)
  })

  it('un código de documento trae ese documento (y avisa si no está publicado)', () => {
    const borrador = doc('d-0050', { estado: 'borrador' })
    const resultado = buscarPorCodigos([docs[0]!.codigoBarras, borrador.codigoBarras, '014239999'], contexto([...docs, borrador]))
    expect(resultado[0]!.documentos.map((d) => d.id)).toEqual(['d-0001'])
    expect(resultado[1]!.documentos).toEqual([])
    expect(resultado[1]!.motivoSinResultados).toMatch(/está borrador/)
    expect(resultado[2]!.motivoSinResultados).toMatch(/No existe un documento/)
  })

  it('el número de una caja trae todos sus documentos publicados', () => {
    const resultado = buscarPorCodigos(['013000380', '023000381'], ctx)
    expect(resultado[0]!.tipo).toBe('caja')
    expect(resultado[0]!.documentos.map((d) => d.id)).toEqual(['d-0001', 'd-0002'])
    expect(resultado[1]!.motivoSinResultados).toMatch(/no tiene documentos/)
  })

  it('el código de un cocido trae los documentos publicados de ese cocido', () => {
    const resultado = buscarPorCodigos(['043000001'], contexto([...docs, doc('d-0060', { cajaId: 'cx-380', contenedor: 'Sobre 02' })]))
    expect(resultado[0]!.tipo).toBe('cocido')
    // Los de la caja cx-380 están en «Sobre 01»; d-0060 es de otro cocido de la misma caja, y d-0003 es de otra caja.
    expect(resultado[0]!.documentos.map((d) => d.id)).toEqual(['d-0001', 'd-0002'])
    expect(buscarPorCodigos(['043999999'], ctx)[0]!.motivoSinResultados).toMatch(/No existe un cocido/)
  })

  it('un valor que no es ninguna cosa conocida lo dice', () => {
    const resultado = buscarPorCodigos(['hola'], ctx)
    expect(resultado[0]!.tipo).toBe('desconocido')
    expect(resultado[0]!.motivoSinResultados).toMatch(/No se reconoce/)
  })

  it('devuelve todos los valores en el orden de la planilla, mezclados', () => {
    const resultado = buscarPorCodigos(['043000001', '4500134410', '013000380', 'xyz'], ctx)
    expect(resultado.map((r) => r.clave)).toEqual(['043000001', '4500134410', '013000380', 'xyz'])
    expect(resultado.map((r) => r.tipo)).toEqual(['cocido', 'pedido', 'caja', 'desconocido'])
  })

  it('una columna de códigos mezclados se detecta por su cabecera o por los valores', () => {
    expect(detectarColumna([['Código AC'], ['013000380'], ['4500123789']])).toEqual({ indice: 0, tipo: 'codigo' })
    expect(detectarColumna([['AC'], ['013000380']])).toEqual({ indice: 0, tipo: 'codigo' })
    expect(detectarColumna([['4500123789'], ['013000380'], ['043000001']])).toEqual({ indice: 0, tipo: 'codigo' })
  })
})

// ---------- Nombre de los archivos ----------

describe('nombreDelArchivo', () => {
  it('el valor buscado y .pdf cuando hay un solo documento', () => {
    expect(nombreDelArchivo('4500134410', 0, 1)).toBe('4500134410.pdf')
  })

  it('agrega _1, _2, _3 cuando hay varios documentos para el mismo valor', () => {
    expect(nombreDelArchivo('4500123789', 0, 3)).toBe('4500123789_1.pdf')
    expect(nombreDelArchivo('4500123789', 1, 3)).toBe('4500123789_2.pdf')
    expect(nombreDelArchivo('4500123789', 2, 3)).toBe('4500123789_3.pdf')
    expect(nombreDelArchivo('4500123789', 1, 2)).toBe('4500123789_2.pdf')
  })

  it('la extensión se puede cambiar (ficha de texto)', () => {
    expect(nombreDelArchivo('4500134410', 0, 1, 'txt')).toBe('4500134410.txt')
  })

  it('limpia lo que Windows no admite en un nombre de archivo', () => {
    expect(limpiarNombreDeArchivo('45/001:23*?')).toBe('45-001-23--')
    expect(limpiarNombreDeArchivo('  CM  2026.  ')).toBe('CM 2026')
    expect(nombreDelArchivo('A/B', 0, 1)).toBe('A-B.pdf')
    expect(nombreDelArchivo('???', 0, 1)).toBe('---.pdf')
    expect(nombreDelArchivo('', 0, 1)).toBe('documento.pdf')
  })
})

describe('planDeDescarga', () => {
  const filas = [
    { clave: '4500123789', documentos: [doc('d-0002', { documentoPadreId: 'd-0001' }), doc('d-0003'), doc('d-0001')] },
    { clave: '4500999999', documentos: [doc('d-0004', { numeroPedido: '4500999999' })] },
    { clave: '4500000000', documentos: [] },
  ]

  it('da un nombre a cada documento: el adjunto va justo después de su principal', () => {
    const plan = planDeDescarga(filas)
    expect(plan.map((p) => [p.documento.id, p.nombre])).toEqual([
      ['d-0001', '4500123789_1'],
      ['d-0002', '4500123789_2'],
      ['d-0003', '4500123789_3'],
      ['d-0004', '4500999999'],
    ])
  })

  it('un valor sin documentos no genera archivos', () => {
    expect(planDeDescarga(filas).some((p) => p.clave === '4500000000')).toBe(false)
  })

  it('un documento que le toca a dos valores (su pedido y su caja) sale una sola vez, y el informe lo dice', () => {
    const compartido = doc('d-0021', { numeroPedido: '4500555555' })
    const dos = [
      { clave: '4500555555', tipo: 'pedido' as const, documentos: [compartido] },
      { clave: '013000380', tipo: 'caja' as const, documentos: [compartido, doc('d-0022')] },
    ]
    const plan = planDeDescarga(dos)
    expect(plan.map((p) => [p.clave, p.documento.id, p.nombre])).toEqual([
      ['4500555555', 'd-0021', '4500555555'],
      ['013000380', 'd-0022', '013000380'],
    ])
    const informe = filasDelInforme(plan, dos, new Map(), datos.tiposDocumentales, () => '', () => '')
    const repetida = informe.find((f) => f[0] === '013000380' && f[CABECERA_DEL_INFORME.indexOf('Código de barras')] === compartido.codigoBarras)!
    expect(repetida[CABECERA_DEL_INFORME.indexOf('Observación')]).toBe('Ya incluido con el valor 4500555555')
  })

  it('ningún nombre se repite en el ZIP, aunque dos valores se limpien igual', () => {
    const plan = planDeDescarga([
      { clave: 'A/B', documentos: [doc('d-0011')] },
      { clave: 'A-B', documentos: [doc('d-0012')] },
      { clave: 'a-b', documentos: [doc('d-0013')] },
    ])
    const nombres = plan.map((p) => p.nombre.toLowerCase())
    expect(new Set(nombres).size).toBe(3)
    expect(plan.map((p) => p.nombre)).toEqual(['A-B', 'A-B_2', 'a-b_3'])
  })
})

describe('el informe del ZIP', () => {
  const filas = [
    { clave: '4500123789', tipo: 'pedido' as const, documentos: [doc('d-0001', { cajaId: 'cx-1', contenedor: 'Cocido 01' }), doc('d-0002', { documentoPadreId: 'd-0001', cajaId: 'cx-1', contenedor: 'Cocido 01' })] },
    { clave: '4500000000', tipo: 'pedido' as const, documentos: [], motivoSinResultados: 'No hay documentos publicados con este valor' },
  ]
  const plan = planDeDescarga(filas)
  const resultados = new Map([
    ['d-0001', { formato: 'pdf' as const, observacion: '' }],
    ['d-0002', { formato: 'ficha' as const, observacion: 'El documento no tiene imagen escaneada.' }],
  ])
  const informe = filasDelInforme(plan, filas, resultados, datos.tiposDocumentales, (id) => (id === 'cx-1' ? '013000642' : ''), (d) => (d.documentoPadreId === 'd-0001' ? '014230001' : ''))

  it('tiene una cabecera, una fila por documento y una por cada valor sin resultados', () => {
    expect(informe[0]).toEqual([...CABECERA_DEL_INFORME])
    expect(informe).toHaveLength(1 + 2 + 1)
    for (const fila of informe) expect(fila).toHaveLength(CABECERA_DEL_INFORME.length)
  })

  it('cada fila dice el nombre final del archivo (con su extensión), el documento y su caja', () => {
    const [principal, adjunto] = [informe[1]!, informe[2]!]
    const col = (nombre: (typeof CABECERA_DEL_INFORME)[number]) => CABECERA_DEL_INFORME.indexOf(nombre)
    expect(principal.slice(0, 5)).toEqual(['4500123789', 'Pedido', '4500123789_1.pdf', '014230001', ''])
    expect(principal[col('Caja')]).toBe('013000642')
    expect(principal[col('Contenedor')]).toBe('Cocido 01')
    expect(principal[col('Contenido del archivo')]).toBe('PDF escaneado')
    expect(adjunto.slice(0, 5)).toEqual(['4500123789', 'Pedido', '4500123789_2.txt', '014230002', '014230001'])
    expect(adjunto[col('Contenido del archivo')]).toBe('Ficha de texto (sin imagen)')
    expect(adjunto[col('Observación')]).toBe('El documento no tiene imagen escaneada.')
  })

  it('el valor sin documentos queda anotado, para que el auditor sepa que se buscó y no hubo nada', () => {
    const ultima = informe.at(-1)!
    expect(ultima[0]).toBe('4500000000')
    expect(ultima[CABECERA_DEL_INFORME.indexOf('Observación')]).toMatch(/No hay documentos publicados/)
  })
})

describe('títulos de una fila', () => {
  it('con pocos, todos; con muchos, los primeros y «y N más»', () => {
    expect(resumenDeTitulos([])).toBe('—')
    expect(resumenDeTitulos(['A'])).toBe('A')
    expect(resumenDeTitulos(['A', 'B'])).toBe('A · B')
    expect(resumenDeTitulos(['A', 'B', 'C'])).toBe('A · B y 1 más')
    expect(resumenDeTitulos(['A', 'B', 'C', 'D', 'E'])).toBe('A · B y 3 más')
    expect(resumenDeTitulos(['A', 'B', 'C', 'D'], 1)).toBe('A y 3 más')
  })
})

describe('HES en las fichas descargadas', () => {
  it('la ficha dice HES (no «Orden de servicio»), con el valor del campo propio o el dato fijo', () => {
    const base = datos.documentos[0]!
    const ficha = (extra: object) => contenidoTxt({ ...base, ...extra } as never, datos.tiposDocumentales)
    expect(ficha({ valoresCampos: { 'c-hes': '1000001909' }, ges: '4500000121' })).toContain('HES: 1000001909')
    expect(ficha({ valoresCampos: {}, ges: '4500000121' })).toContain('HES: 4500000121')
    expect(ficha({ valoresCampos: {}, ges: null })).toContain('HES: —')
    expect(ficha({})).not.toMatch(/Orden de servicio|GES/)
  })
})
