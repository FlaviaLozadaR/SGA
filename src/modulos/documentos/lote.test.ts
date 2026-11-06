import { describe, expect, it } from 'vitest'
import {
  ESTADOS_ITEM_LOTE,
  ETIQUETAS_ESTADO_ITEM,
  TONO_ESTADO_ITEM,
  esTerminal,
  esperaRevision,
  ordenRevision,
  type EstadoItemLote,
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

// ---------- Estados terminales ----------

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

// ---------- Estados que esperan revisión ----------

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

// ---------- Orden de revisión ----------

describe('ordenRevision', () => {
  it('coloca con_dudas antes que listo', () => {
    const a = item('a', 'listo')
    const b = item('b', 'con_dudas')
    const ordenados = [a, b].sort(ordenRevision)
    expect(ordenados[0]?.id).toBe('b')
    expect(ordenados[1]?.id).toBe('a')
  })

  it('mantiene el orden relativo cuando los estados son iguales', () => {
    const a = item('a', 'con_dudas')
    const b = item('b', 'con_dudas')
    const ordenados = [a, b].sort(ordenRevision)
    expect(ordenados[0]?.estado).toBe('con_dudas')
    expect(ordenados[1]?.estado).toBe('con_dudas')
  })
})

// ---------- Catálogo de estados ----------

describe('ESTADOS_ITEM_LOTE', () => {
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
      expect(ETIQUETAS_ESTADO_ITEM[estado]).toBeTruthy()
      expect(TONO_ESTADO_ITEM[estado]).toBeTruthy()
    }
  })
})

// ---------- Consistencia: terminales no esperan revisión ----------

describe('invariante terminal vs revisión', () => {
  it('ningún estado es terminal y espera revisión a la vez', () => {
    for (const estado of ESTADOS_ITEM_LOTE) {
      if (esTerminal(estado)) {
        expect(esperaRevision(estado)).toBe(false)
      }
    }
  })
})
