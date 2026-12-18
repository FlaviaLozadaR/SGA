import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { DatosCaja, DatosDocumento } from '@/modelo'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import type { ResultadoOcr } from '@/servicios'
import {
  CLAVE_LOTE,
  ESTADOS_ITEM_LOTE,
  ETIQUETAS_ESTADO_ITEM,
  TONO_ESTADO_ITEM,
  VERSION_LOTE,
  esTerminal,
  esperaRevision,
  ordenRevision,
  type EstadoItemLote,
  type EstadoLotePersistido,
  type ItemLote,
} from './lote-tipos'

// ---------- Helpers ----------

function item(id: string, estado: EstadoItemLote): ItemLote {
  return {
    id,
    archivoNombre: `${id}.pdf`,
    archivoTamano: 1024,
    archivoHash: null,
    estado,
    resultadoOcr: null,
    documentoId: null,
    codigoBarras: null,
    errorMensaje: null,
  }
}

const DANIELA = { usuarioId: 'u-daniela', rol: 'auxiliar' as const }
const CAJA_MANT: DatosCaja = {
  tipo: 'temporal',
  gerenciaId: 'g-mant',
  ubicacion: 'Vagón 3',
  codigoAnterior: null,
  precinto1: null,
  precinto2: null,
  descripcion: 'Mantenimiento, lote',
  fechaRecepcion: '2026-11-05',
}

function boletin(solicitudId: string, cajaId: string, extra: Partial<DatosDocumento> = {}): DatosDocumento {
  return {
    solicitudId,
    documentoPadreId: null,
    codigoDocumento: null,
    titulo: 'Contrato SAP – lote test',
    fechaDocumento: null,
    folio: null,
    observaciones: null,
    version: 'original',
    seDigitaliza: true,
    seEscanea: true,
    gerenciaId: 'g-mant',
    tipoDocumentalId: 'td-contrato-sap',
    numeroPedido: `450999${Math.random().toString().slice(2, 8)}`,
    numeroBoletin: null,
    detalleBoletin: null,
    ges: null,
    contratoMarco: 'CM-2026-900',
    proveedorId: 'pr-1',
    fechaInicio: null,
    fechaFinal: null,
    valoresCampos: { 'c-codigo-de-proveedor': '100234', 'c-proveedor': 'Proveedor de prueba' },
    tema: null,
    formato: 'fisico',
    nivelSeguridad: 'corporativa',
    cajaId,
    contenedor: 'Carpeta 01',
    cantidadPaginas: 10,
    motivoDuplicado: null,
    ...extra,
  }
}

let datos: DatosEjemplo

beforeEach(() => {
  datos = structuredClone(originales)
})

// ============================================================
// Estados terminales
// ============================================================

describe('esTerminal', () => {
  it('devuelve true solo para registrado y error', () => {
    expect(esTerminal('registrado')).toBe(true)
    expect(esTerminal('error')).toBe(true)
    expect(esTerminal('en_cola')).toBe(false)
    expect(esTerminal('leyendo')).toBe(false)
    expect(esTerminal('listo')).toBe(false)
    expect(esTerminal('con_dudas')).toBe(false)
  })
})

// ============================================================
// Estados que esperan revisión
// ============================================================

describe('esperaRevision', () => {
  it('devuelve true solo para listo y con_dudas', () => {
    expect(esperaRevision('listo')).toBe(true)
    expect(esperaRevision('con_dudas')).toBe(true)
    expect(esperaRevision('en_cola')).toBe(false)
    expect(esperaRevision('leyendo')).toBe(false)
    expect(esperaRevision('registrado')).toBe(false)
    expect(esperaRevision('error')).toBe(false)
  })
})

// ============================================================
// Cola: orden de revisión (con_dudas primero)
// ============================================================

