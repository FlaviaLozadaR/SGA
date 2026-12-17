import { describe, expect, it } from 'vitest'
import { sinRepetidos } from './historial'

const e = (id: string, accion: string, valorNuevo: string | null = null, detalle?: string) => ({ id, fecha: id, accion, entidad: 'documento', entidadId: 'd-1', valorNuevo, detalle })

describe('sinRepetidos', () => {
  it('deja solo el último responsable y lo nombra como asignación', () => {
    const vista = sinRepetidos([e('1', 'Asignó la solicitud', 'u-a'), e('2', 'Reasignó la solicitud', 'u-b'), e('3', 'Reasignó la solicitud', 'u-c')])
    expect(vista.map((x) => [x.accion, x.valorNuevo])).toEqual([['Asignó la solicitud', 'u-c']])
  })

  it('cada etiqueta sale una vez, con su código', () => {
    const vista = sinRepetidos([e('1', 'Imprimió etiqueta', '111'), e('2', 'Imprimió etiqueta', '222'), e('3', 'Imprimió etiqueta', '111')])
    expect(vista.map((x) => x.detalle)).toEqual(['Etiqueta 222', 'Etiqueta 111'])
  })

  it('la verificación queda como terminó', () => {
    const ver = 'Verificó la solicitud en Control de Calidad'
    const quitar = 'Quitó la verificación de Control de Calidad'
    expect(sinRepetidos([e('1', ver), e('2', quitar)])).toEqual([])
    expect(sinRepetidos([e('1', ver), e('2', quitar), e('3', ver)]).map((x) => x.id)).toEqual(['3'])
  })

  it('en el préstamo, al empezar a preparar queda un solo paso con quien atiende ahora', () => {
    const vista = sinRepetidos([e('1', 'Asignó el préstamo', 'PRE-1', 'A Ana.'), e('2', 'Empezó a preparar el préstamo', 'PRE-1', 'Atiende Ana.'), e('3', 'Asignó el préstamo', 'PRE-1', 'A Beto.')])
    expect(vista.map((x) => x.detalle)).toEqual(['Atiende Beto.'])
  })
})
