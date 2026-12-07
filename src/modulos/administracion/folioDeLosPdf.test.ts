import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { folioDeLosPdf, type Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

/** Una solicitud física en Digitalización con dos documentos y un folio anotado a mano. */
function preparada() {
  const datos = structuredClone(originales)
  const solicitud = datos.solicitudes.find((s) => datos.documentos.filter((d) => d.solicitudId === s.id && d.estado !== 'anulado').length >= 2)!
  const suyos = datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado')
  Object.assign(solicitud, { estado: 'en_digitalizacion', formato: 'fisico', repartida: false, cantidadDocumentos: suyos.length })
  for (const d of suyos) Object.assign(d, { estado: 'por_digitalizar', folio: '5', pdf: null })
  const servicios = serviciosDePrueba(datos, null)
  const folios = async () => [...new Set((await listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } })).filter((d) => d.estado !== 'anulado').map((d) => d.folio))]
  const cargar = (i: number, paginas: number) => servicios.documentos.cargarPdf(suyos[i]!.id, { nombre: `${suyos[i]!.codigoDocumento ?? suyos[i]!.codigoBarras}.pdf`, tamano: 1000, paginas }, SUPERVISOR)
  return { servicios, ids: suyos.map((d) => d.id), folios, cargar }
}

describe('el folio sale de las páginas de los PDF', () => {
  it('suma las páginas de toda la solicitud, en todos sus documentos, y se actualiza al quitar', async () => {
    const { servicios, ids, folios, cargar } = preparada()
    await cargar(0, 3)
    expect(await folios()).toEqual(['3'])
    await cargar(1, 6)
    expect(await folios()).toEqual(['9'])
    await servicios.documentos.quitarPdf(ids[0]!, SUPERVISOR)
    expect(await folios()).toEqual(['6'])
    await servicios.documentos.quitarPdf(ids[1]!, SUPERVISOR)
    expect(await folios()).toEqual([null])
  })

  it('si no se pudo contar algún PDF, no inventa la suma', () => {
    const pdf = (paginas: number | null) => ({ estado: 'en_digitalizacion' as const, pdf: { nombre: 'a.pdf', tamano: 1, paginas, subidoPorId: 'u', fecha: '2026-01-01' } })
    expect(folioDeLosPdf([pdf(3), pdf(null)])).toBeNull()
    expect(folioDeLosPdf([])).toBeNull()
  })
})
