import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { Actor, Caja, Documento, Solicitud } from '@/modelo'
import { estadoDeCola } from '@/modelo'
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

function clonar(): DatosEjemplo {
  return JSON.parse(JSON.stringify(originales)) as DatosEjemplo
}

/**
 * Dos documentos en calidad, solos en su propia caja y en su propia solicitud: así se ve cuándo la caja y la
 * solicitud avanzan sin que otros documentos de los datos de ejemplo se metan en la cuenta.
 */
function escenario() {
  const datos = clonar()
  const [a, b] = datos.documentos.filter((d) => d.estado === 'en_calidad') as [Documento, Documento]
  const caja: Caja = { ...datos.cajas[0]!, id: 'cx-prueba', numero: '013999999', estado: 'en_calidad', tipo: 'temporal' }
  const solicitud: Solicitud = { ...datos.solicitudes[0]!, id: 's-prueba', codigoGenerico: 'SOL-2026-9999', estado: 'en_digitalizacion' }
  datos.cajas.push(caja)
  datos.solicitudes.push(solicitud)
  for (const d of [a, b]) Object.assign(d, { cajaId: caja.id, solicitudId: solicitud.id })
  datos.paginas = datos.paginas.filter((p) => p.documentoId !== a.id && p.documentoId !== b.id)
  return { datos, a, b }
}

let servicios: ReturnType<typeof serviciosDePrueba>
let a: Documento
let b: Documento

beforeEach(() => {
  const e = escenario()
  servicios = serviciosDePrueba(e.datos)
  a = e.a
  b = e.b
})

const documento = (id: string) => servicios.documentos.obtener(id)
const eventosDe = (entidad: 'documento' | 'caja' | 'solicitud', id: string) =>
  listarTodo(servicios.historial, { filtros: { entidad, entidadId: id } })

describe('aprobar', () => {
  it('es una sola decisión: el documento pasa a publicado', async () => {
    const resultado = await servicios.calidad.aprobar(a.id, SILVIA)
    expect(resultado.documento.estado).toBe('publicado')
    expect((await documento(a.id)).estado).toBe('publicado')
  })

  it('deja en el historial quién, cuándo y qué', async () => {
    await servicios.calidad.aprobar(a.id, SILVIA)
    const evento = (await eventosDe('documento', a.id)).find((e) => e.accion === 'Aprobó y publicó el documento')
    expect(evento).toMatchObject({ usuarioId: 'u-silvia', valorAnterior: 'en_calidad', valorNuevo: 'publicado' })
    expect(evento?.fecha).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
    expect(evento?.detalle).toBeTruthy()
  })

  it('anota en el historial qué avisos traía el documento', async () => {
    const e = escenario()
    e.datos.paginas.push(
      { id: `${e.a.id}-p1`, documentoId: e.a.id, numero: 1, archivo: 'x', estadoLimpieza: 'limpia', motivoDuda: null },
      { id: `${e.a.id}-p2`, documentoId: e.a.id, numero: 2, archivo: 'x', estadoLimpieza: 'dudosa', motivoDuda: 'Ángulo grande.' },
      { id: `${e.a.id}-p3`, documentoId: e.a.id, numero: 3, archivo: 'x', estadoLimpieza: 'corregida', motivoDuda: null },
    )
    const s = serviciosDePrueba(e.datos)
    await s.calidad.aprobar(e.a.id, SILVIA)
    const evento = (await listarTodo(s.historial, { filtros: { entidad: 'documento', entidadId: e.a.id } })).find((x) => x.accion === 'Aprobó y publicó el documento')
    expect(evento?.detalle).toContain('la página 2, dudosas')
    expect(evento?.detalle).toContain('la página 3 corregidas a mano')
  })

  it('no hay segunda aprobación: lo ya publicado no se vuelve a decidir', async () => {
    await servicios.calidad.aprobar(a.id, SILVIA)
    await expect(servicios.calidad.aprobar(a.id, SILVIA)).rejects.toThrow(/ya está publicado/)
    await expect(servicios.calidad.devolver(a.id, { motivo: 'Una página borrosa.', paginaNumero: null }, SILVIA)).rejects.toThrow(/ya está publicado/)
    expect((await documento(a.id)).estado).toBe('publicado')
    expect((await eventosDe('documento', a.id)).filter((e) => e.accion === 'Aprobó y publicó el documento')).toHaveLength(1)
  })

  it('un documento que no está en calidad no se aprueba', async () => {
    const porDigitalizar = originales.documentos.find((d) => d.estado === 'por_digitalizar')!
    await expect(servicios.calidad.aprobar(porDigitalizar.id, SILVIA)).rejects.toThrow(/no llegó a Calidad/)
  })

  it('un documento que no existe da un mensaje claro', async () => {
    await expect(servicios.calidad.aprobar('d-9999', SILVIA)).rejects.toThrow(/no existe/)
  })

  it('aprobar resuelve las observaciones abiertas que el documento tuviera', async () => {
    const e = escenario()
    e.datos.observaciones.push({ id: 'o-90', documentoId: e.a.id, tipoError: 'imagen', descripcion: 'Borrosa', estado: 'abierta', marcadaPorId: 'u-silvia', fecha: '2026-11-01T10:00:00', paginaNumero: 1 })
    const s = serviciosDePrueba(e.datos)
    await s.calidad.aprobar(e.a.id, SILVIA)
    expect((await s.observaciones.obtener('o-90')).estado).toBe('resuelta')
  })
})

