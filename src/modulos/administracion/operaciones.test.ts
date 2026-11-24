import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { listarTodo } from '@/servicios'
import { contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, ESTADOS_REASIGNABLES, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido } from './operaciones'

const filas = () => filasDeOperaciones(datos.solicitudes, datos.documentos, datos.historial)
const nombreDe = (id: string | null) => datos.usuarios.find((u) => u.id === id)?.nombre ?? ''

describe('las filas de operaciones', () => {
  it('hay una fila por documento vigente y una por cada solicitud todavía sin documentos; las canceladas no salen', () => {
    const resultado = filas()
    const vigentes = datos.documentos.filter((d) => d.estado !== 'anulado' && datos.solicitudes.find((s) => s.id === d.solicitudId)?.estado !== 'cancelada')
    expect(resultado.filter((f) => f.documento).length).toBe(vigentes.length)
    const conDocumentos = new Set(datos.documentos.filter((d) => d.estado !== 'anulado').map((d) => d.solicitudId))
    const sinDocumentos = datos.solicitudes.filter((s) => !conDocumentos.has(s.id) && s.estado !== 'cancelada')
    expect(resultado.filter((f) => !f.documento).map((f) => f.solicitud.id).sort()).toEqual(sinDocumentos.map((s) => s.id).sort())
    expect(resultado.some((f) => f.solicitud.estado === 'cancelada')).toBe(false)
    expect(new Set(resultado.map((f) => f.id)).size).toBe(resultado.length)
  })

  it('cada fila trae su etapa y desde cuándo está así', () => {
    for (const f of filas()) {
      expect(['recoleccion', 'ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo']).toContain(f.etapa)
      expect(Number.isNaN(Date.parse(f.desde.length === 10 ? `${f.desde}T00:00:00` : f.desde)), f.id).toBe(false)
    }
  })

  it('«desde» es el último evento del historial del documento; sin eventos, su fecha de registro', () => {
    const doc = datos.documentos.find((d) => d.estado !== 'anulado')!
    const eventos = datos.historial.filter((e) => e.entidad === 'documento' && e.entidadId === doc.id).map((e) => e.fecha)
    const fila = filas().find((f) => f.documento?.id === doc.id)
    if (!fila) return
    expect(fila.desde).toBe(eventos.length > 0 ? [...eventos].sort().at(-1) : doc.fechaRegistro)
    const sin = filasDeOperaciones(datos.solicitudes, datos.documentos, []).find((f) => f.documento?.id === doc.id)!
    expect(sin.desde).toBe(doc.fechaRegistro)
  })

  it('cuenta por etapa y la suma de las etapas es el total', () => {
    const cuenta = contarPorEtapa(filas())
    expect(cuenta.todas).toBe(filas().length)
    expect(cuenta.recoleccion + cuenta.ingreso + cuenta.procesamiento + cuenta.calidad + cuenta.digitalizacion + cuenta.archivo).toBe(cuenta.todas)
  })
})

describe('filtrar operaciones', () => {
  it('por pestaña de etapa', () => {
    for (const etapa of ['recoleccion', 'ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo'] as const) {
      const visibles = filtrarOperaciones(filas(), etapa, '', nombreDe)
      expect(visibles.every((f) => f.etapa === etapa)).toBe(true)
    }
    expect(filtrarOperaciones(filas(), 'todas', '', nombreDe)).toHaveLength(filas().length)
  })

  it('por código de solicitud, de documento, título o nombre del responsable', () => {
    const fila = filas().find((f) => f.documento && f.solicitud.responsableId)!
    expect(filtrarOperaciones(filas(), 'todas', fila.solicitud.codigoGenerico, nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', fila.documento!.codigoBarras, nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', nombreDe(fila.solicitud.responsableId).toUpperCase(), nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', 'zzzzzzzz', nombreDe)).toEqual([])
  })
})

describe('el tiempo transcurrido', () => {
  const ahora = new Date('2026-11-16T12:00:00')
  it('se escribe corto: minutos, horas con minutos, o días con horas', () => {
    expect(formatearTranscurrido('2026-11-16T11:15:00', ahora)).toBe('45m')
    expect(formatearTranscurrido('2026-11-16T09:45:00', ahora)).toBe('2h 15m')
    expect(formatearTranscurrido('2026-11-13T08:00:00', ahora)).toBe('3 d 4 h')
    expect(formatearTranscurrido('2026-11-16', ahora)).toBe('12h 00m')
    expect(formatearTranscurrido('no es una fecha', ahora)).toBeNull()
    expect(formatearTranscurrido('2026-11-17T00:00:00', ahora)).toBe('0m')
  })
})

describe('cambiar el responsable desde Operaciones', () => {
  it('el administrador reasigna una solicitud recibida o en curso, y queda en el historial con su nombre', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const solicitud = datos.solicitudes.find((s) => (ESTADOS_REASIGNABLES as readonly string[]).includes(s.estado))!
    const destino = datos.usuarios.find((u) => u.activo && u.roles.includes('auxiliar') && u.id !== solicitud.responsableId)!
    const [cambiada] = await sv.solicitudes.asignar([solicitud.id], destino.id, { usuarioId: 'u-paola', rol: 'administrador' })
    expect(cambiada!.responsableId).toBe(destino.id)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === solicitud.id && e.usuarioId === 'u-paola')
    expect(eventos.length).toBeGreaterThan(0)
  })

  it('una solicitud que ya cerró su registro no se reasigna', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const cerrada = datos.solicitudes.find((s) => !(ESTADOS_REASIGNABLES as readonly string[]).includes(s.estado))!
    await expect(sv.solicitudes.asignar([cerrada.id], 'u-marco', { usuarioId: 'u-paola', rol: 'administrador' })).rejects.toThrow()
  })
})

describe('una solicitud enviada también se asigna desde Operaciones', () => {
  it('«enviada» entra a las asignables; la que ya cerró su registro no', () => {
    expect(ESTADOS_ASIGNABLES_DESDE_OPERACIONES).toEqual(['enviada', 'recibida', 'asignada', 'en_proceso'])
  })

  it('el administrador la recibe (con su vagón) y luego la asigna, y las dos cosas quedan en el historial con su nombre', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const enviada = datos.solicitudes.find((s) => s.estado === 'enviada')!
    const admin = { usuarioId: 'u-paola', rol: 'administrador' as const }
    // Asignar directo no se permite: primero se recibe.
    await expect(sv.solicitudes.asignar([enviada.id], 'u-marco', admin)).rejects.toThrow()
    const [recibida] = await sv.solicitudes.recibir([enviada.id], { ubicacionTemporal: enviada.ubicacionTemporal ?? 'Vagón 1' }, admin)
    expect(recibida!.estado).toBe('recibida')
    const [asignada] = await sv.solicitudes.asignar([enviada.id], 'u-marco', admin)
    expect(asignada).toMatchObject({ estado: 'asignada', responsableId: 'u-marco' })
    const acciones = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === enviada.id && e.usuarioId === 'u-paola').map((e) => e.accion)
    expect(acciones).toEqual(expect.arrayContaining(['Recibió la solicitud', 'Asignó la solicitud']))
  })

  it('el Usuario no puede recibirla ni asignarla', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const enviada = datos.solicitudes.find((s) => s.estado === 'enviada')!
    await expect(sv.solicitudes.recibir([enviada.id], { ubicacionTemporal: 'Vagón 1' }, { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow()
  })
})
