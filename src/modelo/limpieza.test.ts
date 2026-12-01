import { describe, expect, it } from 'vitest'
import type { Actor, Documento, Pagina } from '@/modelo'
import {
  compararConteo,
  estadoDeCola,
  estadoTrasLimpiar,
  estadoTrasTerminarLimpieza,
  moverPagina,
  motivoNoPuedeCancelarLimpieza,
  motivoNoPuedeCorregir,
  motivoNoPuedeReintentar,
  motivoNoPuedeSubirEscaneo,
  paginasActivas,
  puedeEnviarseACalidad,
  renumerar,
  resumirPaginas,
} from './limpieza'

const digitalizacion: Actor = { usuarioId: 'u-ruben', rol: 'auxiliar' }
const produccion: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const admin: Actor = { usuarioId: 'u-paola', rol: 'administrador' }
const solicitante: Actor = { usuarioId: 'u-oscar', rol: 'usuario' }

const doc = (estado: Documento['estado'], limpieza: Documento['limpieza'] = null) => ({ estado, limpieza })
const pagina = (numero: number, estadoLimpieza: Pagina['estadoLimpieza'] = 'limpia', extra: Partial<Pagina> = {}): Pagina => ({
  id: `d-1-p${numero}`,
  documentoId: 'd-1',
  numero,
  archivo: `x_${numero}.png`,
  estadoLimpieza,
  motivoDuda: estadoLimpieza === 'dudosa' ? 'Confianza baja.' : null,
  ...extra,
})

describe('estadoDeCola', () => {
  it('un documento por digitalizar o en digitalización sin escaneo espera su escaneo', () => {
    expect(estadoDeCola(doc('por_digitalizar'))).toBe('por_digitalizar')
    expect(estadoDeCola(doc('en_digitalizacion'))).toBe('por_digitalizar')
  })

  it('usa el estado de limpieza cuando ya hay escaneo', () => {
    for (const limpieza of ['limpiando', 'limpio', 'limpio_con_avisos', 'corregido_a_mano', 'con_error'] as const) {
      expect(estadoDeCola(doc('en_digitalizacion', limpieza))).toBe(limpieza)
    }
  })

  it('un documento que ya pasó a Calidad sigue a la vista solo si se limpió aquí', () => {
    expect(estadoDeCola(doc('en_calidad', 'limpio'))).toBe('limpio')
    expect(estadoDeCola(doc('en_calidad', 'limpio_con_avisos'))).toBe('limpio_con_avisos')
    expect(estadoDeCola(doc('en_calidad'))).toBeNull()
  })

  it('lo que Calidad devolvió por la imagen vuelve como «por digitalizar», aunque antes se hubiera limpiado', () => {
    expect(estadoDeCola(doc('observado_imagen', 'limpio'))).toBe('por_digitalizar')
  })

  it('los borradores, los publicados y los anulados no son de la cola', () => {
    for (const estado of ['borrador', 'publicado', 'anulado'] as const) expect(estadoDeCola(doc(estado, 'limpio'))).toBeNull()
  })
})

