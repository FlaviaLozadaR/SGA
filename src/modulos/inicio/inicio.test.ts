import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import { ROLES, type Rol } from '@/modelo'
import { idsConSubareas } from '@/lib/gerencias'
import { rutaDe, describirFiltros } from '@/navegacion/destinos'
import { PANTALLAS } from '@/navegacion/pantallas'
import { crearServiciosMock } from '@/servicios/mock'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { cargarActividad, eventosDelRol } from './actividad'
import { cargarBandeja } from './bandeja'
import { cargarContadores, cargarContadoresDeTrabajo, diasPromedioAprobacion } from './contadores'
import { etapaDe, resumir } from './etapas'
import { destinoDeEtapa } from './InicioFlujo'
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
  gestor: 'u-alejandra',
  usuario: 'u-oscar',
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

describe('destinos de las etapas en Inicio', () => {
  it('lleva cada etapa a Operaciones filtrada para los roles de archivo', () => {
    for (const rol of ['administrador', 'colaborador', 'auxiliar'] as const) {
      for (const etapa of ['recoleccion', 'ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo'] as const) {
        expect(destinoDeEtapa(etapa, rol)).toEqual({ pantallaId: 'operaciones', filtros: { etapa } })
      }
    }
  })

  it('mantiene al Usuario final en sus solicitudes, con el filtro de etapa', () => {
    expect(destinoDeEtapa('recoleccion', 'usuario')).toEqual({
      pantallaId: 'entrega-documental',
      filtros: { etapa: 'recoleccion' },
    })
  })
})

describe('el Gestor ve su Gerencia', () => {
  it('lleva cada etapa a Entrega documental, como el Usuario', () => {
    expect(destinoDeEtapa('ingreso', 'gestor')).toEqual({ pantallaId: 'entrega-documental', filtros: { etapa: 'ingreso' } })
  })

  it('sus números cuentan las entregas de toda su Gerencia, no solo las que pidió él', async () => {
    const c = await cargarContadores(contexto('gestor'))
    expect(c.map((x) => x.id)).toEqual(['gerencia-entregas', 'gerencia-en-proceso', 'gerencia-archivados', 'gerencia-tiempo'])
    const deLaGerencia = datos.solicitudes.filter((s) => s.gerenciaId === 'g-peb-pro-omsan' && s.estado !== 'cancelada')
    expect(deLaGerencia.length).toBeGreaterThan(0)
    expect(valores(c)['gerencia-entregas']).toBe(deLaGerencia.length)
    expect(datos.solicitudes.some((s) => s.gerenciaId === 'g-peb-pro-omsan' && s.solicitanteId !== 'u-alejandra')).toBe(true)
  })

  it('no tiene pendientes de trabajo', async () => {
    expect(await cargarBandeja(contexto('gestor'))).toEqual([])
  })
})

