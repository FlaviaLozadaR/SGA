import { describe, expect, it } from 'vitest'
import type { Documento } from '@/modelo'
import { arbolDelPaquete, nombreDeNivel, codigosPegados, ESTRUCTURA_INICIAL, FILTROS_VACIOS, filtrarParaDescarga, nombreSeguro, rutasDelPaquete, type ContextoDeDescarga } from './descargaMasiva'

const ctx = {
  gerencias: [{ id: 'g1', codigo: 'PEB', nombre: 'PEB', padreId: null, nivel: 1 }],
  tipos: [
    { id: 't1', nombre: 'Financiera y Contable › Asiento Contable', grupo: 'Financiera y Contable', subtipo: 'Asiento Contable' },
    { id: 't2', nombre: 'Contractual › Cartas', grupo: 'Contractual', subtipo: 'Cartas' },
  ],
  carpetas: [],
  cajas: [],
  solicitudes: [{ id: 's1', codigoGenerico: '2026-0001', estado: 'en_proceso', formato: 'fisico' }],
} as unknown as ContextoDeDescarga

const doc = (id: string, extra: Partial<Documento> = {}) =>
  ({ id, codigoBarras: `00000${id}`, codigoDocumento: `DOC-${id}`, titulo: `Titulo ${id}`, tipoDocumentalId: 't1', gerenciaId: 'g1', solicitudId: 's1', estado: 'por_digitalizar', formato: 'digital', fechaRegistro: '2026-03-01', pdf: null, carpetaId: null, ...extra }) as unknown as Documento

describe('descarga masiva', () => {
  it('limpia los nombres para que Windows los acepte', () => {
    expect(nombreSeguro('a/b:c*?')).toBe('a b c')
    expect(nombreSeguro('  ...  ')).toBe('Sin dato')
  })

  it('separa los códigos pegados', () => {
    expect(codigosPegados('00000465, 00002219\n DOC-1;DOC-2')).toEqual(['00000465', '00002219', 'DOC-1', 'DOC-2'])
  })

  it('filtra por tipo, origen, fechas, códigos y PDF; nunca incluye anulados', () => {
    const docs = [doc('1'), doc('2', { tipoDocumentalId: 't2', formato: 'fisico' }), doc('3', { estado: 'anulado' }), doc('4', { fechaRegistro: '2026-05-01', pdf: {} as never })]
    const ids = (f: Partial<typeof FILTROS_VACIOS>) => filtrarParaDescarga(docs, { ...FILTROS_VACIOS, ...f }, ctx).map((d) => d.id)
    expect(ids({})).toEqual(['1', '2', '4'])
    expect(ids({ categoria: 'Contractual' })).toEqual(['2'])
    expect(ids({ origen: 'digital' })).toEqual(['1', '4'])
    expect(ids({ desde: '2026-04-01' })).toEqual(['4'])
    expect(ids({ estado: 'con_pdf' })).toEqual(['4'])
    expect(ids({ estado: 'digitalizacion' })).toEqual(['1', '2', '4'])
    expect(ids({ estado: 'calidad' })).toEqual([])
    expect(ids({ codigos: 'doc-2, 2026-0001' })).toEqual(['1', '2', '4'])
    expect(ids({ codigos: 'DOC-2' })).toEqual(['2'])
    expect(ids({ texto: 'asiento' })).toEqual(['1', '4'])
  })

  it('arma las rutas del ZIP y no repite nombres', () => {
    const rutas = rutasDelPaquete([doc('1'), doc('1b', { codigoDocumento: 'DOC-1', titulo: 'Titulo 1' })], ESTRUCTURA_INICIAL, ctx)
    expect([...rutas.values()]).toEqual(['Financiera y Contable/Asiento Contable/DOC-1_Titulo 1.pdf', 'Financiera y Contable/Asiento Contable/DOC-1_Titulo 1 (2).pdf'])
  })

  it('sin subcarpetas todo queda en la raíz', () => {
    const rutas = rutasDelPaquete([doc('1')], { ...ESTRUCTURA_INICIAL, niveles: [] }, ctx)
    expect([...rutas.values()]).toEqual(['DOC-1_Titulo 1.pdf'])
  })

  it('cada tipo documental puede usar su propio nombre de archivo y menos niveles de carpeta', () => {
    const porTipo = { t1: { archivo: { partes: [{ tipo: 'texto' as const, texto: 'AC' }, { tipo: 'campo' as const, campo: 'codigo' as const }], separador: 'guion' as const }, niveles: 1 } }
    const rutas = rutasDelPaquete([doc('1')], ESTRUCTURA_INICIAL, ctx, undefined, { porTipo })
    expect([...rutas.values()]).toEqual(['Financiera y Contable/AC-DOC-1.pdf'])
    expect([...rutasDelPaquete([doc('1')], ESTRUCTURA_INICIAL, ctx, undefined, { porTipo: { t1: { niveles: 0 } } }).values()]).toEqual(['DOC-1_Titulo 1.pdf'])
  })

  it('un nombre escrito a mano manda, se limpia y no se repite', () => {
    const rutas = rutasDelPaquete([doc('1'), doc('1b', { codigoDocumento: 'DOC-1b' })], { ...ESTRUCTURA_INICIAL, niveles: [] }, ctx, undefined, { nombres: { '1': 'Mi: archivo', '1b': 'Mi archivo' } })
    expect([...rutas.values()]).toEqual(['Mi archivo.pdf', 'Mi archivo (2).pdf'])
  })

  it('el separador «ninguno» junta las piezas y la «raya» usa –', () => {
    const partes = [{ tipo: 'texto' as const, texto: 'A' }, { tipo: 'texto' as const, texto: 'B' }]
    expect(nombreDeNivel({ partes, separador: 'ninguno' }, doc('1'), ctx)).toBe('AB')
    expect(nombreDeNivel({ partes, separador: 'raya' }, doc('1'), ctx)).toBe('A–B')
  })

  it('el árbol pone primero las carpetas', () => {
    const arbol = arbolDelPaquete(['B/x.pdf', 'a.pdf', 'B/y.pdf'])
    expect(arbol.map((n) => n.nombre)).toEqual(['B', 'a.pdf'])
    expect(arbol[0]?.hijos.map((n) => n.nombre)).toEqual(['x.pdf', 'y.pdf'])
  })
})
