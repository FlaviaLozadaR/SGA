import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import { ROLES, type Rol } from '@/modelo'
import { rutaDe, describirFiltros } from '@/navegacion/destinos'
import { PANTALLAS } from '@/navegacion/pantallas'
import { crearServiciosMock } from '@/servicios/mock'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { cargarActividad, eventosDelRol } from './actividad'
import { cargarBandeja } from './bandeja'
import { cargarContadores, diasPromedioAprobacion } from './contadores'
import { agruparPorSemana, cargarSerieSemanal, tieneGrafico } from './grafico'
import type { Contador, ContextoInicio } from './tipos'

/** Una copia por prueba: así se puede cambiar un dato y ver cambiar el contador. */
let datos: DatosEjemplo

beforeEach(() => {
  datos = structuredClone(originales)
})

const PERFIL_POR_ROL: Record<Rol, string> = {
  colaborador: 'u-lucia',
  auxiliar: 'u-daniela',
  administrador: 'u-paola',
}

function contexto(rol: Rol, usuarioId = PERFIL_POR_ROL[rol]): ContextoInicio {
  const usuario = datos.usuarios.find((u) => u.id === usuarioId)
  if (!usuario) throw new Error(`Sin usuario ${usuarioId}`)
  return {
    servicios: crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), datos),
    usuario,
    rol,
    usuarios: datos.usuarios,
    configuracion: datos.configuracion,
  }
}

const valores = (contadores: Contador[]) => Object.fromEntries(contadores.map((c) => [c.id, c.valor]))

describe('contadores del Colaborador', () => {
  it('son cinco, uno por etapa, y se calculan de los datos', async () => {
    const id = 'u-daniela'
    expect(valores(await cargarContadores(contexto('auxiliar', id)))).toEqual({
      'mis-solicitudes': datos.solicitudes.filter((s) => s.responsableId === id && ['asignada', 'en_proceso'].includes(s.estado)).length,
      'documentos-por-corregir': datos.documentos.filter((d) => d.gestorId === id && ['borrador', 'observado_datos'].includes(d.estado)).length,
      'mis-cajas': datos.cajas.filter((c) => c.responsableId === id && ['abierta', 'en_digitalizacion', 'en_calidad'].includes(c.estado)).length,
      cola: datos.documentos.filter((d) => ['por_digitalizar', 'en_digitalizacion', 'observado_imagen'].includes(d.estado)).length,
      'lotes-pendientes': datos.lotes.filter((l) => l.estado === 'en_calidad').length,
    })
  })

  it('lo propio cuenta por persona: cada Colaborador ve lo que tiene asignado', async () => {
    for (const id of ['u-daniela', 'u-marco']) {
      const c = valores(await cargarContadores(contexto('auxiliar', id)))
      expect(c['mis-solicitudes']).toBe(datos.solicitudes.filter((s) => s.responsableId === id && ['asignada', 'en_proceso'].includes(s.estado)).length)
    }
  })

  it('una observación de imagen no cuenta como «por corregir» de datos, pero una de datos sí', async () => {
    const documento = datos.documentos.find((d) => d.gestorId === 'u-daniela' && d.estado === 'publicado')!
    const antes = valores(await cargarContadores(contexto('auxiliar')))['documentos-por-corregir']!
    documento.estado = 'observado_imagen'
    expect(valores(await cargarContadores(contexto('auxiliar')))['documentos-por-corregir']).toBe(antes)
    documento.estado = 'observado_datos'
    expect(valores(await cargarContadores(contexto('auxiliar')))['documentos-por-corregir']).toBe(antes + 1)
  })

  it('un lote que llega a Calidad sube el contador de lotes por aprobar', async () => {
    const antes = valores(await cargarContadores(contexto('auxiliar')))['lotes-pendientes']!
    const lote = datos.lotes.find((l) => l.estado !== 'en_calidad' && l.estado !== 'aprobado')
    if (lote) {
      lote.estado = 'en_calidad'
      expect(valores(await cargarContadores(contexto('auxiliar')))['lotes-pendientes']).toBe(antes + 1)
    }
  })

  it('el promedio de días es correcto y no inventa un valor sin lotes', () => {
    const lote = (fechaRecibido: string, fechaAprobado: string | null) => ({ ...originales.lotes[0]!, fechaRecibido, fechaAprobado })
    expect(diasPromedioAprobacion([lote('2026-10-01', '2026-10-05'), lote('2026-10-01', '2026-10-11')])).toBe(7)
    expect(diasPromedioAprobacion([lote('2026-10-01', null)])).toBeNull()
    expect(diasPromedioAprobacion([])).toBeNull()
  })
})

