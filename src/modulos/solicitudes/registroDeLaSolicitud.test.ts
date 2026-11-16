import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Actor, Documento, EstadoSolicitud, Solicitud } from '@/modelo'
import { crearServiciosMock } from '@/servicios/mock'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { botonRegistrarEnLote, contarBorradores, mensajeDeBorradores } from './registroDeLaSolicitud'

const MARCO: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const OTRO: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' }
const ARCHIVO: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

const solicitud = (estado: EstadoSolicitud, extra: Partial<Solicitud> = {}): Solicitud => ({
  ...datos.solicitudes[0]!,
  codigoGenerico: 'SOL-2026-0405',
  responsableId: 'u-marco',
  estado,
  ...extra,
})
const doc = (estado: Documento['estado']) => ({ estado })

describe('aviso de borradores al finalizar el registro', () => {
  it('cuenta los borradores de la solicitud', () => {
    expect(contarBorradores([doc('borrador'), doc('por_digitalizar'), doc('borrador'), doc('anulado')])).toBe(2)
  })

  it('sin borradores no hay nada que avisar', () => {
    expect(contarBorradores([doc('por_digitalizar'), doc('en_calidad')])).toBe(0)
    expect(contarBorradores([])).toBe(0)
  })

  it('el mensaje dice cuántos son y qué pasa con ellos', () => {
    expect(mensajeDeBorradores(3)).toBe(
      'Hay 3 documentos en borrador que no pasarán a Digitalización y no se podrán editar después. ¿Finalizar de todos modos?',
    )
    expect(mensajeDeBorradores(1)).toBe(
      'Hay 1 documento en borrador que no pasará a Digitalización y no se podrá editar después. ¿Finalizar de todos modos?',
    )
  })

  it('lo que dice el aviso es cierto: tras finalizar, los borradores ya no se pueden registrar ni editar', async () => {
    const copia = structuredClone(datos)
    const servicios = crearServiciosMock(new OcrSimulado(copia.ejemplosOcr, 0), copia, { almacenamiento: null })
    const s = copia.solicitudes.find((x) => x.codigoGenerico === 'SOL-2026-0405')!
    const antes = copia.documentos.filter((d) => d.solicitudId === s.id)
    expect(contarBorradores(antes)).toBeGreaterThan(0)

    await servicios.solicitudes.completarRegistro(s.id, MARCO)
    const despues = (await servicios.documentos.listar({ filtros: { solicitudId: s.id }, tamanoPagina: 100 })).elementos
    // Siguen en borrador (no pasan a Digitalización)...
    expect(contarBorradores(despues)).toBe(contarBorradores(antes))
    // ...y ya no se pueden editar.
    const borrador = despues.find((d) => d.estado === 'borrador')!
    const { id: _id, codigoBarras: _c, clase: _cl, estado: _e, loteId: _l, gestorId: _g, fechaRegistro: _f, ...datosDelBorrador } = borrador
    await expect(servicios.documentos.guardar(datosDelBorrador, MARCO, borrador.id)).rejects.toThrow(/ya no admite documentos/)
  })
})

describe('«Registrar en lote» según el estado de la solicitud', () => {
  it('con la solicitud asignada o en proceso, su responsable puede usarlo', () => {
    for (const estado of ['asignada', 'en_proceso'] as const) {
      expect(botonRegistrarEnLote(solicitud(estado), MARCO), estado).toEqual({ habilitado: true, motivo: null })
    }
  })

  it('tras finalizar el registro (en digitalización o completada) queda deshabilitado, con el motivo', () => {
    for (const estado of ['en_digitalizacion', 'completada'] as const) {
      const boton = botonRegistrarEnLote(solicitud(estado), MARCO)
      expect(boton.habilitado, estado).toBe(false)
      expect(boton.motivo, estado).toBe('El registro ya terminó: la solicitud no admite documentos nuevos.')
    }
  })

  it('cancelada, o aún sin asignar, tampoco', () => {
    expect(botonRegistrarEnLote(solicitud('cancelada'), MARCO)).toEqual({ habilitado: false, motivo: 'La solicitud está cancelada.' })
    for (const estado of ['enviada', 'recibida'] as const) {
      expect(botonRegistrarEnLote(solicitud(estado), MARCO)).toEqual({ habilitado: false, motivo: 'La solicitud todavía no está asignada a Producción.' })
    }
  })

  it('cualquier Colaborador o el administrador puede, sea o no el responsable; el Usuario no', () => {
    expect(botonRegistrarEnLote(solicitud('en_proceso'), OTRO).habilitado).toBe(true)
    expect(botonRegistrarEnLote(solicitud('en_proceso'), ARCHIVO).habilitado).toBe(true)
    expect(botonRegistrarEnLote(solicitud('en_proceso'), { usuarioId: 'u-paola', rol: 'administrador' }).habilitado).toBe(true)
    expect(botonRegistrarEnLote(solicitud('en_proceso'), { usuarioId: 'u-oscar', rol: 'usuario' })).toMatchObject({ habilitado: false, motivo: expect.stringContaining('Colaborador') })
  })

  it('el servicio lo confirma: finalizar cierra la puerta del registro en lote', async () => {
    const copia = structuredClone(datos)
    const servicios = crearServiciosMock(new OcrSimulado(copia.ejemplosOcr, 0), copia, { almacenamiento: null })
    const s = copia.solicitudes.find((x) => x.codigoGenerico === 'SOL-2026-0405')!
    expect(botonRegistrarEnLote(s, MARCO).habilitado).toBe(true)
    const finalizada = await servicios.solicitudes.completarRegistro(s.id, MARCO)
    expect(finalizada.estado).toBe('en_digitalizacion')
    expect(botonRegistrarEnLote(finalizada, MARCO).habilitado).toBe(false)
  })
})
