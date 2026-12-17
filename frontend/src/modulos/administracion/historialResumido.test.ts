import { describe, expect, it } from 'vitest'
import type { EventoHistorial } from '@/modelo'
import { resumirHistorial } from './historialResumido'

let n = 0
const evento = (entidadId: string, accion: string, fecha: string, extra: Partial<EventoHistorial> = {}): EventoHistorial =>
  ({ id: `e${(n += 1)}`, entidad: entidadId.startsWith('s') ? 'solicitud' : 'documento', entidadId, accion, fecha, usuarioId: 'u-1', valorAnterior: null, valorNuevo: null, ...extra }) as EventoHistorial

const DOCUMENTOS = [
  { id: 'd1', codigoDocumento: 'DOC-ITE-0001', codigoBarras: '000000001' },
  { id: 'd2', codigoDocumento: 'DOC-ITE-0002', codigoBarras: '000000002' },
]
const resumir = (solicitud: EventoHistorial[], documento: EventoHistorial[]) => resumirHistorial(solicitud, documento, DOCUMENTOS, () => 'Información Técnica')

describe('historial resumido de una solicitud', () => {
  it('junta la misma acción de la misma persona en el mismo día, con la cantidad y las horas', () => {
    const lineas = resumir(
      [evento('s1', 'Recibió la solicitud', '2026-09-08T17:55:00')],
      [evento('d1', 'Envió a digitalización', '2026-09-11T08:54:00'), evento('d2', 'Envió a digitalización', '2026-09-11T11:51:00')],
    )
    expect(lineas.map((l) => l.titulo)).toEqual(['Recibió la solicitud', 'Envió 2 documentos a Digitalización'])
    expect(lineas[1]).toMatchObject({ fecha: '2026-09-11T08:54:00', hasta: '2026-09-11T11:51:00' })
  })

  it('cada modificación sale sola, destacada, con el documento y quién la hizo', () => {
    const lineas = resumir(
      [],
      [
        evento('d1', 'Corrigió el documento', '2026-09-12T09:00:00', { usuarioId: 'u-2', detalle: 'Cambió 1 campo: Título' }),
        evento('d2', 'Actualizó el borrador', '2026-09-12T10:00:00', { usuarioId: 'u-3', detalle: 'Cambió 2 campos: Título, Tema' }),
      ],
    )
    expect(lineas).toHaveLength(2)
    expect(lineas[0]).toMatchObject({ titulo: 'Documento modificado (DOC-ITE-0001)', usuarioId: 'u-2', esModificacion: true, detalle: 'Información Técnica · Cambió 1 campo: Título' })
    expect(lineas[1]).toMatchObject({ usuarioId: 'u-3', esModificacion: true })
  })

  it('no cuenta como modificación anotar el folio, ni repite las impresiones ni los pasos de etapa de cada documento', () => {
    const lineas = resumir(
      [evento('s1', 'Comenzó el registro', '2026-09-09T08:00:00')],
      [
        evento('d1', 'Corrigió el documento', '2026-09-12T09:00:00', { detalle: 'Cambió 1 campo: Folio' }),
        evento('d1', 'Imprimió etiqueta', '2026-09-12T09:05:00'),
        evento('d1', 'Pasó a Control de Calidad', '2026-09-12T09:10:00'),
      ],
    )
    expect(lineas.map((l) => l.titulo)).toEqual(['Terminó el ingreso: pasó a Producción'])
  })
})
