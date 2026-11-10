import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento, Observacion } from '@/modelo'
import { construirFilas } from './filas'
import { archivosYaUsados, documentosPorTomar, pideSubirEscaneo } from './tomarDelRegistro'

const doc = (id: string, extra: Partial<Documento> = {}): Documento => ({
  ...datos.documentos[0]!,
  id,
  estado: 'por_digitalizar',
  limpieza: null,
  motivoLimpieza: null,
  ...extra,
})

describe('Digitalización toma el archivo del registro', () => {
  const conArchivo = new Set(['d-1', 'd-2', 'd-3', 'd-4', 'd-5'])

  it('toma los documentos por digitalizar que traen su archivo', () => {
    const documentos = [doc('d-1'), doc('d-9')] // d-9 no trae archivo
    expect(documentosPorTomar(documentos, conArchivo, new Set()).map((d) => d.id)).toEqual(['d-1'])
  })

  it('no toma lo que ya tomó, ni lo que ya se está limpiando o ya se limpió', () => {
    const documentos = [
      doc('d-1'),
      doc('d-2', { estado: 'en_digitalizacion', limpieza: 'limpiando' }),
      doc('d-3', { estado: 'en_calidad', limpieza: 'limpio' }),
      doc('d-4', { estado: 'borrador' }),
    ]
    expect(documentosPorTomar(documentos, conArchivo, new Set(['d-1']))).toEqual([])
    expect(documentosPorTomar(documentos, conArchivo, new Set()).map((d) => d.id)).toEqual(['d-1'])
  })

  it('«Subir escaneo» se pide solo cuando el documento no tiene imagen', () => {
    expect(pideSubirEscaneo({ estado: 'por_digitalizar', motivo: null }, true)).toBe(false) // trae su archivo: se toma solo
    expect(pideSubirEscaneo({ estado: 'por_digitalizar', motivo: null }, false)).toBe(true) // sin imagen: hay que subirlo
  })

  it('si tomar el archivo falló (servicio caído), se ofrece subirlo a mano', () => {
    expect(pideSubirEscaneo({ estado: 'por_digitalizar', motivo: 'El servicio de limpieza no está activo.' }, true)).toBe(true)
  })

  it('en los demás estados (con error, devuelto, etc.) el botón sigue donde estaba', () => {
    for (const estado of ['con_error', 'limpio', 'limpio_con_avisos', 'corregido_a_mano', 'limpiando'] as const) {
      expect(pideSubirEscaneo({ estado, motivo: null }, true), estado).toBe(true)
    }
  })

  it('el archivo del registro se borra cuando ya no hace falta, pero un borrador lo conserva', () => {
    const documentos = [
      doc('d-1'), // espera su escaneo: lo necesita
      doc('d-2', { estado: 'en_digitalizacion', limpieza: 'limpiando' }), // se está limpiando: lo necesita
      doc('d-3', { estado: 'en_calidad', limpieza: 'limpio' }), // ya limpio: sobra
      doc('d-4', { estado: 'publicado', limpieza: 'limpio' }), // sobra
      doc('d-5', { estado: 'borrador' }), // todavía no se registra: lo conserva
    ]
    expect(archivosYaUsados(documentos, conArchivo)).toEqual(['d-3', 'd-4'])
  })
})

describe('el motivo de la devolución en la cola de Digitalización', () => {
  const observacion = (extra: Partial<Observacion>): Observacion => ({
    id: 'o-1',
    documentoId: 'd-1',
    tipoError: 'imagen',
    descripcion: 'La página 2 está cortada en el borde derecho.',
    estado: 'abierta',
    marcadaPorId: 'u-silvia',
    fecha: '2026-11-06T08:31:20',
    paginaNumero: 2,
    ...extra,
  })
  const filas = (documentos: Documento[], observaciones: Observacion[]) =>
    construirFilas({ documentos, paginas: [], solicitudes: datos.solicitudes, cajas: datos.cajas, progreso: [], fallo: () => undefined, observaciones })

  it('un documento devuelto muestra lo que escribió Calidad y la página señalada', () => {
    const [fila] = filas([doc('d-1', { estado: 'observado_imagen', limpieza: 'limpio' })], [observacion({})])
    expect(fila!.devolucion).toMatchObject({ motivo: 'La página 2 está cortada en el borde derecho.', paginaNumero: 2 })
  })

  it('si Calidad no señaló una página, solo trae el motivo', () => {
    const [fila] = filas([doc('d-1', { estado: 'observado_imagen', limpieza: 'limpio' })], [observacion({ paginaNumero: null })])
    expect(fila!.devolucion).toMatchObject({ motivo: 'La página 2 está cortada en el borde derecho.', paginaNumero: null })
  })

  it('con dos devoluciones, la más reciente; las resueltas o de datos no cuentan', () => {
    const [fila] = filas(
      [doc('d-1', { estado: 'observado_imagen', limpieza: 'limpio' })],
      [
        observacion({ id: 'o-1', descripcion: 'Vieja', fecha: '2026-11-01T10:00:00' }),
        observacion({ id: 'o-2', descripcion: 'Nueva', fecha: '2026-11-06T10:00:00' }),
        observacion({ id: 'o-3', descripcion: 'Resuelta', estado: 'resuelta', fecha: '2026-11-07T10:00:00' }),
        observacion({ id: 'o-4', descripcion: 'De datos', tipoError: 'datos', fecha: '2026-11-08T10:00:00' }),
      ],
    )
    expect(fila!.devolucion?.motivo).toBe('Nueva')
  })

  it('un documento que no fue devuelto no trae devolución', () => {
    const [fila] = filas([doc('d-1')], [observacion({})])
    expect(fila!.devolucion).toBeNull()
  })
})
