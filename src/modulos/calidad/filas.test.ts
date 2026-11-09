import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento, Pagina } from '@/modelo'
import {
  construirFilasCalidad,
  construirFilasLote,
  filtrarFilasCalidad,
  filtrarFilasLote,
  SIN_FILTROS_CALIDAD,
  textoBusquedaFilaCalidad,
  textoBusquedaFilaLote,
} from './filas'

const base = datos.documentos.find((d) => d.estado === 'en_calidad')!
const doc = (id: string, cambios: Partial<Documento> = {}): Documento => ({ ...base, id, codigoBarras: id.replace(/\D/g, '').padStart(9, '0'), ...cambios })
const pagina = (documentoId: string, numero: number, estadoLimpieza: Pagina['estadoLimpieza'] = 'limpia'): Pagina => ({
  id: `${documentoId}-p${numero}`,
  documentoId,
  numero,
  archivo: 'x',
  estadoLimpieza,
  motivoDuda: estadoLimpieza === 'dudosa' ? 'Ángulo' : null,
})

const documentos = [
  doc('d-1', { cantidadPaginas: 2, limpieza: 'limpio' }),
  doc('d-2', { cantidadPaginas: 2, limpieza: 'limpio_con_avisos' }),
  doc('d-3', { cantidadPaginas: 5, limpieza: 'limpio' }),
  doc('d-4', { estado: 'publicado' }),
  doc('d-5', { estado: 'observado_imagen' }),
  doc('d-6', { cantidadPaginas: 3, limpieza: 'corregido_a_mano' }),
]
const paginas = [
  pagina('d-1', 1),
  pagina('d-1', 2),
  pagina('d-2', 1),
  pagina('d-2', 2, 'dudosa'),
  pagina('d-3', 1),
  pagina('d-3', 2),
  pagina('d-6', 1, 'corregida'),
  pagina('d-6', 2),
  pagina('d-6', 3),
]
const filas = construirFilasCalidad({ documentos, paginas, solicitudes: datos.solicitudes, cajas: datos.cajas })

describe('cola de calidad', () => {
  it('solo trae los documentos en calidad', () => {
    expect(filas.map((f) => f.id).sort()).toEqual(['d-1', 'd-2', 'd-3', 'd-6'])
  })

  it('los que traen páginas dudosas o corregidas a mano van marcados y primero', () => {
    const ids = filas.map((f) => f.id)
    expect(ids.slice(0, 2).sort()).toEqual(['d-2', 'd-6'])
    expect(filas.filter((f) => f.marcas.conAvisos).map((f) => f.id).sort()).toEqual(['d-2', 'd-6'])
  })

  it('después van los de conteo distinto y al final los limpios', () => {
    expect(filas.map((f) => f.id).slice(2)).toEqual(['d-3', 'd-1'])
  })

  it('cada fila trae el conteo de páginas escaneadas contra registradas', () => {
    expect(filas.find((f) => f.id === 'd-3')?.marcas.conteo?.coincide).toBe(false)
    expect(filas.find((f) => f.id === 'd-1')?.marcas.conteo?.coincide).toBe(true)
  })

  it('el filtro «con avisos» deja solo los marcados', () => {
    expect(filtrarFilasCalidad(filas, { ...SIN_FILTROS_CALIDAD, soloConAvisos: true }).map((f) => f.id).sort()).toEqual(['d-2', 'd-6'])
  })

  it('filtra por solicitud, caja y gerencia', () => {
    const otra = [{ ...documentos[0]!, id: 'd-9', solicitudId: 's-otra', cajaId: 'c-otra', gerenciaId: 'g-otra' }]
    const todas = [...filas, ...construirFilasCalidad({ documentos: otra, paginas: [], solicitudes: datos.solicitudes, cajas: datos.cajas })]
    expect(filtrarFilasCalidad(todas, { ...SIN_FILTROS_CALIDAD, solicitudId: 's-otra' }).map((f) => f.id)).toEqual(['d-9'])
    expect(filtrarFilasCalidad(todas, { ...SIN_FILTROS_CALIDAD, cajaId: 'c-otra' }).map((f) => f.id)).toEqual(['d-9'])
    expect(filtrarFilasCalidad(todas, { ...SIN_FILTROS_CALIDAD, gerenciaIds: new Set(['g-otra']) }).map((f) => f.id)).toEqual(['d-9'])
    expect(filtrarFilasCalidad(todas, SIN_FILTROS_CALIDAD)).toHaveLength(5)
  })

  it('el texto de búsqueda incluye código, título, pedido y gerencia', () => {
    const texto = textoBusquedaFilaCalidad(filas[0]!, () => 'Gerencia X')
    expect(texto).toContain(filas[0]!.documento.codigoBarras)
    expect(texto).toContain(filas[0]!.documento.titulo)
    expect(texto).toContain('Gerencia X')
  })
})