describe('permisos', () => {
  it('suben escaneos el Supervisor, el Auxiliar y el administrador; un Usuario no', () => {
    expect(motivoNoPuedeSubirEscaneo(doc('por_digitalizar'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeSubirEscaneo(doc('por_digitalizar'), produccion)).toBeNull()
    expect(motivoNoPuedeSubirEscaneo(doc('por_digitalizar'), admin)).toBeNull()
    for (const actor of [solicitante]) {
      expect(motivoNoPuedeSubirEscaneo(doc('por_digitalizar'), actor)).toMatch(/Solo un Supervisor/)
      expect(motivoNoPuedeCorregir(doc('en_calidad', 'limpio'), actor)).toMatch(/Solo un Supervisor/)
      expect(motivoNoPuedeCancelarLimpieza(doc('en_digitalizacion', 'limpiando'), actor)).toMatch(/Solo un Supervisor/)
      expect(motivoNoPuedeReintentar(doc('en_digitalizacion', 'con_error'), actor)).toMatch(/Solo un Supervisor/)
    }
  })

  it('no se sube un escaneo a un documento que ya se está limpiando o ya pasó a Calidad', () => {
    expect(motivoNoPuedeSubirEscaneo(doc('en_digitalizacion', 'limpiando'), digitalizacion)).toMatch(/ya se está limpiando/)
    expect(motivoNoPuedeSubirEscaneo(doc('en_calidad', 'limpio'), digitalizacion)).toMatch(/pasó a Calidad/)
    expect(motivoNoPuedeSubirEscaneo(doc('publicado'), digitalizacion)).toMatch(/pasó a Calidad/)
  })

  it('un documento ya limpio no recibe otro escaneo; se corrige a mano. Con error o devuelto por Calidad, sí', () => {
    expect(motivoNoPuedeSubirEscaneo(doc('en_digitalizacion', 'limpio'), digitalizacion)).toMatch(/corrígelo a mano/)
    expect(motivoNoPuedeSubirEscaneo(doc('en_digitalizacion', 'con_error'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeSubirEscaneo(doc('observado_imagen', 'limpio'), digitalizacion)).toBeNull()
  })

  it('se corrige un documento con escaneo, no uno que se está limpiando ni uno sin escaneo', () => {
    expect(motivoNoPuedeCorregir(doc('en_calidad', 'limpio'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeCorregir(doc('en_calidad', 'limpio_con_avisos'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeCorregir(doc('en_digitalizacion', 'limpiando'), digitalizacion)).toMatch(/Espera/)
    expect(motivoNoPuedeCorregir(doc('por_digitalizar'), digitalizacion)).toMatch(/todavía no tiene/)
    expect(motivoNoPuedeCorregir(doc('publicado', 'limpio'), digitalizacion)).toMatch(/ya no está/)
  })

  it('solo se cancela lo que está limpiando y solo se reintenta lo que terminó con error', () => {
    expect(motivoNoPuedeCancelarLimpieza(doc('en_digitalizacion', 'limpiando'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeCancelarLimpieza(doc('en_digitalizacion', 'limpio'), digitalizacion)).toMatch(/en marcha/)
    expect(motivoNoPuedeReintentar(doc('en_digitalizacion', 'con_error'), digitalizacion)).toBeNull()
    expect(motivoNoPuedeReintentar(doc('en_digitalizacion', 'limpio'), digitalizacion)).toMatch(/con error/)
  })
})

describe('estado al terminar la limpieza', () => {
  it('todas limpias: «limpio»', () => {
    expect(estadoTrasLimpiar([pagina(1), pagina(2)])).toBe('limpio')
  })

  it('alguna dudosa: «limpio con avisos», que igual sigue adelante', () => {
    expect(estadoTrasLimpiar([pagina(1), pagina(2, 'dudosa')])).toBe('limpio_con_avisos')
  })

  it('una corregida a mano cuenta como revisada, no como dudosa', () => {
    expect(estadoTrasLimpiar([pagina(1), pagina(2, 'corregida')])).toBe('limpio')
  })

  it('alguna con error, o sin limpiar: «con error»', () => {
    expect(estadoTrasLimpiar([pagina(1), pagina(2, 'error')])).toBe('con_error')
    expect(estadoTrasLimpiar([pagina(1), pagina(2, 'pendiente')])).toBe('con_error')
  })

  it('una página eliminada no cuenta', () => {
    expect(estadoTrasLimpiar([pagina(1), pagina(2, 'dudosa', { eliminada: true })])).toBe('limpio')
  })

  it('pasa solo a Calidad desde digitalización, según la máquina de estados', () => {
    expect(estadoTrasTerminarLimpieza('en_digitalizacion')).toBe('en_calidad')
    expect(estadoTrasTerminarLimpieza('por_digitalizar')).toBeNull()
    expect(estadoTrasTerminarLimpieza('publicado')).toBeNull()
  })

  it('un documento corregido a mano mientras Calidad lo había devuelto lo envía la persona', () => {
    expect(puedeEnviarseACalidad(doc('en_digitalizacion', 'corregido_a_mano'))).toBe(true)
    expect(puedeEnviarseACalidad(doc('en_calidad', 'corregido_a_mano'))).toBe(false)
    expect(puedeEnviarseACalidad(doc('en_digitalizacion', 'limpio'))).toBe(false)
  })
})

describe('resumen de páginas', () => {
  it('cuenta cada estado sin contar las eliminadas', () => {
    const resumen = resumirPaginas([
      pagina(1),
      pagina(2, 'dudosa'),
      pagina(3, 'error'),
      pagina(4, 'pendiente'),
      pagina(5, 'corregida'),
      pagina(6, 'dudosa', { eliminada: true }),
    ])
    expect(resumen.total).toBe(5)
    expect(resumen.limpias).toBe(1)
    expect(resumen.dudosas.map((p) => p.numero)).toEqual([2])
    expect(resumen.conError).toHaveLength(1)
    expect(resumen.pendientes).toBe(1)
    expect(resumen.corregidas).toBe(1)
  })
})

describe('conteo de páginas', () => {
  it('coincide: sin aviso', () => {
    expect(compararConteo(12, 12)).toEqual({ registradas: 12, escaneadas: 12, coincide: true, aviso: null })
  })

  it('faltan páginas: lo dice con los números', () => {
    const conteo = compararConteo(58, 55)
    expect(conteo.coincide).toBe(false)
    expect(conteo.aviso).toContain('58 páginas')
    expect(conteo.aviso).toContain('el escaneo tiene 55')
    expect(conteo.aviso).toContain('Faltan 3')
  })

  it('sobran páginas, y singular', () => {
    expect(compararConteo(1, 3).aviso).toContain('El registro dice 1 página y el escaneo tiene 3. Sobran 2')
  })
})

describe('orden de las páginas', () => {
  const tres = [pagina(1), pagina(2), pagina(3)]

  it('renumerar deja 1, 2, 3 sin huecos y las eliminadas al final', () => {
    const resultado = renumerar([pagina(1), pagina(2, 'limpia', { eliminada: true }), pagina(3), pagina(7)])
    expect(resultado.map((p) => [p.id, p.numero, Boolean(p.eliminada)])).toEqual([
      ['d-1-p1', 1, false],
      ['d-1-p3', 2, false],
      ['d-1-p7', 3, false],
      ['d-1-p2', 4, true],
    ])
  })

  it('mover una página hacia adelante y hacia atrás', () => {
    expect(moverPagina(tres, 'd-1-p3', 1).map((p) => p.id)).toEqual(['d-1-p3', 'd-1-p1', 'd-1-p2'])
    expect(moverPagina(tres, 'd-1-p1', 3).map((p) => p.id)).toEqual(['d-1-p2', 'd-1-p3', 'd-1-p1'])
  })

  it('mover siempre deja los números seguidos y no pierde páginas', () => {
    const resultado = moverPagina(tres, 'd-1-p2', 3)
    expect(resultado.map((p) => p.numero)).toEqual([1, 2, 3])
    expect(resultado).toHaveLength(3)
  })

  it('una posición fuera de rango se ajusta a los extremos', () => {
    expect(moverPagina(tres, 'd-1-p1', 99).at(-1)?.id).toBe('d-1-p1')
    expect(moverPagina(tres, 'd-1-p3', -5)[0]?.id).toBe('d-1-p3')
  })

  it('mover no cambia el índice de la página en el escaneo, solo su posición', () => {
    const conIndice = tres.map((p) => ({ ...p, indice: p.numero }))
    const resultado = moverPagina(conIndice, 'd-1-p3', 1)
    expect(resultado.map((p) => p.indice)).toEqual([3, 1, 2])
  })

  it('paginasActivas ordena por número y descarta las eliminadas', () => {
    expect(paginasActivas([pagina(3), pagina(1, 'limpia', { eliminada: true }), pagina(2)]).map((p) => p.numero)).toEqual([2, 3])
  })
})