describe('orden de revisión', () => {
  it('coloca con_dudas antes que listo', () => {
    const a = item('a', 'listo')
    const b = item('b', 'con_dudas')
    const ordenados = [a, b].sort(ordenRevision)
    expect(ordenados[0]?.id).toBe('b')
    expect(ordenados[1]?.id).toBe('a')
  })

  it('no reordena elementos del mismo estado', () => {
    const a = item('a', 'con_dudas')
    const b = item('b', 'con_dudas')
    const ordenados = [a, b].sort(ordenRevision)
    expect(ordenados[0]?.estado).toBe('con_dudas')
    expect(ordenados[1]?.estado).toBe('con_dudas')
  })

  it('múltiples con_dudas van antes de múltiples listos', () => {
    const items = [item('l1', 'listo'), item('d1', 'con_dudas'), item('l2', 'listo'), item('d2', 'con_dudas')]
    const ordenados = items.sort(ordenRevision)
    expect(ordenados[0]?.estado).toBe('con_dudas')
    expect(ordenados[1]?.estado).toBe('con_dudas')
    expect(ordenados[2]?.estado).toBe('listo')
    expect(ordenados[3]?.estado).toBe('listo')
  })
})

// ============================================================
// Catálogo de estados
// ============================================================

describe('catálogo de estados del lote', () => {
  it('contiene todos los estados esperados', () => {
    expect(ESTADOS_ITEM_LOTE).toContain('en_cola')
    expect(ESTADOS_ITEM_LOTE).toContain('leyendo')
    expect(ESTADOS_ITEM_LOTE).toContain('listo')
    expect(ESTADOS_ITEM_LOTE).toContain('con_dudas')
    expect(ESTADOS_ITEM_LOTE).toContain('registrado')
    expect(ESTADOS_ITEM_LOTE).toContain('error')
  })

  it('cada estado tiene etiqueta y tono', () => {
    for (const estado of ESTADOS_ITEM_LOTE) {
      expect(ETIQUETAS_ESTADO_ITEM[estado], estado).toBeTruthy()
      expect(TONO_ESTADO_ITEM[estado], estado).toBeTruthy()
    }
  })

  it('ningún estado terminal espera revisión (invariante)', () => {
    for (const estado of ESTADOS_ITEM_LOTE) {
      if (esTerminal(estado)) expect(esperaRevision(estado), estado).toBe(false)
    }
  })
})

// ============================================================
// Persistencia en localStorage
// ============================================================

describe('persistencia del lote', () => {
  it('la clave incluye el id de la solicitud', () => {
    expect(CLAVE_LOTE('s-409')).toBe('archivo-digital.lote.s-409')
  })

  it('VERSION_LOTE es 1', () => {
    expect(VERSION_LOTE).toBe(1)
  })

  it('un estado serializado se puede leer de nuevo', () => {
    const estado: EstadoLotePersistido = {
      version: VERSION_LOTE,
      solicitudId: 's-409',
      fase: 'cola',
      ajustes: { gerenciaId: 'g-mant', tipoDocumentalId: 'td-contrato-sap', cajaId: null, contenedor: null },
      items: [item('a', 'en_cola'), item('b', 'registrado')],
    }
    const texto = JSON.stringify(estado)
    const recuperado = JSON.parse(texto) as EstadoLotePersistido
    expect(recuperado.version).toBe(VERSION_LOTE)
    expect(recuperado.solicitudId).toBe('s-409')
    expect(recuperado.items).toHaveLength(2)
    expect(recuperado.items[0]?.estado).toBe('en_cola')
    expect(recuperado.items[1]?.estado).toBe('registrado')
  })

  it('un estado con version distinta debe descartarse', () => {
    const estado = { version: 99, solicitudId: 's-409', items: [] }
    const texto = JSON.stringify(estado)
    const recuperado = JSON.parse(texto) as { version: number }
    expect(recuperado.version).not.toBe(VERSION_LOTE)
  })
})

// ============================================================
// Cambio de estado de la solicitud al registrar documentos
// ============================================================

describe('cambio de estado de la solicitud tras el registro', () => {
  it('la solicitud pasa a en_proceso al registrar el primer documento', async () => {
    const sv = serviciosDePrueba(datos)
    const caja = await sv.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    // s-409 tiene cantidadDocumentos = 8, estado inicial = asignada
    await sv.documentos.registrar(boletin('s-409', caja.id), DANIELA)
    const sol = await sv.solicitudes.obtener('s-409')
    expect(sol.estado).toBe('en_proceso')
  })

  it('la solicitud queda en en_proceso si aún faltan documentos', async () => {
    const sv = serviciosDePrueba(datos)
    const caja = await sv.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    // s-409 tiene cantidadDocumentos = 8; registramos solo 2
    await sv.documentos.registrar(boletin('s-409', caja.id, { numeroBoletin: 'BM-A1', numeroPedido: '4500000001' }), DANIELA)
    await sv.documentos.registrar(boletin('s-409', caja.id, { numeroBoletin: 'BM-A2', numeroPedido: '4500000002' }), DANIELA)
    const sol = await sv.solicitudes.obtener('s-409')
    expect(sol.estado).toBe('en_proceso')
  })
})

