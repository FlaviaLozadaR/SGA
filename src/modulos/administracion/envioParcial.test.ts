import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { etapaDelDocumento } from './repositorio'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

/** Una solicitud digital en Control de Calidad con dos documentos por lo menos, ya verificada. */
function preparada() {
  const datos = structuredClone(originales)
  const solicitud = datos.solicitudes.find((s) => datos.documentos.filter((d) => d.solicitudId === s.id && d.estado !== 'anulado').length >= 2)!
  const suyos = datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado')
  Object.assign(solicitud, { estado: 'en_calidad', formato: 'digital', responsableId: null, verificacionDeCalidad: null, cantidadDocumentos: suyos.length })
  // Todos con los datos del primero, para que ninguno se rechace por incompleto.
  const { id: _id, codigoBarras: _barras, codigoDocumento: _codigo, ...comunes } = structuredClone(suyos[0]!)
  for (const d of suyos) Object.assign(d, comunes, { estado: 'en_calidad' })
  const servicios = serviciosDePrueba(datos, null)
  const documentos = () => listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } })
  return { servicios, id: solicitud.id, primero: suyos[0]!.id, total: suyos.length, documentos }
}

const responsable = originales.usuarios.find((u) => u.activo && u.roles.includes('auxiliar'))!.id

describe('enviar solo algunos documentos de una solicitud', () => {
  it('el enviado pasa de etapa, los demás quedan y la solicitud queda repartida', async () => {
    const { servicios, id, primero, total, documentos } = preparada()
    await servicios.solicitudes.verificarCalidad(id, true, SUPERVISOR)
    const despues = await servicios.solicitudes.enviarADigitalizacion(id, responsable, SUPERVISOR, undefined, [primero])
    expect(despues).toMatchObject({ estado: 'en_calidad', repartida: true })
    const lista = await documentos()
    const enviado = lista.find((d) => d.id === primero)!
    expect(enviado).toMatchObject({ estado: 'por_digitalizar', responsableDeEtapaId: responsable })
    expect(etapaDelDocumento(enviado, despues)).toBe('digitalizacion')
    expect(lista.filter((d) => d.estado === 'en_calidad')).toHaveLength(total - 1)
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: id } })
    expect(eventos.some((e) => e.accion === 'Envió documentos a Digitalización' && e.detalle?.startsWith('Sacó '))).toBe(true)
  })

  it('al enviar el resto, la solicitud vuelve a estar junta', async () => {
    const { servicios, id, primero, documentos } = preparada()
    await servicios.solicitudes.verificarCalidad(id, true, SUPERVISOR)
    await servicios.solicitudes.enviarADigitalizacion(id, responsable, SUPERVISOR, undefined, [primero])
    const despues = await servicios.solicitudes.enviarADigitalizacion(id, responsable, SUPERVISOR)
    expect(despues).toMatchObject({ estado: 'en_digitalizacion', repartida: false, responsableId: responsable })
    expect((await documentos()).every((d) => d.responsableDeEtapaId === undefined)).toBe(true)
  })

  it('no deja enviar un documento que no está en esa etapa', async () => {
    const { servicios, id, primero } = preparada()
    await expect(servicios.solicitudes.enviarACalidad(id, SUPERVISOR, [primero])).rejects.toThrow(/Producción/)
  })
})
