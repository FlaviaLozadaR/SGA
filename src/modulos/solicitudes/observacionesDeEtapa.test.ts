import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const auxiliar = { usuarioId: 'u-marco', rol: 'auxiliar' as const }

describe('observaciones del procesamiento', () => {
  it('se anotan en la etapa en que está la solicitud y quedan en su historial', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const despues = await sv.solicitudes.anotarObservacion('s-405', { motivo: 'Faltan páginas', texto: ' Faltan dos hojas ' }, auxiliar)
    expect(despues.incidencias).toMatchObject([{ etapa: 'produccion', motivo: 'Faltan páginas', texto: 'Faltan dos hojas', porId: 'u-marco' }])
    const evento = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === 's-405').at(-1)
    expect(evento).toMatchObject({ accion: 'Anotó una observación', detalle: 'Producción · Faltan páginas: Faltan dos hojas' })
  })

  it('se pueden anotar en una etapa por la que ya pasó, pero no en una que no empezó', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const despues = await sv.solicitudes.anotarObservacion('s-405', { motivo: 'Caja mal etiquetada', texto: '', etapa: 'recoleccion' }, auxiliar)
    expect(despues.incidencias?.at(-1)).toMatchObject({ etapa: 'recoleccion' })
    await expect(sv.solicitudes.anotarObservacion('s-405', { motivo: 'Sistema caído', texto: '', etapa: 'digitalizacion' }, auxiliar)).rejects.toThrow(/todavía no pasó/)
  })

  it('pide un motivo, explica «Otro» y solo la anota quien procesa', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    await expect(sv.solicitudes.anotarObservacion('s-405', { motivo: '', texto: 'x' }, auxiliar)).rejects.toThrow(/motivo/)
    await expect(sv.solicitudes.anotarObservacion('s-405', { motivo: 'Otro', texto: ' ' }, auxiliar)).rejects.toThrow(/Explica/)
    await expect(sv.solicitudes.anotarObservacion('s-405', { motivo: 'Sistema caído', texto: '' }, { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow()
  })
})