describe('cola por lotes', () => {
  const lotes = datos.lotes
  const todas = { documentos: datos.documentos, paginas: datos.paginas, solicitudes: datos.solicitudes, cajas: datos.cajas }
  const filasLote = construirFilasLote({ lotes, ...todas })

  it('lista solo los lotes en calidad, con documentos, páginas y caja', () => {
    expect(filasLote.map((f) => f.lote.codigo)).toEqual(['LOTE-2026-0162'])
    const f = filasLote[0]!
    expect(f.documentos).toHaveLength(15)
    expect(f.porAprobar).toBe(13)
    expect(f.devueltos).toBe(2)
    expect(f.paginas).toBe(220)
    expect(f.cajaNumero).toBe('013000597')
  })

  it('cuenta cuántos documentos traen avisos de limpieza', () => {
    const paginasConAviso = [...datos.paginas, pagina('d-0024', 9, 'dudosa'), pagina('d-0025', 9, 'corregida')]
    const f = construirFilasLote({ lotes, ...todas, paginas: paginasConAviso })[0]!
    expect(f.conAvisos).toBeGreaterThanOrEqual(2)
  })

  it('el lote con más avisos va primero', () => {
    const otro = { ...lotes.find((l) => l.id === 'l-2026-0162')!, id: 'l-x', codigo: 'LOTE-2026-0001' }
    const docs = [...datos.documentos, { ...datos.documentos.find((d) => d.estado === 'en_calidad')!, id: 'd-x', loteId: 'l-x' }]
    const pag = [...datos.paginas, pagina('d-0024', 9, 'dudosa'), pagina('d-0025', 9, 'dudosa')]
    const filasOrden = construirFilasLote({ ...todas, lotes: [otro, ...lotes], documentos: docs, paginas: pag })
    expect(filasOrden[0]!.lote.codigo).toBe('LOTE-2026-0162')
  })

  it('filtra por gerencia, solicitud, caja y avisos, y busca por documento', () => {
    const f = filasLote[0]!
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, cajaId: f.cajaId })).toHaveLength(1)
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, cajaId: 'otra' })).toHaveLength(0)
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, solicitudId: f.solicitudIds[0]! })).toHaveLength(1)
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, gerenciaIds: new Set(['g-otra']) })).toHaveLength(0)
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, gerenciaIds: new Set([f.gerenciaId]) })).toHaveLength(1)
    expect(filtrarFilasLote(filasLote, { ...SIN_FILTROS_CALIDAD, soloConAvisos: true }).length).toBe(f.conAvisos > 0 ? 1 : 0)
    expect(textoBusquedaFilaLote(f, () => 'Gerencia X')).toContain(f.documentos[0]!.codigoBarras)
    expect(textoBusquedaFilaLote(f, () => 'Gerencia X')).toContain('LOTE-2026-0162')
  })

  it('los documentos de un lote en calidad no salen sueltos; los devueltos van al final', () => {
    const sueltos = construirFilasCalidad({ ...todas, lotes, observaciones: datos.observaciones, incluirDevueltos: true })
    expect(sueltos.some((s) => s.documento.loteId === 'l-2026-0162' && s.estado === 'en_calidad')).toBe(false)
    const devueltos = sueltos.filter((s) => s.estado.startsWith('observado'))
    expect(devueltos.length).toBeGreaterThanOrEqual(2)
    expect(sueltos.slice(-devueltos.length).every((s) => s.estado.startsWith('observado'))).toBe(true)
    expect(devueltos.every((d) => d.motivoDevolucion !== null)).toBe(true)
  })

  it('un documento en calidad sin lote sale suelto', () => {
    const sin = { ...datos.documentos.find((d) => d.estado === 'en_calidad')!, id: 'd-suelto', loteId: null }
    const filas = construirFilasCalidad({ ...todas, documentos: [sin], lotes })
    expect(filas.map((f) => f.id)).toEqual(['d-suelto'])
  })
})
