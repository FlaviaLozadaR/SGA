import { describe, expect, it } from 'vitest'
import type { Documento } from '@/modelo'
import type { ContextoDeDescarga } from './descargaMasiva'
import {
  activosDeCelda,
  alternarCandidato,
  alternarExclusion,
  camposParaCruzar,
  candidatosDeCelda,
  claveDeCelda,
  criterioEjecutado,
  columnaDeTipoDocumental,
  columnasPorDocumento,
  cruzar,
  documentosDelCruce,
  excelEnriquecido,
  normalizarClave,
  resumenDelCruce,
  SIN_DECISIONES,
  tablaDeFaltantes,
  tablaDesdeMatriz,
  tablaDesdeTexto,
  tiposQueNoExisten,
  universoDeCruce,
  UNIVERSO_COMPLETO,
} from './cruceDeExcel'

const ctx = {
  gerencias: [],
  tipos: [
    { id: 't1', nombre: 'Financiera y Contable › Asiento Contable', grupo: 'Financiera y Contable', subtipo: 'Asiento Contable', visibleEnSelector: true, campos: [{ campoId: 'c-no-asiento-contable' }, { campoId: 'c-gestion' }] },
    { id: 't2', nombre: 'Contractual › Cartas', grupo: 'Contractual', subtipo: 'Cartas', campos: [{ campoId: 'c-gestion' }] },
    { id: 't3', nombre: 'Oculto', grupo: 'Oculto', subtipo: 'Oculto', visibleEnSelector: false, campos: [{ campoId: 'c-secreto' }] },
  ],
  carpetas: [],
  cajas: [],
  solicitudes: [
    { id: 's1', codigoGenerico: '2026-0001', estado: 'en_proceso', formato: 'fisico' },
    { id: 's2', codigoGenerico: '2026-0002', estado: 'completada', formato: 'fisico' },
  ],
  campos: [
    { id: 'c-no-asiento-contable', nombre: 'No. Asiento Contable' },
    { id: 'c-gestion', nombre: 'Gestión' },
    { id: 'c-secreto', nombre: 'Secreto' },
  ],
} as unknown as ContextoDeDescarga

const doc = (id: string, extra: Partial<Documento> = {}) =>
  ({ id, codigoBarras: `00000${id}`, codigoDocumento: `DOC-FIN-000${id}`, titulo: `Asiento ${id}`, tipoDocumentalId: 't1', gerenciaId: 'g1', solicitudId: 's1', estado: 'por_digitalizar', formato: 'fisico', fechaRegistro: '2026-03-01', valoresCampos: {}, ...extra }) as unknown as Documento

describe('leer el Excel', () => {
  it('toma la primera fila como títulos y descarta filas vacías', () => {
    const t = tablaDesdeMatriz([['Destino', 'Tipo', 'Codigo'], ['Cochabamba', 'Nacional', 'CBB'], ['', '', ''], ['La Paz', 'Nacional', 'LPB']])!
    expect(t.columnas).toEqual(['Destino', 'Tipo', 'Codigo'])
    expect(t.filas).toEqual([['Cochabamba', 'Nacional', 'CBB'], ['La Paz', 'Nacional', 'LPB']])
  })

  it('salta filas vacías al principio, rellena títulos vacíos y numera los repetidos', () => {
    const t = tablaDesdeMatriz([[], ['A', '', 'A'], ['1', '2', '3']])!
    expect(t.columnas).toEqual(['A', 'Columna 2', 'A (2)'])
  })

  it('quita las columnas sin título ni datos y rellena celdas que faltan', () => {
    const t = tablaDesdeMatriz([['A', '', 'C'], ['1', '', '3'], ['4']])!
    expect(t.columnas).toEqual(['A', 'C'])
    expect(t.filas).toEqual([['1', '3'], ['4', '']])
  })

  it('un archivo sin datos no da tabla', () => {
    expect(tablaDesdeMatriz([])).toBeNull()
    expect(tablaDesdeMatriz([['', ''], ['', '']])).toBeNull()
    expect(tablaDesdeTexto('  \n ')).toBeNull()
  })

  it('lee lo pegado desde Excel (tabulaciones) y también punto y coma o coma', () => {
    expect(tablaDesdeTexto('A\tB\r\n1\t2\r\n3\t4')!.filas).toEqual([['1', '2'], ['3', '4']])
    expect(tablaDesdeTexto('A;B\n1;2')!.columnas).toEqual(['A', 'B'])
    expect(tablaDesdeTexto('A,B\n"1","2"')!.filas).toEqual([['1', '2']])
  })

  it('convierte números y fechas en texto', () => {
    const t = tablaDesdeMatriz([['N', 'F'], [123, new Date('2026-03-05T00:00:00Z')]])!
    expect(t.filas[0]).toEqual(['123', '2026-03-05'])
  })
})

