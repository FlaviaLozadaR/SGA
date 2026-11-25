import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { esArchivoFinal, esArchivoIntermedio } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { FILTROS_DE_ARCHIVO_FINAL_VACIOS, filasDeArchivoFinal, filtrarArchivoFinal, formatearDuracion } from './archivoFinal'
import { filasDeOperaciones } from './operaciones'

const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' as const }

/** Los dos primeros documentos que ya están en Archivo Intermedio (publicados, sin despachar). */
function enIntermedio() {
  const copia = structuredClone(datos)
  const ids = copia.documentos.filter((d) => esArchivoIntermedio(d)).slice(0, 2).map((d) => d.id)
  return { copia, ids }
}

describe('de Archivo Intermedio a Archivo Externo (Archivo Final)', () => {
  it('los documentos elegidos salen juntos, con la misma remesa, y pasan a Archivo Final', async () => {
    const { copia, ids } = enIntermedio()
    expect(ids).toHaveLength(2)
    const sv = serviciosDePrueba(copia)
    const despachados = await sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: ' CAJA-EXT-0108 ', contenedor: 'CONT-0465' }, supervisor)
    expect(despachados.map((d) => d.despachoExterno?.remesa)).toEqual(['REM-2026-0001', 'REM-2026-0001'])
    expect(despachados[0]!.despachoExterno).toMatchObject({ cajaExterna: 'CAJA-EXT-0108', contenedor: 'CONT-0465', porId: 'u-lucia', fecha: '2026-11-05T10:30:00' })
    expect(despachados.every((d) => esArchivoFinal(d))).toBe(true)
    // Otro despacho recibe la remesa que sigue.
    const otro = enIntermedio()
    const sv2 = serviciosDePrueba(otro.copia)
    await sv2.documentos.despacharAArchivoExterno([otro.ids[0]!], { cajaExterna: 'C1', contenedor: 'K1' }, supervisor)
    const segundo = await sv2.documentos.despacharAArchivoExterno([otro.ids[1]!], { cajaExterna: 'C2', contenedor: 'K2' }, supervisor)
    expect(segundo[0]!.despachoExterno?.remesa).toBe('REM-2026-0002')
  })

  it('pide la caja y el contenedor, solo lo despacha el Supervisor o un Auxiliar, y no repite un documento ya despachado', async () => {
    const { copia, ids } = enIntermedio()
    const sv = serviciosDePrueba(copia)
    await expect(sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: '', contenedor: 'K' }, supervisor)).rejects.toThrow(/Caja Externa/)
    await expect(sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: 'C', contenedor: ' ' }, supervisor)).rejects.toThrow(/Caja Externa/)
    await expect(sv.documentos.despacharAArchivoExterno([], { cajaExterna: 'C', contenedor: 'K' }, supervisor)).rejects.toThrow()
    for (const actor of [{ usuarioId: 'u-paola', rol: 'administrador' }, { usuarioId: 'u-oscar', rol: 'usuario' }] as const) {
      await expect(sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: 'C', contenedor: 'K' }, actor), actor.rol).rejects.toThrow()
    }
    await sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: 'C', contenedor: 'K' }, { usuarioId: 'u-marco', rol: 'auxiliar' })
    await expect(sv.documentos.despacharAArchivoExterno(ids, { cajaExterna: 'C', contenedor: 'K' }, supervisor)).rejects.toThrow(/Archivo Intermedio/)
  })

  it('lo despachado sale de Operaciones y queda en Archivo Final, con su historial', async () => {
    const { copia, ids } = enIntermedio()
    const sv = serviciosDePrueba(copia)
    await sv.documentos.despacharAArchivoExterno([ids[0]!], { cajaExterna: 'C', contenedor: 'K' }, supervisor)
    const documentos = await listarTodo(sv.documentos)
    const solicitudes = await listarTodo(sv.solicitudes)
    const historial = await listarTodo(sv.historial)
    expect(filasDeOperaciones(solicitudes, documentos, historial).some((f) => f.documento?.id === ids[0])).toBe(false)
    expect(filasDeOperaciones(solicitudes, documentos, historial).some((f) => f.documento?.id === ids[1])).toBe(true)
    const finales = filasDeArchivoFinal(documentos, solicitudes, historial)
    expect(finales.map((f) => f.documento.id)).toEqual([ids[0]])
    expect(historial.at(-1)).toMatchObject({ entidad: 'documento', entidadId: ids[0], accion: 'Despachó a Archivo Externo' })
  })
})

describe('la pantalla de Archivo Final', () => {
  async function conUnDespacho() {
    const { copia, ids } = enIntermedio()
    const sv = serviciosDePrueba(copia)
    await sv.documentos.despacharAArchivoExterno([ids[0]!], { cajaExterna: 'CAJA-EXT-0108', contenedor: 'CONT-0465' }, supervisor)
    return filasDeArchivoFinal(await listarTodo(sv.documentos), await listarTodo(sv.solicitudes), await listarTodo(sv.historial))
  }
  const nombreDe = (id: string) => datos.usuarios.find((u) => u.id === id)?.nombre ?? ''

  it('mide cuánto tardó todo el proceso, desde el ingreso hasta el despacho', async () => {
    const [fila] = await conUnDespacho()
    expect(fila!.cierre).toBe('2026-11-05T10:30:00')
    expect(fila!.duracionMs).toBeGreaterThan(0)
  })

  it('se busca por caja, contenedor, remesa, código o responsable, y se filtra por origen', async () => {
    const filas = await conUnDespacho()
    const buscar = (texto: string, extra = {}) => filtrarArchivoFinal(filas, { ...FILTROS_DE_ARCHIVO_FINAL_VACIOS, texto, ...extra }, nombreDe)
    for (const texto of ['caja-ext-0108', 'cont-0465', 'REM-2026-0001', filas[0]!.solicitud.codigoGenerico, 'juan carlos']) expect(buscar(texto), texto).toHaveLength(1)
    expect(buscar('zzzzzz')).toHaveLength(0)
    const formato = filas[0]!.solicitud.formato
    expect(buscar('', { origen: formato })).toHaveLength(1)
    expect(buscar('', { origen: formato === 'digital' ? 'fisico' : 'digital' })).toHaveLength(0)
    expect(buscar('', { desde: '2099-01-01' })).toHaveLength(0)
  })

  it('la duración se escribe corta', () => {
    expect(formatearDuracion(0)).toBe('0m')
    expect(formatearDuracion(3 * 3_600_000 + 10 * 60_000)).toBe('3h 10m')
    expect(formatearDuracion(25 * 3_600_000 + 45 * 60_000)).toBe('1d 1h 45m')
    expect(formatearDuracion(null)).toBeNull()
  })
})
