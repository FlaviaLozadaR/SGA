import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { motivoNoPermitidoDocumento, type Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { etapaDelDocumento } from './repositorio'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const AUXILIAR: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const ADMIN: Actor = { usuarioId: 'u-paola', rol: 'administrador' }

/** La primera solicitud con documentos en Calidad, puesta en Control de Calidad. */
function enControlDeCalidad() {
  const datos = structuredClone(originales)
  const documento = datos.documentos.find((d) => d.estado === 'en_calidad')!
  const solicitud = datos.solicitudes.find((s) => s.id === documento.solicitudId)!
  Object.assign(solicitud, { estado: 'en_calidad', responsableDeProduccionId: 'u-marco' })
  return { servicios: serviciosDePrueba(datos, null), solicitud, documento }
}

describe('Ingreso dura hasta que se decide terminarlo', () => {
  it('un borrador de una solicitud que sigue en Ingreso se ve en Ingreso; en Producción, en Producción', () => {
    expect(etapaDelDocumento({ estado: 'borrador' }, { estado: 'recibida', formato: 'fisico' })).toBe('ingreso')
    expect(etapaDelDocumento({ estado: 'borrador' }, { estado: 'asignada', formato: 'fisico' })).toBe('ingreso')
    expect(etapaDelDocumento({ estado: 'borrador' }, { estado: 'en_proceso', formato: 'fisico' })).toBe('procesamiento')
  })
})

describe('devolver la solicitud desde Control de Calidad', () => {
  it('vuelve completa a Producción, a quien la trabajó, con el motivo', async () => {
    const { servicios, solicitud } = enControlDeCalidad()
    const devuelta = await servicios.solicitudes.devolverAProduccion(solicitud.id, 'Revisar las fechas', SUPERVISOR)
    expect(devuelta).toMatchObject({ estado: 'en_proceso', responsableId: 'u-marco', devolucionDeCalidad: { motivo: 'Revisar las fechas', porId: 'u-lucia' } })
    const documentos = await listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } })
    expect(documentos.some((d) => d.estado === 'en_calidad')).toBe(false)
    expect(documentos.some((d) => d.estado === 'observado_datos')).toBe(true)
  })

  it('pide un motivo y solo lo hace un Supervisor', async () => {
    const { servicios, solicitud } = enControlDeCalidad()
    await expect(servicios.solicitudes.devolverAProduccion(solicitud.id, '  ', SUPERVISOR)).rejects.toThrow(/corregir/)
    for (const actor of [AUXILIAR]) await expect(servicios.solicitudes.devolverAProduccion(solicitud.id, 'x', actor)).rejects.toThrow()
  })

  it('cualquier Supervisor revisa y corrige, no solo el elegido; el administrador también; el Auxiliar no', () => {
    const { solicitud, documento } = enControlDeCalidad()
    const abierta = { ...solicitud, responsableId: 'u-otro-supervisor' }
    expect(motivoNoPermitidoDocumento(documento, abierta, SUPERVISOR)).toBeNull()
    expect(motivoNoPermitidoDocumento(documento, abierta, ADMIN)).toBeNull()
    for (const actor of [AUXILIAR]) expect(motivoNoPermitidoDocumento(documento, abierta, actor)).toMatch(/solo la revisan los Supervisores/)
  })
})