describe('comparar claves', () => {
  it('la coincidencia flexible ignora espacios, ceros a la izquierda, acentos y mayúsculas', () => {
    expect(normalizarClave(' 00123 ', true)).toBe('123')
    expect(normalizarClave('DOC FIN 0001', true)).toBe('docfin0001')
    expect(normalizarClave('Gestión', true)).toBe('gestion')
    expect(normalizarClave('0', true)).toBe('0')
  })

  it('sin coincidencia flexible solo recorta y ignora mayúsculas/acentos', () => {
    expect(normalizarClave(' 00123 ', false)).toBe('00123')
    expect(normalizarClave('A B', false)).toBe('a b')
  })
})

describe('con qué campo se cruza', () => {
  it('ofrece los datos fijos y los campos de los tipos visibles, sin repetir ni mostrar los ocultos', () => {
    const campos = camposParaCruzar(ctx)
    const etiquetas = campos.map((c) => c.etiqueta)
    expect(etiquetas.slice(0, 3)).toEqual(['Código de Documento', 'Código de Barras', 'Código de Solicitud'])
    expect(etiquetas).toContain('No. Asiento Contable')
    expect(etiquetas.filter((e) => e === 'Gestión')).toHaveLength(1)
    expect(etiquetas).not.toContain('Secreto')
  })
})

describe('el cruce (BUSCARX)', () => {
  const docs = [doc('1', { valoresCampos: { 'c-no-asiento-contable': '00045' } }), doc('2', { valoresCampos: { 'c-no-asiento-contable': '45' } }), doc('3')]
  const tabla = tablaDesdeMatriz([['Codigo', 'Obs'], ['DOC-FIN-0003', 'a'], ['DOC-FIN-0099', 'b'], ['', 'c'], [' doc-fin-0001 ', 'd']])!

  it('clasifica cada fila: encontrada, no encontrada, celda vacía y flexible', () => {
    const r = cruzar(tabla, 0, 'codigo', docs, ctx, true)
    expect(r.map((x) => x.estado)).toEqual(['encontrado', 'no_encontrado', 'no_encontrado', 'encontrado'])
    expect(r[0]!.documentos[0]!.id).toBe('3')
    expect(resumenDelCruce(r)).toEqual({ total: 4, encontrados: 2, multiples: 0, noEncontrados: 2 })
  })

  it('sin coincidencia flexible los ceros a la izquierda sí importan', () => {
    const t = tablaDesdeMatriz([['Asiento'], ['45']])!
    const solo = [docs[0]!]
    expect(cruzar(t, 0, 'c:c-no-asiento-contable', solo, ctx, false)[0]!.estado).toBe('no_encontrado')
    expect(cruzar(t, 0, 'c:c-no-asiento-contable', solo, ctx, true)[0]!.estado).toBe('encontrado')
  })

  it('cuando varios documentos coinciden, la fila es «múltiples»', () => {
    const t = tablaDesdeMatriz([['Asiento'], ['45']])!
    const r = cruzar(t, 0, 'c:c-no-asiento-contable', docs, ctx, true)
    expect(r[0]!.estado).toBe('multiple')
    expect(r[0]!.documentos.map((d) => d.id)).toEqual(['1', '2'])
  })

  it('cruza por código de solicitud', () => {
    const t = tablaDesdeMatriz([['Sol'], ['2026-0001']])!
    expect(cruzar(t, 0, 'solicitud', docs, ctx, true)[0]!.documentos).toHaveLength(3)
  })

  it('de entrada entra todo lo encontrado, también todos los documentos de una múltiple', () => {
    const t = tablaDesdeMatriz([['Asiento'], ['45'], ['DOC']])!
    const m = cruzar(t, 0, 'c:c-no-asiento-contable', docs, ctx, true)
    expect(documentosDelCruce(m, [null], SIN_DECISIONES).map((x) => x.documento.id)).toEqual(['1', '2'])
    expect(activosDeCelda(m[0]!, null, SIN_DECISIONES).map((d) => d.id)).toEqual(['1', '2'])
  })

  it('el paquete lleva los documentos en el orden del Excel, sin repetir uno pedido dos veces', () => {
    const t = tablaDesdeMatriz([['Codigo'], ['DOC-FIN-0003'], ['DOC-FIN-0001'], ['DOC-FIN-0003']])!
    const r = cruzar(t, 0, 'codigo', docs, ctx, true)
    expect(documentosDelCruce(r, [null], SIN_DECISIONES).map((x) => [x.documento.id, x.fila])).toEqual([['3', 0], ['1', 1]])
    const sin = alternarExclusion(SIN_DECISIONES, claveDeCelda(1, null))
    expect(documentosDelCruce(r, [null], sin).map((x) => x.documento.id)).toEqual(['3'])
  })

  it('excluir una celda la saca del paquete y volver a incluirla la devuelve', () => {
    const t = tablaDesdeMatriz([['Codigo'], ['DOC-FIN-0001']])!
    const r = cruzar(t, 0, 'codigo', docs, ctx, true)
    const clave = claveDeCelda(0, null)
    const excluida = alternarExclusion(SIN_DECISIONES, clave)
    expect(excluida.excluidas).toEqual([clave])
    expect(activosDeCelda(r[0]!, null, excluida)).toEqual([])
    expect(activosDeCelda(r[0]!, null, alternarExclusion(excluida, clave))).toHaveLength(1)
  })

  it('en una múltiple se desmarcan documentos y los demás siguen entrando', () => {
    const t = tablaDesdeMatriz([['Asiento'], ['45']])!
    const r = cruzar(t, 0, 'c:c-no-asiento-contable', docs, ctx, true)
    const clave = claveDeCelda(0, null)
    const sin1 = alternarCandidato(SIN_DECISIONES, clave, ['1', '2'], '1')
    expect(activosDeCelda(r[0]!, null, sin1).map((d) => d.id)).toEqual(['2'])
    const ninguno = alternarCandidato(sin1, clave, ['1', '2'], '2')
    expect(documentosDelCruce(r, [null], ninguno)).toEqual([])
    expect(activosDeCelda(r[0]!, null, alternarCandidato(ninguno, clave, ['1', '2'], '1')).map((d) => d.id)).toEqual(['1'])
  })

  it('con columnas por tipo, cada celda ve solo los documentos de su tipo', () => {
    const mezcla = [doc('1', { codigoDocumento: 'X-1' }), doc('2', { codigoDocumento: 'X-1', tipoDocumentalId: 't2' })]
    const t = tablaDesdeMatriz([['Codigo'], ['X-1']])!
    const r = cruzar(t, 0, 'codigo', mezcla, ctx, true)
    expect(candidatosDeCelda(r[0]!, 't1').map((d) => d.id)).toEqual(['1'])
    expect(candidatosDeCelda(r[0]!, 't2').map((d) => d.id)).toEqual(['2'])
    const sinT2 = alternarExclusion(SIN_DECISIONES, claveDeCelda(0, 't2'))
    expect(documentosDelCruce(r, ['t1', 't2'], sinT2).map((x) => x.documento.id)).toEqual(['1'])
  })

  it('el criterio ejecutado dice qué se buscó', () => {
    expect(criterioEjecutado('Código de Documento', ' 000123 ')).toBe('Código de Documento = 000123')
    expect(criterioEjecutado('Código de Documento', '', 'Contrato')).toBe('Código de Documento = (vacío) · Tipo: Contrato')
  })

  it('devuelve solo las filas que no se encontraron', () => {
    const r = cruzar(tabla, 0, 'codigo', docs, ctx, true)
    expect(tablaDeFaltantes(tabla, r).filas).toEqual([['DOC-FIN-0099', 'b'], ['', 'c']])
  })
})

