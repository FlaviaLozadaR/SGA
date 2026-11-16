import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { idsConSubareas } from '@/lib/gerencias'
import {
  cargaPorResponsable,
  ESTADOS_DIGITALIZADOS,
  FILTROS_INDICADORES_VACIOS,
  matrizDeReporte,
  nombreDeArchivo,
  origenPorMes,
  resumenDeFiltros,
  tiemposPorEtapa,
  volumenPorGerencia,
} from './indicadores'

const F = FILTROS_INDICADORES_VACIOS
const con = (cambio: Partial<typeof F>) => ({ ...F, ...cambio })

describe('volumen documental por gerencia', () => {
  it('cuenta los documentos no anulados, por su gerencia; los digitalizados y archivados son parte de los ingresados', () => {
    const filas = volumenPorGerencia(datos.documentos, datos.gerencias, F)
    const vigentes = datos.documentos.filter((d) => d.estado !== 'anulado')
    expect(filas.reduce((n, f) => n + f.ingresados, 0)).toBe(vigentes.length)
    expect(filas.reduce((n, f) => n + f.archivados, 0)).toBe(vigentes.filter((d) => d.estado === 'publicado').length)
    expect(filas.reduce((n, f) => n + f.digitalizados, 0)).toBe(vigentes.filter((d) => ESTADOS_DIGITALIZADOS.includes(d.estado)).length)
    for (const f of filas) {
      expect(f.archivados).toBeLessThanOrEqual(f.digitalizados)
      expect(f.digitalizados).toBeLessThanOrEqual(f.ingresados)
    }
    const ingresados = filas.map((f) => f.ingresados)
    expect(ingresados).toEqual([...ingresados].sort((a, b) => b - a))
  })

  it('filtra por rango de fechas, gerencia con sus subáreas y tipo documental', () => {
    const doc = datos.documentos.find((d) => d.estado !== 'anulado')!
    const dia = doc.fechaRegistro.slice(0, 10)
    const soloEseDia = volumenPorGerencia(datos.documentos, datos.gerencias, con({ desde: dia, hasta: dia }))
    expect(soloEseDia.reduce((n, f) => n + f.ingresados, 0)).toBe(datos.documentos.filter((d) => d.estado !== 'anulado' && d.fechaRegistro.slice(0, 10) === dia).length)
    expect(volumenPorGerencia(datos.documentos, datos.gerencias, con({ desde: '2999-01-01' }))).toEqual([])
    const subarbol = idsConSubareas(doc.gerenciaId, datos.gerencias)
    expect(volumenPorGerencia(datos.documentos, datos.gerencias, con({ gerenciaId: doc.gerenciaId })).every((f) => subarbol.has(f.gerenciaId))).toBe(true)
    const porTipo = volumenPorGerencia(datos.documentos, datos.gerencias, con({ tipoDocumentalId: doc.tipoDocumentalId }))
    expect(porTipo.reduce((n, f) => n + f.ingresados, 0)).toBe(datos.documentos.filter((d) => d.estado !== 'anulado' && d.tipoDocumentalId === doc.tipoDocumentalId).length)
  })
})

describe('tiempos de atención por etapa', () => {
  it('devuelve las cuatro etapas medibles, con promedio entre el mínimo y el máximo, y solo con casos que tienen los dos hitos', () => {
    const filas = tiemposPorEtapa(datos.solicitudes, datos.documentos, datos.historial, datos.gerencias, F)
    expect(filas.map((f) => f.id)).toEqual(['ingreso', 'procesamiento', 'digitalizacion', 'calidad'])
    for (const f of filas) {
      if (f.muestras === 0) {
        expect(f.promedio).toBeNull()
        continue
      }
      expect(f.minimo!).toBeLessThanOrEqual(f.mediana!)
      expect(f.mediana!).toBeLessThanOrEqual(f.maximo!)
      expect(f.promedio!).toBeGreaterThanOrEqual(f.minimo!)
      expect(f.promedio!).toBeLessThanOrEqual(f.maximo!)
      expect(f.minimo!).toBeGreaterThanOrEqual(0)
    }
  })

  it('calcula bien con un caso armado: días entre los hitos del historial', () => {
    const solicitud = { ...datos.solicitudes[0]!, id: 's-t', estado: 'en_proceso' as const, fechaRecepcion: '2026-10-01' }
    const doc = { ...datos.documentos[0]!, id: 'd-t', solicitudId: 's-t', estado: 'publicado' as const }
    const ev = (entidad: 'solicitud' | 'documento', entidadId: string, accion: string, fecha: string) => ({ id: `${entidad}${accion}`, entidad, entidadId, usuarioId: 'u-paola', accion, fecha, valorAnterior: null, valorNuevo: null })
    const historial = [
      ev('solicitud', 's-t', 'Recibió la solicitud', '2026-10-01T09:00:00'),
      ev('solicitud', 's-t', 'Asignó la solicitud', '2026-10-03T09:00:00'),
      ev('documento', 'd-t', 'Registró el documento', '2026-10-04T09:00:00'),
      ev('documento', 'd-t', 'Envió a calidad', '2026-10-07T09:00:00'),
      ev('documento', 'd-t', 'Aprobó el lote: publicado', '2026-10-08T21:00:00'),
    ]
    const filas = tiemposPorEtapa([solicitud], [doc], historial, datos.gerencias, F)
    expect(filas.map((f) => [f.id, f.muestras, f.promedio])).toEqual([
      ['ingreso', 1, 2],
      ['procesamiento', 1, 1],
      ['digitalizacion', 1, 3],
      ['calidad', 1, 1.5],
    ])
    expect(filas[0]).toMatchObject({ mediana: 2, minimo: 2, maximo: 2 })
  })
})