describe('contadores del flujo en el Inicio', () => {
  it('son cuatro: ingreso, proceso y control, digitalización y archivados este mes', async () => {
    const c = valores(await cargarContadores(contexto('auxiliar')))
    expect(Object.keys(c)).toEqual(['en-ingreso', 'en-proceso-y-control', 'en-digitalizacion', 'archivados-este-mes'])
    expect(c['en-ingreso']).toBe(datos.solicitudes.filter((s) => ['enviada', 'recibida'].includes(s.estado)).length)
    const enCalidad = new Set(datos.documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
    const digitalizacion = datos.solicitudes.filter((s) => s.estado === 'en_digitalizacion')
    expect(c['en-digitalizacion']).toBe(digitalizacion.filter((s) => !enCalidad.has(s.id)).length)
    expect(c['en-proceso-y-control']).toBe(datos.solicitudes.filter((s) => ['asignada', 'en_proceso'].includes(s.estado)).length + digitalizacion.filter((s) => enCalidad.has(s.id)).length)
  })

  it('«archivados este mes» cuenta los documentos publicados de lotes aprobados en el mes de la fecha de referencia', async () => {
    const mes = datos.configuracion.fechaReferencia.slice(0, 7)
    const lotes = new Set(datos.lotes.filter((l) => l.fechaAprobado?.slice(0, 7) === mes).map((l) => l.id))
    const esperado = datos.documentos.filter((d) => d.estado === 'publicado' && d.loteId && lotes.has(d.loteId)).length
    expect(valores(await cargarContadores(contexto('auxiliar')))['archivados-este-mes']).toBe(esperado)
  })

  it('el texto de apoyo sale de los datos: físicas y digitales, y el porcentaje con código de barras', async () => {
    const c = await cargarContadores(contexto('auxiliar'))
    const ingreso = datos.solicitudes.filter((s) => ['enviada', 'recibida'].includes(s.estado))
    expect(c[0]!.ayuda).toBe(`${ingreso.filter((s) => s.formato !== 'digital').length} físicas · ${ingreso.filter((s) => s.formato === 'digital').length} digitales`)
    expect(c[3]!.ayuda).toMatch(/^(\d+% con código de trazabilidad|Sin documentos archivados este mes)$/)
    // Si un documento archivado pierde su código, el porcentaje baja.
    const mes = datos.configuracion.fechaReferencia.slice(0, 7)
    const lotes = new Set(datos.lotes.filter((l) => l.fechaAprobado?.slice(0, 7) === mes).map((l) => l.id))
    const doc = datos.documentos.find((d) => d.estado === 'publicado' && d.loteId && lotes.has(d.loteId))
    if (doc) {
      doc.codigoBarras = ''
      expect((await cargarContadores(contexto('auxiliar')))[3]!.ayuda).not.toBe('100% con código de trazabilidad')
    }
  })

  it('distingue Recolección física de Ingreso digital, conservando ambas en el resumen de entrada', () => {
    const base = datos.solicitudes[0]!
    const fisica = { ...base, id: 's-fisica-pendiente', estado: 'enviada' as const, formato: 'fisico' as const }
    const digital = { ...base, id: 's-digital-pendiente', estado: 'enviada' as const, formato: 'digital' as const }
    expect(etapaDe(fisica, new Set())).toBe('recoleccion')
    expect(etapaDe(digital, new Set())).toBe('ingreso')
    const resumen = resumir([fisica, digital], [])
    expect(resumen.porEtapa.recoleccion).toBe(1)
    expect(resumen.porEtapa.ingreso).toBe(1)
    expect(resumen.fisicas).toBe(1)
    expect(resumen.digitales).toBe(1)
  })

  it('Administrador, Supervisor y Auxiliar ven los mismos cuatro indicadores globales', async () => {
    const supervisor = valores(await cargarContadores(contexto('colaborador')))
    expect(valores(await cargarContadores(contexto('administrador')))).toEqual(supervisor)
    expect(valores(await cargarContadores(contexto('auxiliar')))).toEqual(supervisor)
  })
})

describe('contadores de trabajo del Supervisor (ya no se ven en el Inicio, pero se calculan)', () => {
  it('son cinco, uno por etapa, y se calculan de los datos', async () => {
    const id = 'u-daniela'
    expect(valores(await cargarContadoresDeTrabajo(contexto('auxiliar', id)))).toEqual({
      'mis-solicitudes': datos.solicitudes.filter((s) => s.responsableId === id && ['asignada', 'en_proceso'].includes(s.estado)).length,
      'documentos-por-corregir': datos.documentos.filter((d) => d.gestorId === id && ['borrador', 'observado_datos'].includes(d.estado)).length,
      'mis-cajas': datos.cajas.filter((c) => c.responsableId === id && ['abierta', 'en_digitalizacion', 'en_calidad'].includes(c.estado)).length,
      cola: datos.documentos.filter((d) => ['por_digitalizar', 'en_digitalizacion', 'observado_imagen'].includes(d.estado)).length,
      'lotes-pendientes': datos.lotes.filter((l) => l.estado === 'en_calidad').length,
    })
  })

  it('lo propio cuenta por persona: cada Supervisor ve lo que tiene asignado', async () => {
    for (const id of ['u-daniela', 'u-marco']) {
      const c = valores(await cargarContadoresDeTrabajo(contexto('auxiliar', id)))
      expect(c['mis-solicitudes']).toBe(datos.solicitudes.filter((s) => s.responsableId === id && ['asignada', 'en_proceso'].includes(s.estado)).length)
    }
  })

  it('una observación de imagen no cuenta como «por corregir» de datos, pero una de datos sí', async () => {
    const documento = datos.documentos.find((d) => d.gestorId === 'u-daniela' && d.estado === 'publicado')!
    const antes = valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))['documentos-por-corregir']!
    documento.estado = 'observado_imagen'
    expect(valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))['documentos-por-corregir']).toBe(antes)
    documento.estado = 'observado_datos'
    expect(valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))['documentos-por-corregir']).toBe(antes + 1)
  })

  it('un lote que llega a Calidad sube el contador de lotes por aprobar', async () => {
    const antes = valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))['lotes-pendientes']!
    const lote = datos.lotes.find((l) => l.estado !== 'en_calidad' && l.estado !== 'aprobado')
    if (lote) {
      lote.estado = 'en_calidad'
      expect(valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))['lotes-pendientes']).toBe(antes + 1)
    }
  })

  it('el promedio de días es correcto y no inventa un valor sin lotes', () => {
    const lote = (fechaRecibido: string, fechaAprobado: string | null) => ({ ...originales.lotes[0]!, fechaRecibido, fechaAprobado })
    expect(diasPromedioAprobacion([lote('2026-10-01', '2026-10-05'), lote('2026-10-01', '2026-10-11')])).toBe(7)
    expect(diasPromedioAprobacion([lote('2026-10-01', null)])).toBeNull()
    expect(diasPromedioAprobacion([])).toBeNull()
  })
})

