import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Contenedor, Documento } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { destinoEtiquetaDeDocumento, destinoEtiquetasDeSolicitud } from './etiquetas'
import {
  etiquetasAImprimir,
  etiquetasDeLosDocumentos,
  familiaDelDocumento,
  impresionesDe,
  leerSeleccion,
  resumirEtiquetas,
  seleccionDeTodo,
  seleccionPorOmision,
  totalDeEtiquetas,
} from './etiquetasDeSolicitud'

const base = datos.documentos[0]!
const doc = (id: string, extra: Partial<Documento> = {}): Documento => ({
  ...base,
  id,
  codigoBarras: `0142302${id.slice(-2)}`,
  cajaId: 'cx-1',
  contenedor: 'Cocido 01',
  estado: 'por_digitalizar',
  documentoPadreId: null,
  ...extra,
})
// Una solicitud con un solo cocido y una sola caja (lo normal), con un adjunto.
const documentos = [doc('d-11'), doc('d-12', { documentoPadreId: 'd-11' }), doc('d-13'), doc('d-14', { estado: 'anulado' })]
const evento = (entidad: string, entidadId: string, fecha: string, accion = 'Imprimió etiqueta') => ({ entidad, entidadId, accion, fecha }) as never
const cocido: Contenedor = { id: 'ct-1', codigo: '043000001', cajaId: 'cx-1', texto: 'Cocido 01', estado: 'temporal', codigoProvisional: '043000001', unificadoEnId: null, fechaCreacion: '2026-11-05' }

describe('las etiquetas de una solicitud', () => {
  const todas = etiquetasDeLosDocumentos(documentos)

  it('son los documentos (adjunto debajo de su principal, sin anulados), un cocido y una caja', () => {
    expect(todas.documentos.map((d) => d.id)).toEqual(['d-11', 'd-12', 'd-13'])
    expect(todas.cocidos).toEqual([{ cajaId: 'cx-1', texto: 'Cocido 01' }])
    expect(todas.cajas).toEqual(['cx-1'])
  })

  it('sin nada impreso, todo falta y se marcan los tres grupos', () => {
    const resumen = resumirEtiquetas(todas, [], new Map())
    expect(resumen.documentos).toEqual({ total: 3, sinImprimir: 3, ultima: null })
    expect(resumen.cocidos.sinImprimir).toBe(1)
    expect(resumen.cajas.sinImprimir).toBe(1)
    expect(seleccionPorOmision(resumen)).toEqual({ grupos: ['documentos', 'cocidos', 'cajas'], soloFaltan: true })
  })

  it('lo impreso se lee de la bitácora: solo cuenta «Imprimió etiqueta» y se queda con la última fecha', () => {
    const impresiones = impresionesDe([
      evento('documento', 'd-11', '2026-11-10T09:00:00'),
      evento('documento', 'd-11', '2026-11-12T09:00:00'),
      evento('documento', 'd-13', '2026-11-12T10:00:00', 'Registró el documento'),
      evento('caja', 'cx-1', '2026-11-11T08:00:00'),
      evento('contenedor', 'ct-1', '2026-11-11T08:05:00'),
    ])
    expect(impresiones.get('documento:d-11')).toBe('2026-11-12T09:00:00')
    expect(impresiones.has('documento:d-13')).toBe(false)
    const resumen = resumirEtiquetas(todas, [cocido], impresiones)
    expect(resumen.documentos).toEqual({ total: 3, sinImprimir: 2, ultima: '2026-11-12T09:00:00' })
    expect(resumen.cocidos).toEqual({ total: 1, sinImprimir: 0, ultima: '2026-11-11T08:05:00' })
    expect(resumen.cajas).toEqual({ total: 1, sinImprimir: 0, ultima: '2026-11-11T08:00:00' })
    // Ya impresos el cocido y la caja: por omisión solo se marcan los documentos.
    expect(seleccionPorOmision(resumen)).toEqual({ grupos: ['documentos'], soloFaltan: true })
  })

  it('si todo está impreso no se marca nada, y «Todo» marca los tres grupos completos', () => {
    const impresiones = impresionesDe([
      ...documentos.map((d) => evento('documento', d.id, '2026-11-12T09:00:00')),
      evento('caja', 'cx-1', '2026-11-12T09:00:00'),
      evento('contenedor', 'ct-1', '2026-11-12T09:00:00'),
    ])
    expect(seleccionPorOmision(resumirEtiquetas(todas, [cocido], impresiones)).grupos).toEqual([])
    const todo = seleccionDeTodo()
    expect(todo).toEqual({ grupos: ['documentos', 'cocidos', 'cajas'], soloFaltan: false })
    expect(totalDeEtiquetas(etiquetasAImprimir(todas, todo, [cocido], impresiones))).toBe(3 + 1 + 1)
  })

  it('«solo lo que falta» deja fuera lo impreso; sin esa opción se imprime todo lo marcado', () => {
    const impresiones = impresionesDe([evento('documento', 'd-11', '2026-11-12T09:00:00'), evento('caja', 'cx-1', '2026-11-12T09:00:00')])
    const faltan = etiquetasAImprimir(todas, { grupos: ['documentos', 'cocidos', 'cajas'], soloFaltan: true }, [], impresiones)
    expect(faltan.documentos.map((d) => d.id)).toEqual(['d-12', 'd-13'])
    expect(faltan.cocidos).toHaveLength(1)
    expect(faltan.cajas).toEqual([])
    const marcado = etiquetasAImprimir(todas, { grupos: ['documentos', 'cajas'], soloFaltan: false }, [], impresiones)
    expect(marcado.documentos).toHaveLength(3)
    expect(marcado.cajas).toEqual(['cx-1'])
    expect(marcado.cocidos).toEqual([])
  })

  it('el cocido y la caja son uno solo para todos los documentos de la solicitud', () => {
    expect(todas.cocidos).toHaveLength(1)
    expect(todas.cajas).toHaveLength(1)
    // Si por datos viejos hubiera más de uno, salen todos en la lista.
    const mezcla = etiquetasDeLosDocumentos([...documentos, doc('d-15', { cajaId: 'cx-2', contenedor: 'Carpeta 01' })])
    expect(mezcla.cocidos).toHaveLength(2)
    expect(mezcla.cajas).toEqual(['cx-1', 'cx-2'])
  })
})

