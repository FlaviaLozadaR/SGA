import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { idsConSubareas } from '@/lib/gerencias'
import { buscarEnRepositorio, ETAPA_DE_DOCUMENTO, FILTROS_REPOSITORIO_VACIOS } from './repositorio'

const catalogos = { gerencias: datos.gerencias, tiposDocumentales: datos.tiposDocumentales, proveedores: datos.proveedores }
const buscar = (filtros = {}) => buscarEnRepositorio(datos.documentos, datos.solicitudes, { ...FILTROS_REPOSITORIO_VACIOS, ...filtros }, catalogos)

describe('búsqueda en repositorio', () => {
  it('sin filtros muestra todos los documentos menos los anulados, cada uno con su etapa y su solicitud', () => {
    const resultados = buscar()
    expect(resultados).toHaveLength(datos.documentos.filter((d) => d.estado !== 'anulado').length)
    for (const r of resultados) {
      expect(r.etapa).toBe(ETAPA_DE_DOCUMENTO[r.documento.estado])
      expect(r.solicitud?.id).toBe(r.documento.solicitudId)
    }
  })

  it('cada estado del documento cae en una etapa del flujo (salvo anulado, que no sale)', () => {
    expect(ETAPA_DE_DOCUMENTO).toMatchObject({ borrador: 'procesamiento', por_digitalizar: 'digitalizacion', en_calidad: 'calidad', publicado: 'archivo', anulado: null })
  })

  it('busca por código de documento y por código de solicitud', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado')!
    expect(buscar({ texto: doc.codigoBarras }).map((r) => r.documento.id)).toContain(doc.id)
    const solicitud = datos.solicitudes.find((s) => s.id === doc.solicitudId)!
    const deLaSolicitud = buscar({ texto: solicitud.codigoGenerico })
    expect(deLaSolicitud.length).toBeGreaterThan(0)
    expect(deLaSolicitud.every((r) => r.documento.solicitudId === solicitud.id)).toBe(true)
  })

  it('busca por el código documental visible en la ficha', () => {
    const doc = datos.documentos.find((d) => d.codigoDocumento)!
    expect(buscar({ texto: doc.codigoDocumento! }).map((r) => r.documento.id)).toContain(doc.id)
  })

  it('busca por título sin importar mayúsculas ni tildes, y exige todas las palabras', () => {
    const doc = datos.documentos.find((d) => d.estado !== 'anulado')!
    const palabra = doc.titulo.split(/\s+/).find((p) => p.length > 4)!
    expect(buscar({ texto: palabra.toUpperCase() }).map((r) => r.documento.id)).toContain(doc.id)
    expect(buscar({ texto: `${palabra} zzzzzz` })).toHaveLength(0)
  })

  it('filtra por gerencia con sus subáreas y por tipo documental', () => {
    const doc = datos.documentos.find((d) => d.estado !== 'anulado')!
    const subarbol = idsConSubareas('g-peb', datos.gerencias)
    expect(buscar({ gerenciaId: 'g-peb' }).every((r) => subarbol.has(r.documento.gerenciaId))).toBe(true)
    expect(buscar({ gerenciaId: 'g-peb' })).toHaveLength(buscar().length)
    expect(buscar({ gerenciaId: doc.gerenciaId }).every((r) => idsConSubareas(doc.gerenciaId, datos.gerencias).has(r.documento.gerenciaId))).toBe(true)
    const porTipo = buscar({ tipoDocumentalId: doc.tipoDocumentalId })
    expect(porTipo.length).toBeGreaterThan(0)
    expect(porTipo.every((r) => r.documento.tipoDocumentalId === doc.tipoDocumentalId)).toBe(true)
    expect(buscar({ gerenciaId: 'g-no-existe' })).toEqual([])
  })

  it('va del más reciente al más antiguo', () => {
    const fechas = buscar().map((r) => r.documento.fechaRegistro)
    expect(fechas).toEqual([...fechas].sort().reverse())
  })
})