describe('acotar el universo', () => {
  const docs = [doc('1'), doc('2', { tipoDocumentalId: 't2' }), doc('3', { estado: 'anulado' }), doc('4', { fechaRegistro: '2026-08-01' }), doc('5', { solicitudId: 's2', estado: 'publicado' })]

  it('nunca incluye anulados', () => {
    expect(universoDeCruce(docs, UNIVERSO_COMPLETO, ctx).map((d) => d.id)).toEqual(['1', '2', '4', '5'])
  })

  it('filtra por categoría, tipo, fechas y «solo concluidos»', () => {
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, categoria: 'Contractual' }, ctx).map((d) => d.id)).toEqual(['2'])
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, tipoId: 't1' }, ctx).map((d) => d.id)).toEqual(['1', '4', '5'])
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, desde: '2026-06-01' }, ctx).map((d) => d.id)).toEqual(['4'])
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, hasta: '2026-04-01' }, ctx).map((d) => d.id)).toEqual(['1', '2', '5'])
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, soloConcluidos: true }, ctx).map((d) => d.id)).toEqual(['5'])
  })
})

describe('lo que sale del cruce', () => {
  const docs = [doc('1'), doc('2')]
  const tabla = tablaDesdeMatriz([['Codigo', 'Carpeta'], ['DOC-FIN-0001', 'A'], ['NO-EXISTE', 'B'], ['DOC-FIN-0002', 'C']])!
  const r = cruzar(tabla, 0, 'codigo', docs, ctx, true)
  const elegidos = documentosDelCruce(r, [null], SIN_DECISIONES)

  it('las columnas del Excel quedan disponibles para cada documento', () => {
    const m = columnasPorDocumento(tabla, elegidos)
    expect(m.get('1')).toEqual({ Codigo: 'DOC-FIN-0001', Carpeta: 'A' })
    expect(m.get('2')).toEqual({ Codigo: 'DOC-FIN-0002', Carpeta: 'C' })
  })

  it('el Excel enriquecido conserva las filas del auditor y suma lo que se encontró', () => {
    const fila = excelEnriquecido(tabla, r, elegidos, new Map([['1', 'A/uno.pdf'], ['2', 'C/dos.pdf']]), new Set(['1']))
    expect(fila[0]).toEqual(['Codigo', 'Carpeta', 'Estado del cruce', 'Código SGA', 'Descripción SGA', 'Ruta en el ZIP', 'PDF incluido'])
    expect(fila[1]).toEqual(['DOC-FIN-0001', 'A', 'Encontrado', 'DOC-FIN-0001', 'Asiento 1', 'A/uno.pdf', 'Sí'])
    expect(fila[2]).toEqual(['NO-EXISTE', 'B', 'No encontrado', '', '', '', ''])
    expect(fila[3]![6]).toBe('No')
  })

  it('una fila con varios documentos sale en varias líneas del Excel enriquecido', () => {
    const t = tablaDesdeMatriz([['Asiento'], ['45']])!
    const m = cruzar(t, 0, 'c:c-no-asiento-contable', [doc('1', { valoresCampos: { 'c-no-asiento-contable': '45' } }), doc('2', { valoresCampos: { 'c-no-asiento-contable': '45' } })], ctx, true)
    const el = documentosDelCruce(m, [null], SIN_DECISIONES)
    const lineas = excelEnriquecido(t, m, el, new Map([['1', 'A/1.pdf'], ['2', 'A/2.pdf']]), new Set())
    expect(lineas).toHaveLength(3)
    expect(lineas[1]![1]).toBe('Múltiples coincidencias')
    expect(lineas.slice(1).map((l) => l[4])).toEqual(['A/1.pdf', 'A/2.pdf'])
  })
})