describe('contadores de Administrador', () => {
  it('se calculan de los datos, con la ventana de actividad', async () => {
    const hoy = datos.configuracion.fechaReferencia
    const desde = '2026-10-29' // 7 días antes de la fecha de referencia
    expect(hoy).toBe('2026-11-05')
    expect(valores(await cargarContadores(contexto('administrador')))).toEqual({
      'usuarios-activos': datos.usuarios.filter((u) => u.activo).length,
      'tipos-documentales': datos.tiposDocumentales.length,
      'actividad-reciente': datos.historial.filter((e) => e.fecha.slice(0, 10) >= desde).length,
      'errores-recientes': datos.errores.filter((e) => e.fecha.slice(0, 10) >= desde).length,
    })
  })

  it('un usuario inactivo no cuenta como activo', async () => {
    const antes = valores(await cargarContadores(contexto('administrador')))['usuarios-activos']!
    datos.usuarios.find((u) => u.id === 'u-marco')!.activo = false
    expect(valores(await cargarContadores(contexto('administrador')))['usuarios-activos']).toBe(antes - 1)
  })
})

describe.each(ROLES)('destinos de %s', (rol) => {
  const permitida = (pantallaId: string) => {
    const pantalla = PANTALLAS.find((p) => p.id === pantallaId)
    expect(pantalla, pantallaId).toBeDefined()
    expect(pantalla!.roles, `${pantallaId} no es para ${rol}`).toContain(rol)
  }

  it('cada contador lleva a una pantalla del rol, con su filtro en la URL', async () => {
    for (const contador of await cargarContadores(contexto(rol))) {
      permitida(contador.destino.pantallaId)
      // «Tipos documentales» abre su pantalla completa: no hay nada que filtrar.
      if (contador.id !== 'tipos-documentales') expect(rutaDe(contador.destino), contador.id).toContain('?')
    }
  })

  it('«Tipos documentales» lleva a la pantalla de Configuración', async () => {
    const contador = (await cargarContadores(contexto(rol))).find((c) => c.id === 'tipos-documentales')
    if (rol === 'administrador') expect(rutaDe(contador!.destino)).toBe('/configuracion/tipos-documentales')
    else expect(contador).toBeUndefined()
  })

  it('cada fila de la bandeja lleva a una pantalla del rol y no repite id', async () => {
    const items = await cargarBandeja(contexto(rol))
    for (const item of items) permitida(item.destino.pantallaId)
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
  })
})