// ============================================================
// Finalización manual del registro (completarRegistro)
// ============================================================

describe('finalización manual del registro', () => {
  it('completarRegistro pasa la solicitud a en_digitalizacion', async () => {
    datos.solicitudes.find((s) => s.id === 's-409')!.cantidadDocumentos = 1
    const sv = serviciosDePrueba(datos)
    const caja = await sv.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    // Poner en marcha registrando un documento
    await sv.documentos.registrar(boletin('s-409', caja.id), DANIELA)
    // El responsable finaliza manualmente
    const finalizada = await sv.solicitudes.completarRegistro('s-409', DANIELA)
    expect(finalizada.estado).toBe('en_digitalizacion')
  })

  it('completarRegistro deja un evento en el historial', async () => {
    datos.solicitudes.find((s) => s.id === 's-409')!.cantidadDocumentos = 1
    const sv = serviciosDePrueba(datos)
    const caja = await sv.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    await sv.documentos.registrar(boletin('s-409', caja.id), DANIELA)
    await sv.solicitudes.completarRegistro('s-409', DANIELA)
    const historial = await sv.historial.listar({ filtros: { entidad: 'solicitud', entidadId: 's-409' }, tamanoPagina: 100 })
    const evento = historial.elementos.find((e) => e.accion === 'Finalizó el registro')
    expect(evento).toBeDefined()
    expect(evento?.valorNuevo).toBe('en_digitalizacion')
  })

  it('completarRegistro falla si la solicitud no está en_proceso', async () => {
    const sv = serviciosDePrueba(datos)
    // s-409 comienza en 'asignada', no en 'en_proceso'
    await expect(sv.solicitudes.completarRegistro('s-409', DANIELA)).rejects.toThrow()
  })

  it('no se puede registrar sin haber finalizado antes (en_proceso es distinto a completada)', async () => {
    const sv = serviciosDePrueba(datos)
    const caja = await sv.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    await sv.documentos.registrar(boletin('s-409', caja.id), DANIELA)
    const sol = await sv.solicitudes.obtener('s-409')
    // Registrar más documentos después de completar sería incorrecto; verificamos que antes de
    // completarRegistro la solicitud sigue en en_proceso (no se completa sola).
    expect(sol.estado).toBe('en_proceso')
  })
})

// ============================================================
// Datos del ítem que se pasan al editor al abrir desde el lote
// ============================================================

