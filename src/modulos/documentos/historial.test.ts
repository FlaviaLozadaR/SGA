import { describe, expect, it } from 'vitest'
import type { EventoHistorial } from '@/modelo'
import { describirCambioDeDocumento, entradasDeHistorialDeDocumento } from './historial'

const nombre = (id: string) => ({ 'u-daniela': 'Daniela Flores Antelo' })[id] ?? id

const evento = (cambios: Partial<EventoHistorial> & Pick<EventoHistorial, 'id' | 'accion'>): EventoHistorial => ({
  entidad: 'documento',
  entidadId: 'd-1',
  usuarioId: 'u-daniela',
  fecha: '2026-11-06T08:31:00',
  valorAnterior: null,
  valorNuevo: null,
  ...cambios,
})

describe('describirCambioDeDocumento', () => {
  it('«Movido de caja» dice de dónde (caja y contenedor) a dónde', () => {
    expect(
      describirCambioDeDocumento({ accion: 'Movido de caja', valorAnterior: '013000642 · Sobre 01', valorNuevo: '023000541 · Carpeta 02' }),
    ).toBe('De 013000642 · Sobre 01 → a 023000541 · Carpeta 02')
  })

  it('un cambio de estado se dice con los nombres en español', () => {
    expect(describirCambioDeDocumento({ accion: 'Envió a digitalización', valorAnterior: 'borrador', valorNuevo: 'por_digitalizar' })).toBe(
      'Borrador → Por digitalizar',
    )
  })

  it('sin valor anterior muestra solo el nuevo, y sin ninguno no muestra cambio', () => {
    expect(describirCambioDeDocumento({ accion: 'Registró el documento', valorAnterior: null, valorNuevo: 'borrador' })).toBe('Borrador')
    expect(describirCambioDeDocumento({ accion: 'Imprimió etiqueta', valorAnterior: null, valorNuevo: null })).toBeNull()
  })

  it('un valor que no es un estado (un resumen de campos) se deja como viene', () => {
    expect(describirCambioDeDocumento({ accion: 'Corrigió el documento', valorAnterior: 'Folio: 12', valorNuevo: 'Folio: 13' })).toBe('Folio: 12 → Folio: 13')
  })
})

describe('entradasDeHistorialDeDocumento', () => {
  const eventos = [
    evento({ id: 'h-00001', accion: 'Registró el documento', fecha: '2026-11-02T09:00:00', valorNuevo: 'borrador' }),
    evento({ id: 'h-00003', accion: 'Movido de caja', valorAnterior: '013000642 · Sobre 01', valorNuevo: '023000541 · Sobre 01', detalle: 'Cierre de caja' }),
    evento({ id: 'h-00002', accion: 'Envió a digitalización', fecha: '2026-11-03T10:15:00', valorAnterior: 'borrador', valorNuevo: 'por_digitalizar' }),
    evento({ id: 'h-00004', entidadId: 'd-2', accion: 'Registró el documento' }),
    evento({ id: 'h-00005', entidad: 'caja', entidadId: 'd-1', accion: 'Cerró la caja temporal' }),
  ]

  it('solo trae los eventos de ese documento, no los de otras entidades con el mismo id', () => {
    const entradas = entradasDeHistorialDeDocumento(eventos, 'd-1', nombre)
    expect(entradas.map((e) => e.id)).toEqual(['h-00003', 'h-00002', 'h-00001'])
  })

  it('va de lo más reciente a lo más antiguo', () => {
    const fechas = entradasDeHistorialDeDocumento(eventos, 'd-1', nombre).map((e) => e.fecha)
    expect(fechas).toEqual([...fechas].sort().reverse())
  })

  it('con la misma fecha, el último registrado va primero', () => {
    const iguales = [evento({ id: 'h-00010', accion: 'A' }), evento({ id: 'h-00011', accion: 'B' })]
    expect(entradasDeHistorialDeDocumento(iguales, 'd-1', nombre).map((e) => e.titulo)).toEqual(['B', 'A'])
  })

  it('cada entrada dice quién, cuándo y qué hizo, con el movimiento de caja de-a', () => {
    const movido = entradasDeHistorialDeDocumento(eventos, 'd-1', nombre)[0]
    expect(movido).toEqual({
      id: 'h-00003',
      titulo: 'Movido de caja',
      autor: 'Daniela Flores Antelo',
      fecha: '2026-11-06T08:31:00',
      cambio: 'De 013000642 · Sobre 01 → a 023000541 · Sobre 01',
      detalle: 'Cierre de caja',
    })
  })

  it('un documento sin eventos da una lista vacía', () => {
    expect(entradasDeHistorialDeDocumento(eventos, 'd-9', nombre)).toEqual([])
  })
})