describe('permisos', () => {
  it('solo Calidad aprueba; los demás roles solo ven el estado y nada cambia', async () => {
    for (const actor of OTROS) {
      await expect(servicios.calidad.aprobar(a.id, actor)).rejects.toThrow(/Solo Calidad/)
    }
    expect((await documento(a.id)).estado).toBe('en_calidad')
    expect((await eventosDe('documento', a.id)).filter((e) => e.fecha.startsWith('2026-11-0') && e.accion.includes('Aprobó'))).toEqual([])
  })

  it('solo Calidad devuelve', async () => {
    for (const actor of OTROS) {
      await expect(servicios.calidad.devolver(a.id, { motivo: 'Una página borrosa.', paginaNumero: null }, actor)).rejects.toThrow(/Solo Calidad/)
    }
    expect((await documento(a.id)).estado).toBe('en_calidad')
    expect((await servicios.observaciones.listar({ filtros: { documentoId: a.id } })).elementos).toHaveLength(0)
  })
})

describe('devolver a Digitalización', () => {
  const motivo = 'La página 2 está cortada en el borde derecho.'

  it('el documento queda «observado por imagen» con una observación abierta con el motivo', async () => {
    const { documento: devuelto, observacion } = await servicios.calidad.devolver(a.id, { motivo, paginaNumero: 2 }, SILVIA)
    expect(devuelto.estado).toBe('observado_imagen')
    expect(observacion).toMatchObject({ documentoId: a.id, tipoError: 'imagen', descripcion: motivo, estado: 'abierta', marcadaPorId: 'u-silvia', paginaNumero: 2 })
    const guardadas = (await servicios.observaciones.listar({ filtros: { documentoId: a.id } })).elementos
    expect(guardadas).toHaveLength(1)
  })

  it('deja en el historial quién, cuándo y el motivo', async () => {
    await servicios.calidad.devolver(a.id, { motivo, paginaNumero: 2 }, SILVIA)
    const evento = (await eventosDe('documento', a.id)).find((e) => e.accion === 'Devolvió a Digitalización')
    expect(evento).toMatchObject({ usuarioId: 'u-silvia', valorAnterior: 'en_calidad', valorNuevo: 'observado_imagen' })
    expect(evento?.detalle).toContain(`Página 2: ${motivo}`)
    expect(evento?.fecha).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('sin página señalada, el motivo va solo', async () => {
    await servicios.calidad.devolver(a.id, { motivo, paginaNumero: null }, SILVIA)
    expect((await eventosDe('documento', a.id)).find((e) => e.accion === 'Devolvió a Digitalización')?.detalle).toContain(motivo)
  })

  it('el motivo es obligatorio: sin él no cambia nada', async () => {
    for (const malo of ['', '   ', 'mal', 'x'.repeat(301)]) {
      await expect(servicios.calidad.devolver(a.id, { motivo: malo, paginaNumero: null }, SILVIA)).rejects.toThrow()
    }
    expect((await documento(a.id)).estado).toBe('en_calidad')
    expect((await servicios.observaciones.listar({ filtros: { documentoId: a.id } })).elementos).toHaveLength(0)
    expect((await eventosDe('documento', a.id)).some((e) => e.accion === 'Devolvió a Digitalización')).toBe(false)
  })

  it('el mensaje del motivo faltante es claro', async () => {
    await expect(servicios.calidad.devolver(a.id, { motivo: '', paginaNumero: null }, SILVIA)).rejects.toThrow(/Escribe el motivo/)
    await expect(servicios.calidad.devolver(a.id, { motivo: 'mal', paginaNumero: null }, SILVIA)).rejects.toThrow(/al menos 10 letras/)
  })

  it('la página señalada tiene que existir en el escaneo', async () => {
    const e = escenario()
    for (const n of [1, 2]) e.datos.paginas.push({ id: `${e.a.id}-p${n}`, documentoId: e.a.id, numero: n, archivo: 'x', estadoLimpieza: 'limpia', motivoDuda: null })
    const s = serviciosDePrueba(e.datos)
    await expect(s.calidad.devolver(e.a.id, { motivo, paginaNumero: 5 }, SILVIA)).rejects.toThrow(/entre 1 y 2/)
    await expect(s.calidad.devolver(e.a.id, { motivo, paginaNumero: 0 }, SILVIA)).rejects.toThrow(/entre 1 y 2/)
    await expect(s.calidad.devolver(e.a.id, { motivo, paginaNumero: 2 }, SILVIA)).resolves.toBeTruthy()
  })

  it('el documento devuelto vuelve a la cola de Digitalización como «por digitalizar»', async () => {
    const { documento: devuelto } = await servicios.calidad.devolver(a.id, { motivo, paginaNumero: null }, SILVIA)
    expect(estadoDeCola(devuelto)).toBe('por_digitalizar')
  })

  it('un documento devuelto no se vuelve a devolver ni se aprueba hasta que regrese', async () => {
    await servicios.calidad.devolver(a.id, { motivo, paginaNumero: null }, SILVIA)
    await expect(servicios.calidad.devolver(a.id, { motivo, paginaNumero: null }, SILVIA)).rejects.toThrow(/ya se devolvió/)
    await expect(servicios.calidad.aprobar(a.id, SILVIA)).rejects.toThrow(/ya se devolvió/)
  })

  it('los ids de las observaciones no se repiten', async () => {
    const primero = await servicios.calidad.devolver(a.id, { motivo, paginaNumero: null }, SILVIA)
    const segundo = await servicios.calidad.devolver(b.id, { motivo, paginaNumero: null }, SILVIA)
    expect(primero.observacion.id).not.toBe(segundo.observacion.id)
  })
})

describe('qué pasa con la caja', () => {
  it('sigue como estaba mientras quede un documento sin publicar', async () => {
    const resultado = await servicios.calidad.aprobar(a.id, SILVIA)
    expect(resultado.caja).toBeNull()
    expect((await servicios.cajas.obtener('cx-prueba')).estado).toBe('en_calidad')
  })

  it('queda aprobada al publicarse el último documento, y lo deja en su historial', async () => {
    await servicios.calidad.aprobar(a.id, SILVIA)
    const resultado = await servicios.calidad.aprobar(b.id, SILVIA)
    expect(resultado.caja?.estado).toBe('aprobada')
    expect((await servicios.cajas.obtener('cx-prueba')).estado).toBe('aprobada')
    const evento = (await eventosDe('caja', 'cx-prueba')).find((e) => e.accion === 'La caja quedó aprobada')
    expect(evento).toMatchObject({ usuarioId: 'u-silvia', valorNuevo: 'Aprobada' })
  })

  it('un documento devuelto impide que la caja se apruebe', async () => {
    await servicios.calidad.aprobar(a.id, SILVIA)
    await servicios.calidad.devolver(b.id, { motivo: 'Una página borrosa.', paginaNumero: null }, SILVIA)
    expect((await servicios.cajas.obtener('cx-prueba')).estado).toBe('en_digitalizacion')
  })

  it('devolver un documento regresa a digitalización una caja que estaba en calidad', async () => {
    await servicios.calidad.devolver(a.id, { motivo: 'Una página borrosa.', paginaNumero: null }, SILVIA)
    expect((await servicios.cajas.obtener('cx-prueba')).estado).toBe('en_digitalizacion')
    expect((await eventosDe('caja', 'cx-prueba')).some((e) => e.accion === 'Un documento volvió a Digitalización')).toBe(true)
  })
})

describe('qué pasa con la solicitud', () => {
  it('se completa sola al publicarse su último documento', async () => {
    const primero = await servicios.calidad.aprobar(a.id, SILVIA)
    expect(primero.solicitud).toBeNull()
    expect((await servicios.solicitudes.obtener('s-prueba')).estado).toBe('en_digitalizacion')
    const ultimo = await servicios.calidad.aprobar(b.id, SILVIA)
    expect(ultimo.solicitud?.estado).toBe('completada')
    expect((await servicios.solicitudes.obtener('s-prueba')).estado).toBe('completada')
    const evento = (await eventosDe('solicitud', 's-prueba')).find((e) => e.accion === 'La solicitud quedó completada')
    expect(evento).toMatchObject({ usuarioId: 'u-silvia', valorAnterior: 'en_digitalizacion', valorNuevo: 'completada' })
  })

  it('no se completa si todavía queda un documento por decidir', async () => {
    await servicios.calidad.aprobar(a.id, SILVIA)
    await servicios.calidad.devolver(b.id, { motivo: 'Una página borrosa.', paginaNumero: null }, SILVIA)
    expect((await servicios.solicitudes.obtener('s-prueba')).estado).toBe('en_digitalizacion')
  })
})

describe('publicado queda listo para la búsqueda', () => {
  it('el documento aprobado queda con el estado «publicado» y los mismos datos de siempre', async () => {
    const antes = await documento(a.id)
    await servicios.calidad.aprobar(a.id, SILVIA)
    const despues = await documento(a.id)
    expect({ ...despues, estado: antes.estado }).toEqual(antes)
    expect(despues.estado).toBe('publicado')
  })

  it('todo se guarda o nada: un cambio fallido no deja nada a medias', async () => {
    // Sin permiso se rechaza antes de tocar nada.
    await expect(servicios.calidad.aprobar(b.id, OTROS[0]!)).rejects.toThrow()
    expect((await servicios.cajas.obtener('cx-prueba')).estado).toBe('en_calidad')
    expect((await servicios.solicitudes.obtener('s-prueba')).estado).toBe('en_digitalizacion')
  })
})