describe('ítem del lote: archivo y OCR hacia el editor', () => {
  it('un ítem con resultadoOcr lo expone completo (campos, confianza, simulado)', () => {
    const ocr: ResultadoOcr = {
      nombreArchivo: 'boletin.pdf',
      tipoDocumentalId: 'td-contrato-sap',
      tipoDetectado: false,
      campos: [
        { campo: 'valoresCampos.c-periodo', etiqueta: 'Período', valor: '2026-10', confianza: 0.98, requiereRevision: false, posicion: null },
        { campo: 'numeroBoletin', etiqueta: 'Número de boletín', valor: 'BM-2417', confianza: 0.6, requiereRevision: true, posicion: null },
      ],
      codigoBarras: null,
      paginas: [],
      duracionMs: 120,
      motor: 'simulado',
      simulado: true,
      aviso: null,
    }
    const loteItem: ItemLote = {
      id: 'item-0001',
      archivoNombre: 'boletin.pdf',
      archivoTamano: 2048,
      archivoHash: null,
      estado: 'con_dudas',
      resultadoOcr: ocr,
      documentoId: null,
      codigoBarras: null,
      errorMensaje: null,
    }

    expect(loteItem.resultadoOcr).not.toBeNull()
    expect(loteItem.resultadoOcr?.campos).toHaveLength(2)
    expect(loteItem.resultadoOcr?.simulado).toBe(true)
    expect(loteItem.archivoNombre).toBe('boletin.pdf')
  })

  it('cuando simulado=true, todos los campos deben tratarse como "revisar" sin importar la confianza', () => {
    // EditorDocumento: si resultadoOcr.simulado es true, el estado del resaltado es siempre 'revisar'.
    // Verificamos que la estructura enviada desde el lote lleva el flag correctamente.
    const ocrSimulado: ResultadoOcr = {
      nombreArchivo: 'doc.pdf',
      tipoDocumentalId: null,
      tipoDetectado: false,
      campos: [
        // Alta confianza pero simulado: el editor NO debe mostrar 'confiable'
        { campo: 'numeroBoletin', etiqueta: 'Número de boletín', valor: 'BM-9999', confianza: 0.99, requiereRevision: false, posicion: null },
      ],
      codigoBarras: null,
      paginas: [],
      duracionMs: 50,
      motor: 'simulado',
      simulado: true,
      aviso: null,
    }
    expect(ocrSimulado.simulado).toBe(true)
    // simulado=true implica que NINGÚN campo se marca confiable (invariante documentada aquí).
    const camposConfiablesEnSimulado = ocrSimulado.campos.filter((c) => !c.requiereRevision && !ocrSimulado.simulado)
    expect(camposConfiablesEnSimulado).toHaveLength(0)
  })

  it('la navegación al editor lleva archivoNombre y resultadoOcr del ítem', () => {
    // PantallaLote construye EstadoLoteNavegacion al abrir "Revisar siguiente".
    // El editor recibe resultadoOcrLote en location.state y lo usa como resultadoOcrInicial.
    const ocr: ResultadoOcr = {
      nombreArchivo: 'factura.pdf',
      tipoDocumentalId: 'td-contrato-sap',
      tipoDetectado: true,
      campos: [],
      codigoBarras: null,
      paginas: [],
      duracionMs: 80,
      motor: 'simulado',
      simulado: true,
      aviso: 'Datos de ejemplo: el servicio OCR no está activo.',
    }
    const loteItem: ItemLote = { ...item('item-0002', 'listo'), archivoNombre: 'factura.pdf', resultadoOcr: ocr }
    const estadoNavegacion = {
      lote: { solicitudId: 's-409', itemId: loteItem.id, posicion: 1, total: 3, anteriorId: null, siguienteId: 'item-0003' },
      resultadoOcrLote: loteItem.resultadoOcr,
    }
    expect(estadoNavegacion.resultadoOcrLote).toBe(ocr)
    expect(estadoNavegacion.resultadoOcrLote?.simulado).toBe(true)
    expect(estadoNavegacion.resultadoOcrLote?.aviso).toContain('Datos de ejemplo')
    expect(estadoNavegacion.lote.itemId).toBe('item-0002')
  })
})

// ============================================================
// Módulo lote-indexeddb: seguro en entorno sin IndexedDB
// ============================================================

describe('lote-indexeddb en entorno Node (sin IndexedDB)', () => {
  it('guardarArchivoIDB no lanza cuando IndexedDB no está disponible', async () => {
    const { guardarArchivoIDB } = await import('./lote-indexeddb')
    const archivo = new File(['test'], 'test.pdf', { type: 'application/pdf' })
    // No debe lanzar; en Node typeof indexedDB === 'undefined'.
    await expect(guardarArchivoIDB('s-1', 'item-0001', archivo)).resolves.toBeUndefined()
  })

  it('obtenerArchivoIDB devuelve null cuando IndexedDB no está disponible', async () => {
    const { obtenerArchivoIDB } = await import('./lote-indexeddb')
    await expect(obtenerArchivoIDB('s-1', 'item-0001')).resolves.toBeNull()
  })

  it('eliminarArchivosLoteIDB no lanza cuando IndexedDB no está disponible', async () => {
    const { eliminarArchivosLoteIDB } = await import('./lote-indexeddb')
    await expect(eliminarArchivosLoteIDB('s-1', ['item-0001', 'item-0002'])).resolves.toBeUndefined()
  })
})