describe('contadores del Usuario', () => {
  it('son cuatro y cuentan solo lo que pidió la persona, más los archivados de su gerencia', async () => {
    // Óscar es el Usuario de la demo; con otra persona, que no pidió nada, todo da cero.
    for (const id of ['u-oscar', 'u-hernan']) {
      const propias = datos.solicitudes.filter((s) => s.solicitanteId === id)
      const cuantas = (estados: string[]) => propias.filter((s) => estados.includes(s.estado)).length
      const c = valores(await cargarContadores(contexto('usuario', id)))
      expect(Object.keys(c)).toEqual(['mis-activas', 'mis-en-digitalizacion', 'mis-archivados', 'mis-enviadas'])
      expect(c['mis-activas']).toBe(cuantas(['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion']))
      expect(c['mis-en-digitalizacion']).toBe(cuantas(['en_digitalizacion']))
      expect(c['mis-enviadas']).toBe(cuantas(['enviada', 'recibida']))
    }
  })

  it('«archivados» son los documentos publicados de la gerencia principal de la persona, con sus subáreas', async () => {
    const sv = contexto('usuario', 'u-oscar').servicios
    const ficha = await sv.usuariosAdministrados.obtener('u-oscar')
    const ids = idsConSubareas(ficha.gerenciaPrincipalId!, datos.gerencias)
    const esperado = datos.documentos.filter((d) => d.estado === 'publicado' && ids.has(d.gerenciaId)).length
    expect(valores(await cargarContadores(contexto('usuario', 'u-oscar')))['mis-archivados']).toBe(esperado)
  })

  it('una solicitud nueva suma a las activas y a «esperan a Archivo» solo de quien la pidió', async () => {
    const antes = valores(await cargarContadores(contexto('usuario', 'u-oscar')))
    datos.solicitudes.push({ ...datos.solicitudes[0]!, id: 's-nueva-usuario', estado: 'enviada', solicitanteId: 'u-oscar', responsableId: null })
    const despues = valores(await cargarContadores(contexto('usuario', 'u-oscar')))
    expect(despues['mis-activas']).toBe(antes['mis-activas']! + 1)
    expect(despues['mis-enviadas']).toBe(antes['mis-enviadas']! + 1)
    expect(valores(await cargarContadores(contexto('usuario', 'u-hernan')))['mis-enviadas']).toBe(
      datos.solicitudes.filter((s) => s.solicitanteId === 'u-hernan' && ['enviada', 'recibida'].includes(s.estado)).length,
    )
  })

  it('no tiene pendientes de trabajo en la bandeja', async () => {
    expect(await cargarBandeja(contexto('usuario'))).toEqual([])
  })
})

describe.each(ROLES)('destinos de %s', (rol) => {
  const permitida = (pantallaId: string) => {
    const pantalla = PANTALLAS.find((p) => p.id === pantallaId)
    expect(pantalla, pantallaId).toBeDefined()
    expect(pantalla!.roles, `${pantallaId} no es para ${rol}`).toContain(rol)
  }

  it('cada contador lleva a una pantalla disponible para el rol', async () => {
    for (const contador of await cargarContadores(contexto(rol))) {
      permitida(contador.destino.pantallaId)
    }
  })

  it('los indicadores de Administrador son los mismos que los de Supervisor', async () => {
    const contador = (await cargarContadores(contexto(rol))).find((c) => c.id === 'tipos-documentales')
    expect(contador).toBeUndefined()
    if (rol === 'administrador') {
      expect(valores(await cargarContadores(contexto(rol)))).toEqual(valores(await cargarContadores(contexto('colaborador'))))
    }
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
    const c = valores(await cargarContadoresDeTrabajo(contexto('auxiliar')))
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
  it('el Supervisor ve la bitácora completa, del más reciente al más antiguo', async () => {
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

  it('existe para el Supervisor y los Auxiliares, no para el Usuario ni el administrador', async () => {
    for (const rol of ROLES) {
      const operativo = rol === 'colaborador' || rol === 'auxiliar'
      expect(tieneGrafico(rol), rol).toBe(operativo)
      const serie = await cargarSerieSemanal(contexto(rol))
      expect(serie === null, rol).toBe(!operativo)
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