describe('coherencia de contadores y bandeja', () => {
  const cuantos = async (rol: Rol, tipo: string) => (await cargarBandeja(contexto(rol))).filter((item) => item.tipo === tipo).length

  it('«Mis pendientes» junta lo propio y lo que espera a cualquiera: solicitudes, documentos y lotes', async () => {
    const items = await cargarBandeja(contexto('auxiliar'))
    expect(new Set(items.map((i) => i.tipo))).toEqual(new Set(['Solicitud', 'Documento', 'Lote']))
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
  })

  it('están todas las solicitudes por asignar, las asignadas a la persona y los lotes por aprobar', async () => {
    const c = valores(await cargarContadores(contexto('auxiliar')))
    const items = await cargarBandeja(contexto('auxiliar'))
    const solicitudes = items.filter((i) => i.tipo === 'Solicitud')
    const porAsignar = datos.solicitudes.filter((s) => ['enviada', 'recibida'].includes(s.estado)).length
    expect(solicitudes.length).toBeGreaterThanOrEqual(porAsignar + c['mis-solicitudes']!)
    expect(await cuantos('colaborador', 'Lote')).toBeGreaterThanOrEqual(c['lotes-pendientes']!)
  })

  it('lo propio va primero: las solicitudes con documentos devueltos, luego las que tienen borradores', async () => {
    const items = (await cargarBandeja(contexto('auxiliar'))).filter((i) => i.porCorregir)
    const peso = (i: (typeof items)[number]) => ((i.porCorregir?.devueltos ?? 0) > 0 ? 0 : (i.porCorregir?.borradores ?? 0) > 0 ? 1 : 2)
    const pesos = items.map(peso)
    expect(pesos).toEqual([...pesos].sort((x, y) => x - y))
  })

  it('el texto de cada solicitud propia dice el avance y lo que hay que corregir', async () => {
    const items = (await cargarBandeja(contexto('auxiliar'))).filter((i) => i.porCorregir)
    expect(items.length).toBeGreaterThan(0)
    for (const item of items) {
      expect(item.detalle).toMatch(/^\d+ de \d+ documentos registrados/)
      const { borradores = 0, devueltos = 0 } = item.porCorregir ?? {}
      expect(/borrador/.test(item.detalle)).toBe(borradores > 0)
      expect(/devuelto/.test(item.detalle)).toBe(devueltos > 0)
    }
  })

  it('Administrador: sus pendientes son los errores abiertos', async () => {
    const items = await cargarBandeja(contexto('administrador'))
    expect(items.length).toBe(datos.errores.filter((e) => e.estado === 'abierto').length)
  })

  it('la bandeja vacía no falla', async () => {
    datos.errores = []
    expect(await cargarBandeja(contexto('administrador'))).toEqual([])
  })
})

describe('fecha de la cola de trabajo de un documento devuelto', () => {
  const HORA_REAL = '2026-11-06T08:31:20'

  /** Calidad devuelve un documento y se mira la cola de cada rol sobre los mismos servicios. */
  async function devolverDesdeCalidad() {
    const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), datos, { almacenamiento: null, ahora: () => HORA_REAL })
    const documento = datos.documentos.find((d) => d.estado === 'en_calidad')!
    await servicios.calidad.devolver(documento.id, { motivo: 'La página 1 está cortada.', paginaNumero: null }, { usuarioId: 'u-silvia', rol: 'auxiliar' })
    const filaDe = async (rol: Rol = 'colaborador') => {
      const usuario = datos.usuarios.find((u) => u.id === PERFIL_POR_ROL[rol])!
      const ctx: ContextoInicio = { servicios, usuario, rol, usuarios: datos.usuarios, configuracion: datos.configuracion }
      return (await cargarBandeja(ctx)).find((i) => i.id === `documento:${documento.id}`)
    }
    return { documento, filaDe }
  }

  it('muestra la fecha real de la devolución, no la de registro', async () => {
    const { documento, filaDe } = await devolverDesdeCalidad()
    expect(documento.fechaRegistro).not.toBe(HORA_REAL.slice(0, 10))
    const fila = await filaDe()
    expect(fila?.estado.etiqueta).toMatch(/imagen/i)
    expect(fila?.fecha).toBe(HORA_REAL)
    expect(fila?.devuelto).toBe(true)
  })

  it('sin observación abierta conserva la fecha de registro', async () => {
    const documento = datos.documentos.find((d) => d.estado === 'observado_imagen')!
    datos.observaciones = datos.observaciones.filter((o) => o.documentoId !== documento.id)
    const fila = (await cargarBandeja(contexto('auxiliar'))).find((i) => i.id === `documento:${documento.id}`)
    expect(fila?.fecha).toBe(documento.fechaRegistro)
    expect(fila?.devuelto).toBe(false)
  })

  it('un documento que no fue devuelto muestra su fecha de registro', async () => {
    const porDigitalizar = datos.documentos.find((d) => d.estado === 'por_digitalizar')!
    const fila = (await cargarBandeja(contexto('auxiliar'))).find((i) => i.id === `documento:${porDigitalizar.id}`)
    expect(fila?.fecha).toBe(porDigitalizar.fechaRegistro)
    expect(fila?.devuelto).toBe(false)
  })
})

