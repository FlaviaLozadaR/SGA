import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { Actor, Documento, Lote } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SILVIA: Actor = { usuarioId: 'u-silvia', rol: 'calidad' }
const OTROS: Actor[] = [
  { usuarioId: 'u-lucia', rol: 'archivo_central' },
  { usuarioId: 'u-marco', rol: 'produccion' },
  { usuarioId: 'u-ruben', rol: 'digitalizacion' },
  { usuarioId: 'u-andrea', rol: 'usuario_final' },
  { usuarioId: 'u-paola', rol: 'administrador' },
]
const HORA = '2026-11-05T10:30:00'
const LOTE = 'l-2026-0162'

let datos: DatosEjemplo
let servicios: ReturnType<typeof serviciosDePrueba>
let enCalidad: Documento[]

beforeEach(() => {
  datos = structuredClone(originales)
  servicios = serviciosDePrueba(datos)
  enCalidad = datos.documentos.filter((d) => d.loteId === LOTE && d.estado === 'en_calidad')
})

const lote = (): Promise<Lote> => servicios.lotes.obtener(LOTE)
const delLote = async () => (await listarTodo(servicios.documentos)).filter((d) => d.loteId === LOTE)
const eventos = (entidad: 'lote' | 'documento' | 'caja' | 'solicitud', id: string) =>
  listarTodo(servicios.historial, { filtros: { entidad, entidadId: id } })

describe('el lote de ejemplo', () => {
  it('es el LOTE-2026-0162: 15 documentos, 13 en calidad y 2 devueltos', async () => {
    expect((await lote()).codigo).toBe('LOTE-2026-0162')
    expect((await lote()).estado).toBe('en_calidad')
    expect(enCalidad).toHaveLength(13)
    expect((await delLote()).filter((d) => d.estado.startsWith('observado'))).toHaveLength(2)
  })
})

describe('aprobar el lote', () => {
  it('publica de una vez todos los documentos en calidad', async () => {
    const resultado = await servicios.calidad.aprobarLote(LOTE, SILVIA)
    expect(resultado.documentos).toHaveLength(13)
    expect(resultado.documentos.every((d) => d.estado === 'publicado')).toBe(true)
    for (const d of enCalidad) expect((await servicios.documentos.obtener(d.id)).estado).toBe('publicado')
  })

  it('el lote queda Aprobado, con fecha y cifras al día', async () => {
    const { lote: aprobado } = await servicios.calidad.aprobarLote(LOTE, SILVIA)
    expect(aprobado.estado).toBe('aprobado')
    expect(aprobado.fechaAprobado).toBe('2026-11-05')
    expect(aprobado.aprobados).toBe(13)
    expect(aprobado.cantidadDocumentos).toBe(13)
    expect(aprobado.paginas).toBe(enCalidad.reduce((t, d) => t + d.cantidadPaginas, 0))
    expect(await lote()).toEqual(aprobado)
  })

  it('los dos devueltos salen del lote y siguen observados', async () => {
    const devueltos = (await delLote()).filter((d) => d.estado.startsWith('observado'))
    await servicios.calidad.aprobarLote(LOTE, SILVIA)
    for (const d of devueltos) {
      const ahora = await servicios.documentos.obtener(d.id)
      expect(ahora.estado).toBe(d.estado)
      expect(ahora.loteId).toBeNull()
    }
    expect((await delLote()).every((d) => d.estado === 'publicado')).toBe(true)
  })

  it('historial: un evento en el lote y uno por cada documento publicado', async () => {
    await servicios.calidad.aprobarLote(LOTE, SILVIA)
    const delLoteEventos = (await eventos('lote', LOTE)).filter((e) => e.accion === 'Aprobó el lote')
    expect(delLoteEventos).toHaveLength(1)
    expect(delLoteEventos[0]).toMatchObject({ usuarioId: 'u-silvia', valorAnterior: 'En calidad', valorNuevo: 'Aprobado', fecha: HORA })
    expect(delLoteEventos[0]?.detalle).toContain('13 documentos')
    expect(delLoteEventos[0]?.detalle).toContain('fuera del lote')
    for (const d of enCalidad) {
      const e = (await eventos('documento', d.id)).filter((x) => x.accion === 'Aprobó y publicó el documento')
      expect(e, d.codigoBarras).toHaveLength(1)
      expect(e[0]).toMatchObject({ usuarioId: 'u-silvia', valorNuevo: 'publicado' })
      expect(e[0]?.detalle).toContain('LOTE-2026-0162')
    }
  })

  it('la caja avanza solo si todos sus documentos quedaron publicados', async () => {
    const r = await servicios.calidad.aprobarLote(LOTE, SILVIA)
    const todosPublicados = (await listarTodo(servicios.documentos))
      .filter((d) => d.cajaId === 'cx-390' && d.estado !== 'anulado')
      .every((d) => d.estado === 'publicado')
    expect(r.cajas.length > 0).toBe(todosPublicados)
  })

  it('no se aprueba dos veces', async () => {
    await servicios.calidad.aprobarLote(LOTE, SILVIA)
    await expect(servicios.calidad.aprobarLote(LOTE, SILVIA)).rejects.toThrow(/ya está aprobado/)
    expect((await eventos('lote', LOTE)).filter((e) => e.accion === 'Aprobó el lote')).toHaveLength(1)
  })

  it('solo Calidad aprueba el lote y, si otro lo intenta, nada cambia', async () => {
    for (const actor of OTROS) await expect(servicios.calidad.aprobarLote(LOTE, actor)).rejects.toThrow(/Solo Calidad/)
    expect((await lote()).estado).toBe('en_calidad')
    for (const d of enCalidad) expect((await servicios.documentos.obtener(d.id)).estado).toBe('en_calidad')
  })

  it('un lote en digitalización o que no existe no se aprueba', async () => {
    await expect(servicios.calidad.aprobarLote('l-2026-0163', SILVIA)).rejects.toThrow(/en Digitalización/)
    await expect(servicios.calidad.aprobarLote('l-9999', SILVIA)).rejects.toThrow(/no existe/)
  })
})