describe('varios tipos documentales a la vez', () => {
  it('con tipos marcados, el universo solo trae documentos de esos tipos', () => {
    const docs = [doc('1'), doc('2', { tipoDocumentalId: 't2' }), doc('3', { tipoDocumentalId: 't3' })]
    expect(universoDeCruce(docs, { ...UNIVERSO_COMPLETO, tiposIds: ['t1', 't2'] }, ctx).map((d) => d.id)).toEqual(['1', '2'])
    expect(universoDeCruce(docs, UNIVERSO_COMPLETO, ctx)).toHaveLength(3)
  })

  it('detecta la columna de tipo documental del Excel, con o sin acentos y mayúsculas', () => {
    expect(columnaDeTipoDocumental({ columnas: ['Codigo', 'Tipo Documental'], filas: [] })).toBe(1)
    expect(columnaDeTipoDocumental({ columnas: ['Codigo', 'TIPO'], filas: [] })).toBe(1)
    expect(columnaDeTipoDocumental({ columnas: ['Codigo', 'Descripcion'], filas: [] })).toBeNull()
  })

  it('si el Excel trae su tipo, cada fila se busca solo en ese tipo', () => {
    const docs = [doc('1', { numeroPedido: 'X1' }), doc('2', { tipoDocumentalId: 't2', numeroPedido: 'X1' })]
    const t = { columnas: ['Pedido', 'Tipo Documental'], filas: [['X1', 'Cartas'], ['X1', 'Asiento Contable'], ['X1', '']] }
    const r = cruzar(t, 0, 'pedido', docs, ctx, true, 1)
    expect(r.map((x) => x.documentos.map((d) => d.id))).toEqual([['2'], ['1'], ['1', '2']])
    expect(r.map((x) => x.estado)).toEqual(['encontrado', 'encontrado', 'multiple'])
  })
})

describe('tipos documentales del Excel que no existen en el SGA', () => {
  it('lista cada tipo mal escrito una sola vez y deja pasar los oficiales sin importar tildes ni mayúsculas', () => {
    const tabla = { columnas: ['Codigo', 'Tipo Documental'], filas: [['1', 'Asiento Contable'], ['2', 'asiento contable'], ['3', 'Contrato JUR'], ['4', 'Contrato JUR'], ['5', ''], ['6', 'Cartas']] }
    expect(tiposQueNoExisten(tabla, 1, ctx)).toEqual(['Contrato JUR'])
  })
  it('sin columna de tipo no hay nada que revisar', () => {
    expect(tiposQueNoExisten({ columnas: ['Codigo'], filas: [['1']] }, null, ctx)).toEqual([])
  })
})
