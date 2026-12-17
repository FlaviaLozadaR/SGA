import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import { ROLES, type Rol } from '@/modelo'
import { idsConSubareas } from '@/lib/gerencias'
import { rutaDe, describirFiltros } from '@/navegacion/destinos'
import { PANTALLAS } from '@/navegacion/pantallas'
import { crearServiciosMock } from '@/servicios/mock'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { cargarContadores, diasPromedioAprobacion } from './contadores'
import { etapaDe, resumir } from './etapas'
import { destinoDeEtapa } from './InicioFlujo'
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
    expect(c.find((contador) => contador.id === 'gerencia-archivados')?.destino).toEqual({
      pantallaId: 'busqueda-repositorio',
      filtros: { etapa: 'archivo' },
    })
  })
})

describe('contadores del flujo en el Inicio', () => {
  it('son cuatro: ingreso, proceso y control, digitalización y archivados este mes', async () => {
    const c = valores(await cargarContadores(contexto('auxiliar')))
    expect(Object.keys(c)).toEqual(['en-ingreso', 'en-proceso-y-control', 'en-digitalizacion', 'archivados-este-mes'])
    expect(c['en-ingreso']).toBe(datos.solicitudes.filter((s) => ['enviada', 'recibida', 'asignada'].includes(s.estado)).length)
    const enCalidad = new Set(datos.documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
    const digitalizacion = datos.solicitudes.filter((s) => s.estado === 'en_digitalizacion')
    expect(c['en-digitalizacion']).toBe(digitalizacion.filter((s) => !enCalidad.has(s.id)).length)
    expect(c['en-proceso-y-control']).toBe(datos.solicitudes.filter((s) => ['en_proceso'].includes(s.estado)).length + digitalizacion.filter((s) => enCalidad.has(s.id)).length)
  })

  it('«archivados este mes» cuenta los documentos publicados de lotes aprobados en el mes de la fecha de referencia', async () => {
    const mes = datos.configuracion.fechaReferencia.slice(0, 7)
    const lotes = new Set(datos.lotes.filter((l) => l.fechaAprobado?.slice(0, 7) === mes).map((l) => l.id))
    const esperado = datos.documentos.filter((d) => d.estado === 'publicado' && d.loteId && lotes.has(d.loteId)).length
    expect(valores(await cargarContadores(contexto('auxiliar')))['archivados-este-mes']).toBe(esperado)
  })

  it('el texto de apoyo sale de los datos: físicas y digitales, y el porcentaje con código de barras', async () => {
    const c = await cargarContadores(contexto('auxiliar'))
    const ingreso = datos.solicitudes.filter((s) => ['enviada', 'recibida', 'asignada'].includes(s.estado))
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
      datos.solicitudes.filter((s) => s.solicitanteId === 'u-hernan' && ['enviada', 'recibida', 'asignada'].includes(s.estado)).length,
    )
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
})

describe('filtros en la URL', () => {
  it('arma la ruta con listas separadas por coma', () => {
    expect(rutaDe({ pantallaId: 'entrega-documental', filtros: { estado: ['recibida', 'asignada'] } })).toBe(
      '/vista-general/entrega-documental?estado=recibida%2Casignada',
    )
    expect(rutaDe({ pantallaId: 'entrega-documental', filtros: { responsable: 'u-marco', estado: 'asignada' } })).toBe(
      '/vista-general/entrega-documental?responsable=u-marco&estado=asignada',
    )
    expect(rutaDe({ pantallaId: 'nueva-solicitud' })).toBe('/solicitudes/nueva')
  })

  it('llena los parámetros de la ruta y exige los que faltan', () => {
    expect(rutaDe({ pantallaId: 'detalle-documento-entrega', parametros: { documentoId: 'd-0001' } })).toBe('/vista-general/entrega-documental/documentos/d-0001')
    expect(() => rutaDe({ pantallaId: 'detalle-documento-entrega' })).toThrow(/parámetro documentoId/)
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
      { nombre: 'Responsable', valor: 'Samuel Enrique Garcia Guazace' },
      { nombre: 'raro', valor: 'x' },
    ])
  })
})

describe('promedio de días de los lotes', () => {
  it('el promedio de días es correcto y no inventa un valor sin lotes', () => {
    const lote = (fechaRecibido: string, fechaAprobado: string | null) => ({ ...originales.lotes[0]!, fechaRecibido, fechaAprobado })
    expect(diasPromedioAprobacion([lote('2026-10-01', '2026-10-05'), lote('2026-10-01', '2026-10-11')])).toBe(7)
    expect(diasPromedioAprobacion([lote('2026-10-01', null)])).toBeNull()
    expect(diasPromedioAprobacion([])).toBeNull()
  })
})
