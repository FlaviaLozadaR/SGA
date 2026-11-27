import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { etapaVisibleDeEtiqueta, filtrarDocumentosParaEtiquetas } from './filtrarEtiquetas'

describe('filtros de documentos para etiquetas', () => {
  it('busca por código de barras, solicitud o título ignorando mayúsculas y tildes', () => {
    const documento = datos.documentos.find((item) => item.estado !== 'anulado')!
    const solicitud = datos.solicitudes.find((item) => item.id === documento.solicitudId)!

    expect(filtrarDocumentosParaEtiquetas(datos.documentos, datos.solicitudes, documento.codigoBarras, 'todos')).toContain(documento)
    expect(filtrarDocumentosParaEtiquetas(datos.documentos, datos.solicitudes, solicitud.codigoGenerico, 'todos')).toContain(documento)
    expect(filtrarDocumentosParaEtiquetas(datos.documentos, datos.solicitudes, documento.titulo.toUpperCase(), 'todos')).toContain(documento)
  })

  it('filtra por origen y no incluye documentos anulados', () => {
    const fisicos = filtrarDocumentosParaEtiquetas(datos.documentos, datos.solicitudes, '', 'fisico')
    const digitales = filtrarDocumentosParaEtiquetas(datos.documentos, datos.solicitudes, '', 'digital')
    const anulados = datos.documentos.filter((documento) => documento.estado === 'anulado')

    expect(fisicos.length).toBeGreaterThan(0)
    expect(fisicos.every((documento) => documento.formato === 'fisico')).toBe(true)
    expect(digitales.length).toBeGreaterThan(0)
    expect(digitales.every((documento) => documento.formato === 'digital')).toBe(true)
    expect(fisicos.some((documento) => anulados.some((anulado) => anulado.id === documento.id))).toBe(false)
    expect(digitales.some((documento) => anulados.some((anulado) => anulado.id === documento.id))).toBe(false)
  })

  it('agrupa los estados del documento en la etapa que se muestra en la tabla', () => {
    expect(etapaVisibleDeEtiqueta('borrador')).toBe('Producción')
    expect(etapaVisibleDeEtiqueta('en_calidad')).toBe('Control de calidad')
    expect(etapaVisibleDeEtiqueta('publicado')).toBe('Archivo')
  })
})