describe('actividad por rol', () => {
  it('el Colaborador ve la bitácora completa, del más reciente al más antiguo', async () => {
    const eventos = await eventosDelRol(contexto('auxiliar'), 8)
    expect(eventos.length).toBeGreaterThan(0)
    const fechaMaxima = datos.historial.map((e) => e.fecha).sort().at(-1)
    expect(eventos[0]?.fecha).toBe(fechaMaxima)
    const fechas = eventos.map((e) => e.fecha)
    expect(fechas).toEqual([...fechas].sort().reverse())
  })

  it('el administrador ve la auditoría completa', async () => {
    const eventos = await eventosDelRol(contexto('administrador'), 8)
    const fechaMaxima = datos.historial.map((e) => e.fecha).sort().at(-1)
    expect(eventos[0]?.fecha).toBe(fechaMaxima)
  })

  it('traduce los ids internos a códigos que la gente reconoce', async () => {
    for (const rol of ROLES) {
      for (const evento of await cargarActividad(contexto(rol))) {
        expect(evento.referencia, evento.id).toBeTruthy()
        expect(evento.referencia).not.toMatch(/^(d-|cx-|s-|l-|pm-|v-|td-|u-)/)
        expect(evento.usuario).not.toBe('Usuario desconocido')
      }
    }
  })
})

describe('gráfico semanal', () => {
  const lote = (fechaAprobado: string | null, paginas = 10) => ({ ...originales.lotes[0]!, fechaAprobado, paginas })

  it('agrupa por semana de lunes a domingo y llena con cero las semanas sin datos', () => {
    const puntos = agruparPorSemana(
      [lote('2026-11-02'), lote('2026-11-05'), lote('2026-10-19'), lote('2026-01-01'), lote(null)],
      '2026-11-05',
      3,
      () => 1,
    )
    expect(puntos).toEqual([
      { semana: '2026-10-19', valor: 1 },
      { semana: '2026-10-26', valor: 0 },
      { semana: '2026-11-02', valor: 2 },
    ])
  })

  it('usa la métrica pedida', () => {
    const puntos = agruparPorSemana([lote('2026-11-02', 30), lote('2026-11-03', 12)], '2026-11-05', 1, (l) => l.paginas)
    expect(puntos).toEqual([{ semana: '2026-11-02', valor: 42 }])
  })

  it('existe para el Colaborador y los Auxiliares, no para el administrador', async () => {
    for (const rol of ROLES) {
      expect(tieneGrafico(rol), rol).toBe(rol !== 'administrador')
      const serie = await cargarSerieSemanal(contexto(rol))
      expect(serie === null, rol).toBe(rol === 'administrador')
    }
  })

  it('los datos de ejemplo tienen barras en las semanas de la demo', async () => {
    const serie = await cargarSerieSemanal(contexto('auxiliar'))
    expect(serie?.puntos).toHaveLength(datos.configuracion.semanasGrafico)
    expect(serie?.puntos.some((p) => p.valor > 0)).toBe(true)
  })
})

describe('filtros en la URL', () => {
  it('arma la ruta con listas separadas por coma', () => {
    expect(rutaDe({ pantallaId: 'solicitudes', filtros: { estado: ['recibida', 'asignada'] } })).toBe(
      '/solicitudes?estado=recibida%2Casignada',
    )
    expect(rutaDe({ pantallaId: 'solicitudes', filtros: { responsable: 'u-marco', estado: 'asignada' } })).toBe(
      '/solicitudes?responsable=u-marco&estado=asignada',
    )
    expect(rutaDe({ pantallaId: 'nueva-solicitud' })).toBe('/solicitudes/nueva')
  })

  it('llena los parámetros de la ruta y exige los que faltan', () => {
    expect(rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: 's-405' } })).toBe('/solicitudes/s-405')
    expect(() => rutaDe({ pantallaId: 'detalle-solicitud' })).toThrow(/parámetro id/)
  })

  it('rechaza una pantalla inexistente', () => {
    expect(() => rutaDe({ pantallaId: 'no-existe' })).toThrow()
  })

  it('describe el filtro en lenguaje claro', () => {
    const descrito = describirFiltros(
      new URLSearchParams('estado=por_digitalizar,observado_imagen&responsable=u-marco&raro=x'),
      originales.usuarios,
    )
    expect(descrito).toEqual([
      { nombre: 'Estado', valor: 'Por digitalizar, Observado: imagen' },
      { nombre: 'Responsable', valor: 'Samuel' },
      { nombre: 'raro', valor: 'x' },
    ])
  })
})