describe('devolver uno y aprobar el resto', () => {
  const motivo = 'La página 2 está cortada en el borde derecho.'

  it('el devuelto sale del lote, queda observado y el lote conserva al resto', async () => {
    const [primero] = enCalidad as [Documento]
    const { documento } = await servicios.calidad.devolver(primero.id, { motivo, paginaNumero: null }, SILVIA)
    expect(documento.estado).toBe('observado_imagen')
    expect(documento.loteId).toBeNull()
    expect((await lote()).estado).toBe('en_calidad')
    expect((await lote()).cantidadDocumentos).toBe(14)
    expect((await lote()).paginas).toBe((await delLote()).reduce((t, d) => t + d.cantidadPaginas, 0))
    const salida = (await eventos('lote', LOTE)).find((e) => e.accion === 'Un documento salió del lote')
    expect(salida).toMatchObject({ usuarioId: 'u-silvia', valorAnterior: primero.codigoBarras })
    expect(salida?.detalle).toContain(motivo)
  })

  it('luego se aprueba el resto del lote sin el devuelto', async () => {
    const [primero] = enCalidad as [Documento]
    await servicios.calidad.devolver(primero.id, { motivo, paginaNumero: null }, SILVIA)
    const r = await servicios.calidad.aprobarLote(LOTE, SILVIA)
    expect(r.documentos).toHaveLength(12)
    expect(r.documentos.some((d) => d.id === primero.id)).toBe(false)
    expect((await servicios.documentos.obtener(primero.id)).estado).toBe('observado_imagen')
    expect(r.lote.estado).toBe('aprobado')
  })

  it('un lote queda aprobado cuando todos sus documentos están publicados, aunque se haya ido uno a uno', async () => {
    const [ultimo, ...otros] = [...enCalidad].reverse() as [Documento, ...Documento[]]
    for (const d of otros) await servicios.calidad.aprobar(d.id, SILVIA)
    expect((await lote()).estado).toBe('en_calidad')
    await servicios.calidad.aprobar(ultimo.id, SILVIA)
    expect((await lote()).estado).toBe('aprobado')
    expect((await eventos('lote', LOTE)).filter((e) => e.accion === 'Aprobó el lote')).toHaveLength(1)
    expect((await servicios.documentos.obtener(ultimo.id)).estado).toBe('publicado')
  })

  it('si el único documento sin publicar se devuelve, el lote queda aprobado con el resto', async () => {
    const [ultimo, ...otros] = [...enCalidad].reverse() as [Documento, ...Documento[]]
    for (const d of otros) await servicios.calidad.aprobar(d.id, SILVIA)
    await servicios.calidad.devolver(ultimo.id, { motivo, paginaNumero: null }, SILVIA)
    const aprobado = await lote()
    expect(aprobado.estado).toBe('aprobado')
    expect(aprobado.cantidadDocumentos).toBe(12)
  })
})