describe('origen físico vs digital', () => {
  it('cuenta las solicitudes no canceladas por mes, y los porcentajes suman el total', () => {
    const filas = origenPorMes(datos.solicitudes, datos.gerencias, F)
    const validas = datos.solicitudes.filter((s) => s.estado !== 'cancelada')
    expect(filas.reduce((n, f) => n + f.total, 0)).toBe(validas.length)
    expect(filas.reduce((n, f) => n + f.digital, 0)).toBe(validas.filter((s) => s.formato === 'digital').length)
    for (const f of filas) {
      expect(f.fisico + f.digital).toBe(f.total)
      expect(f.porcentajeDigital).toBe(Math.round((f.digital * 100) / f.total))
    }
    expect(filas.map((f) => f.mes)).toEqual([...filas.map((f) => f.mes)].sort())
  })

  it('respeta las fechas y la gerencia', () => {
    expect(origenPorMes(datos.solicitudes, datos.gerencias, con({ desde: '2999-01-01' }))).toEqual([])
    const s = datos.solicitudes.find((x) => x.estado !== 'cancelada')!
    const subarbol = idsConSubareas(s.gerenciaId, datos.gerencias)
    const filas = origenPorMes(datos.solicitudes, datos.gerencias, con({ gerenciaId: s.gerenciaId }))
    expect(filas.reduce((n, f) => n + f.total, 0)).toBe(datos.solicitudes.filter((x) => x.estado !== 'cancelada' && subarbol.has(x.gerenciaId)).length)
  })
})

describe('carga operativa por responsable', () => {
  const rol = (r: string) => r
  it('cuenta lo asignado y lo guardado por cada persona, y solo salen quienes tienen algo', () => {
    const filas = cargaPorResponsable(datos.solicitudes, datos.documentos, datos.usuarios, rol, datos.gerencias, F)
    expect(filas.length).toBeGreaterThan(0)
    for (const f of filas) {
      const activas = datos.solicitudes.filter((s) => s.responsableId === f.usuarioId && ['asignada', 'en_proceso'].includes(s.estado)).length
      const suyos = datos.documentos.filter((d) => d.gestorId === f.usuarioId && d.estado !== 'anulado')
      expect(f.solicitudesActivas).toBe(activas)
      expect(f.documentos).toBe(suyos.length)
      expect(f.enBorrador).toBe(suyos.filter((d) => d.estado === 'borrador').length)
      expect(f.devueltos).toBe(suyos.filter((d) => d.estado === 'observado_datos' || d.estado === 'observado_imagen').length)
      expect(f.publicados).toBe(suyos.filter((d) => d.estado === 'publicado').length)
      expect(f.documentos + f.solicitudesActivas).toBeGreaterThan(0)
    }
  })
})

describe('descargas', () => {
  it('la tabla lleva el título, los filtros y la fecha de descarga arriba, y después los encabezados y las filas', () => {
    const matriz = matrizDeReporte('Origen físico vs digital', 'todas las fechas', '16/11/2026 09:00', ['Mes', 'Físicas'], [['2026-11', 3], ['2026-10', null]])
    expect(matriz).toEqual([['Origen físico vs digital'], ['Filtros: todas las fechas'], ['Descargado el 16/11/2026 09:00'], [], ['Mes', 'Físicas'], ['2026-11', 3], ['2026-10', '']])
  })

  it('el nombre del archivo no lleva tildes ni espacios', () => {
    expect(nombreDeArchivo('Distribución Origen Físico vs Digital')).toBe('distribucion_origen_fisico_vs_digital')
  })

  it('el resumen de filtros dice qué se aplicó', () => {
    const g = datos.gerencias[0]!
    expect(resumenDeFiltros(F, datos.gerencias, (id) => id)).toBe('todas las fechas · todas las gerencias')
    expect(resumenDeFiltros(con({ desde: '2026-10-01', gerenciaId: g.id, tipoDocumentalId: 'td-x' }), datos.gerencias, () => 'Contrato')).toContain('del 2026-10-01 al hoy')
    expect(resumenDeFiltros(con({ tipoDocumentalId: 'td-x' }), datos.gerencias, () => 'Contrato')).toContain('tipo Contrato')
  })
})
