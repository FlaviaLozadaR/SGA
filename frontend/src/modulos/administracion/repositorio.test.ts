import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { idsConSubareas } from '@/lib/gerencias'
import { crearServiciosMock } from '@/servicios/mock'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { cargarVistaDeLaGerencia } from '../inicio/gerenciaDelGestor'
import { grupoDe } from '@/lib/tiposDocumentales'
import { buscarEnRepositorio, etapaDelDocumento, ETAPA_DE_DOCUMENTO, FILTROS_REPOSITORIO_VACIOS } from './repositorio'

const catalogos = { gerencias: datos.gerencias, tiposDocumentales: datos.tiposDocumentales, proveedores: datos.proveedores }
const buscar = (filtros = {}) => buscarEnRepositorio(datos.documentos, datos.solicitudes, { ...FILTROS_REPOSITORIO_VACIOS, ...filtros }, catalogos)

describe('búsqueda en repositorio', () => {
  it('sin filtros muestra todos los documentos menos los anulados, cada uno con su etapa y su solicitud', () => {
    const resultados = buscar()
    expect(resultados).toHaveLength(datos.documentos.filter((d) => d.estado !== 'anulado').length)
    for (const r of resultados) {
      expect(r.etapa).toBe(etapaDelDocumento(r.documento, r.solicitud))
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
    const porTipo = buscar({ tipo: grupoDe(datos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)!) })
    expect(porTipo.length).toBeGreaterThan(0)
    const grupoDoc = grupoDe(datos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)!)
    expect(porTipo.every((r) => grupoDe(datos.tiposDocumentales.find((t) => t.id === r.documento.tipoDocumentalId)!) === grupoDoc)).toBe(true)
    expect(buscar({ gerenciaId: 'g-no-existe' })).toEqual([])
  })

  it('el repositorio del Gestor usa solo los documentos de su Gerencia asignada y sus subáreas', async () => {
    const datosPrueba = structuredClone(datos)
    const usuario = datosPrueba.usuarios.find((item) => item.id === 'u-alejandra')!
    const servicios = crearServiciosMock(new OcrSimulado(datosPrueba.ejemplosOcr, 0), datosPrueba)
    const vista = await cargarVistaDeLaGerencia(servicios, usuario)
    const permitidas = idsConSubareas(vista.gerenciaId!, vista.gerencias)
    const resultados = buscarEnRepositorio(vista.documentos, vista.solicitudes, FILTROS_REPOSITORIO_VACIOS, {
      gerencias: vista.gerencias,
      tiposDocumentales: datosPrueba.tiposDocumentales,
      proveedores: datosPrueba.proveedores,
    })

    expect(vista.gerenciaId).toBe('g-peb-pro-omsan')
    expect(resultados.length).toBeGreaterThan(0)
    expect(resultados.every((resultado) => permitidas.has(resultado.documento.gerenciaId))).toBe(true)
    expect(datosPrueba.documentos.some((documento) => !permitidas.has(documento.gerenciaId))).toBe(true)
  })

  it('filtra por origen y etapa, y permite combinarlos', () => {
    for (const origen of ['digital', 'fisico'] as const) {
      const resultados = buscar({ origen })
      expect(resultados.length).toBeGreaterThan(0)
      expect(resultados.every((r) => r.documento.formato === origen)).toBe(true)
    }

    const referencia = buscar().find((r) => r.documento.formato === 'digital')!
    const porEtapa = buscar({ etapa: referencia.etapa })
    expect(porEtapa.length).toBeGreaterThan(0)
    expect(porEtapa.every((r) => r.etapa === referencia.etapa)).toBe(true)

    const combinados = buscar({ origen: 'digital', etapa: referencia.etapa })
    expect(combinados.map((r) => r.documento.id)).toContain(referencia.documento.id)
    expect(combinados.every((r) => r.documento.formato === 'digital' && r.etapa === referencia.etapa)).toBe(true)
  })

  it('va del más reciente al más antiguo', () => {
    const fechas = buscar().map((r) => r.documento.fechaRegistro)
    expect(fechas).toEqual([...fechas].sort().reverse())
  })
})
