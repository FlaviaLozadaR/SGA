import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { DatosCaja } from '@/modelo'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { listarTodo } from '@/servicios'

// cx-401: temporal, g-peb-pro-omsan, abierta, responsableId: u-daniela (10 documentos con contenedores)
// Solo el Supervisor crea y cierra cajas.
const ACTOR_PRODUCCION = { usuarioId: 'u-lucia', rol: 'colaborador' as const }
const ACTOR_ARCHIVO = { usuarioId: 'u-lucia', rol: 'colaborador' as const }
const CAJA_TEMPORAL_ID = 'cx-401'
const GERENCIA_PROD = 'g-peb-pro-omsan'

function cloneDatos(): DatosEjemplo {
  return JSON.parse(JSON.stringify(originales)) as DatosEjemplo
}

describe('cajas: crear caja', () => {
  it('crea una caja temporal con los datos indicados', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    const datosCaja: DatosCaja = {
      tipo: 'temporal',
      gerenciaId: GERENCIA_PROD,
      ubicacion: 'Vagón de prueba',
      codigoAnterior: null,
      precinto1: null,
      precinto2: null,
      descripcion: 'Caja de prueba',
      fechaRecepcion: '2026-11-05',
    }
    const caja = await sv.cajas.crear(datosCaja, ACTOR_PRODUCCION)
    expect(caja.tipo).toBe('temporal')
    expect(caja.gerenciaId).toBe(GERENCIA_PROD)
    expect(caja.ubicacion).toBe('Vagón de prueba')
    expect(caja.estado).toBe('abierta')
    expect(caja.numero).toMatch(/^\d{9}$/)
  })

  it('rechaza crear caja a un Auxiliar que no es reemplazante', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    await expect(
      sv.cajas.crear(
        { tipo: 'temporal', gerenciaId: GERENCIA_PROD, ubicacion: 'X', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
        { usuarioId: 'u-marco', rol: 'auxiliar' },
      ),
    ).rejects.toThrow('Tu rol no permite crear cajas.')
  })
})

describe('cajas: cierre de caja temporal', () => {
  let datos: DatosEjemplo

  beforeEach(() => {
    datos = cloneDatos()
  })

  it('cierre mueve todos los documentos y deja historial en ambas cajas', async () => {
    const sv = serviciosDePrueba(datos)

    // Crear caja definitiva de destino en la misma gerencia
    const cajaDef = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: GERENCIA_PROD, ubicacion: 'Archivo Central', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: 'Destino', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )

    // Obtener documentos de la caja temporal
    const docsAntes = await listarTodo(sv.documentos, { filtros: { cajaId: CAJA_TEMPORAL_ID } })
    expect(docsAntes.length).toBeGreaterThan(0)

    const movimientos = docsAntes.map((d) => ({ documentoId: d.id, contenedor: d.contenedor ?? 'Contenedor 1' }))

    const resultado = await sv.cajas.cerrar(
      { cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaDef.id, movimientos },
      ACTOR_PRODUCCION,
    )

    expect(resultado.cajaOrigen.estado).toBe('cerrada')
    expect(resultado.documentos.length).toBe(docsAntes.length)

    // Los documentos deben estar en la caja destino ahora
    const docsDespues = await listarTodo(sv.documentos, { filtros: { cajaId: cajaDef.id } })
    expect(docsDespues.length).toBe(docsAntes.length)

    // La caja temporal debe estar cerrada
    const cajaOrigenActualizada = await sv.cajas.obtener(CAJA_TEMPORAL_ID)
    expect(cajaOrigenActualizada.estado).toBe('cerrada')
  })

  it('el historial registra eventos en la caja origen y destino', async () => {
    const sv = serviciosDePrueba(datos)

    const cajaDef = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: GERENCIA_PROD, ubicacion: 'Archivo', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )

    const docs = await listarTodo(sv.documentos, { filtros: { cajaId: CAJA_TEMPORAL_ID } })
    const movimientos = docs.map((d) => ({ documentoId: d.id, contenedor: 'Anillado 01' }))

    await sv.cajas.cerrar({ cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaDef.id, movimientos }, ACTOR_PRODUCCION)

    const historialOrigen = await listarTodo(sv.historial, { filtros: { entidadId: CAJA_TEMPORAL_ID } })
    const historialDestino = await listarTodo(sv.historial, { filtros: { entidadId: cajaDef.id } })

    expect(historialOrigen.some((e) => e.accion.includes('Cerró'))).toBe(true)
    expect(historialDestino.some((e) => e.accion.includes('Recibió'))).toBe(true)
  })

  it('valida que la caja destino sea de la misma gerencia', async () => {
    const sv = serviciosDePrueba(datos)

    // Crear caja definitiva de distinta gerencia
    const cajaOtraGerencia = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: 'g-sup', ubicacion: 'Archivo', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )

    const docs = await listarTodo(sv.documentos, { filtros: { cajaId: CAJA_TEMPORAL_ID } })
    const movimientos = docs.map((d) => ({ documentoId: d.id, contenedor: 'Contenedor' }))

    await expect(
      sv.cajas.cerrar({ cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaOtraGerencia.id, movimientos }, ACTOR_PRODUCCION),
    ).rejects.toThrow('misma gerencia')
  })

  it('rechaza cerrar si faltan documentos en el movimiento', async () => {
    const sv = serviciosDePrueba(datos)

    const cajaDef = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: GERENCIA_PROD, ubicacion: 'Archivo', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )

    // Solo un movimiento, cuando hay 10 documentos
    await expect(
      sv.cajas.cerrar(
        { cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaDef.id, movimientos: [{ documentoId: 'd-0010', contenedor: 'x' }] },
        ACTOR_PRODUCCION,
      ),
    ).rejects.toThrow('Faltan')
  })
})