describe('la dirección de la pantalla Etiqueta', () => {
  it('una solicitud sin selección abre con lo que falta; con selección abre ya marcado', () => {
    expect(rutaDe(destinoEtiquetasDeSolicitud('SOL-2026-0417'))).toBe('/etiquetas?solicitud=SOL-2026-0417')
    expect(rutaDe(destinoEtiquetasDeSolicitud('SOL-2026-0417', { grupos: ['documentos', 'cocidos'], soloFaltan: true }))).toBe(
      '/etiquetas?solicitud=SOL-2026-0417&incluir=documentos%2Ccocidos&faltan=1',
    )
  })

  it('la selección se lee de vuelta; sin «incluir» no hay selección y lo desconocido se ignora', () => {
    expect(leerSeleccion(new URLSearchParams('solicitud=S'))).toBeNull()
    expect(leerSeleccion(new URLSearchParams('incluir=documentos,otra,cajas&faltan=0'))).toEqual({ grupos: ['documentos', 'cajas'], soloFaltan: false })
    expect(leerSeleccion(new URLSearchParams('incluir=&faltan=1'))).toEqual({ grupos: [], soloFaltan: true })
  })

  it('un documento con sus adjuntos abre con la familia completa', () => {
    expect(rutaDe(destinoEtiquetaDeDocumento('014230211'))).toBe('/etiquetas?documento=014230211')
    expect(rutaDe(destinoEtiquetaDeDocumento('014230211', { conAdjuntos: true }))).toBe('/etiquetas?documento=014230211&familia=1')
  })

  it('la familia de un documento es su principal y todos los adjuntos, ya se parta del principal o de un adjunto', () => {
    const lista = [doc('d-11'), doc('d-12', { documentoPadreId: 'd-11' }), doc('d-13', { documentoPadreId: 'd-11' }), doc('d-14')]
    expect(familiaDelDocumento(lista[0]!, lista).map((d) => d.id)).toEqual(['d-11', 'd-12', 'd-13'])
    expect(familiaDelDocumento(lista[2]!, lista).map((d) => d.id)).toEqual(['d-11', 'd-12', 'd-13'])
    expect(familiaDelDocumento(lista[3]!, lista).map((d) => d.id)).toEqual(['d-14'])
  })
})