describe('cajas: caja creada aparece en la lista', () => {
  it('la caja creada con crear() aparece al listar', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    const antes = await listarTodo(sv.cajas)
    const nueva = await sv.cajas.crear(
      { tipo: 'temporal', gerenciaId: GERENCIA_PROD, ubicacion: 'Sala de prueba', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_PRODUCCION,
    )
    const despues = await listarTodo(sv.cajas)
    expect(despues.length).toBe(antes.length + 1)
    expect(despues.some((c) => c.id === nueva.id)).toBe(true)
  })
})

describe('cajas: imprimirEtiqueta deja historial', () => {
  it('imprimirEtiqueta de caja deja evento en el historial', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    await sv.cajas.imprimirEtiqueta(CAJA_TEMPORAL_ID, ACTOR_PRODUCCION)
    const historial = await listarTodo(sv.historial, { filtros: { entidadId: CAJA_TEMPORAL_ID } })
    expect(historial.some((e) => e.accion.includes('etiqueta'))).toBe(true)
  })

  it('imprimirEtiqueta de documento deja evento en el historial', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    // d-0010 pertenece a cx-401 según los datos de ejemplo
    const DOC_ID = 'd-0010'
    await sv.documentos.imprimirEtiqueta(DOC_ID, ACTOR_PRODUCCION)
    const historial = await listarTodo(sv.historial, { filtros: { entidadId: DOC_ID } })
    expect(historial.some((e) => e.accion.includes('etiqueta'))).toBe(true)
  })
})

describe('cajas: normalización de contenedores', () => {
  it('cerrar normaliza dígitos finales del contenedor ("5" → "05")', async () => {
    const sv = serviciosDePrueba(cloneDatos())
    const cajaDef = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: GERENCIA_PROD, ubicacion: 'Archivo', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )
    const docs = await listarTodo(sv.documentos, { filtros: { cajaId: CAJA_TEMPORAL_ID } })
    // Proporcionar contenedores sin cero de relleno
    const movimientos = docs.map((d) => ({ documentoId: d.id, contenedor: 'CD 5' }))
    await sv.cajas.cerrar({ cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaDef.id, movimientos }, ACTOR_PRODUCCION)
    const docsDespues = await listarTodo(sv.documentos, { filtros: { cajaId: cajaDef.id } })
    expect(docsDespues.every((d) => d.contenedor === 'CD 05')).toBe(true)
  })
})

describe('cajas: historial por documento al cerrar', () => {
  it('cada documento movido recibe su propio evento de historial', async () => {
    const datos = cloneDatos()
    const sv = serviciosDePrueba(datos)
    const cajaDef = await sv.cajas.crear(
      { tipo: 'definitiva', gerenciaId: GERENCIA_PROD, ubicacion: 'Archivo', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: '2026-11-05' },
      ACTOR_ARCHIVO,
    )
    const docs = await listarTodo(sv.documentos, { filtros: { cajaId: CAJA_TEMPORAL_ID } })
    const movimientos = docs.map((d) => ({ documentoId: d.id, contenedor: d.contenedor ?? 'CD 01' }))
    await sv.cajas.cerrar({ cajaOrigenId: CAJA_TEMPORAL_ID, cajaDestinoId: cajaDef.id, movimientos }, ACTOR_PRODUCCION)

    // Cada documento debe tener un evento "Movido de caja" en su historial
    for (const doc of docs) {
      const historialDoc = await listarTodo(sv.historial, { filtros: { entidadId: doc.id } })
      expect(historialDoc.some((e) => e.accion === 'Movido de caja'), `doc ${doc.id}`).toBe(true)
    }
  })
})
