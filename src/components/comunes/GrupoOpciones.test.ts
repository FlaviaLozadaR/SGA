import { describe, expect, it } from 'vitest'
import { siguienteValor, type Opcion } from './GrupoOpciones'

const opciones: Opcion[] = [
  { valor: 'fisico', etiqueta: 'Físico' },
  { valor: 'digital', etiqueta: 'Digital' },
  { valor: 'otro', etiqueta: 'Otro' },
]

describe('GrupoOpciones — navegación por teclado', () => {
  it('ArrowRight avanza a la siguiente opción', () => {
    expect(siguienteValor(opciones, 'fisico', 'ArrowRight')).toBe('digital')
    expect(siguienteValor(opciones, 'digital', 'ArrowRight')).toBe('otro')
  })

  it('ArrowDown hace lo mismo que ArrowRight', () => {
    expect(siguienteValor(opciones, 'fisico', 'ArrowDown')).toBe('digital')
  })

  it('ArrowLeft retrocede a la opción anterior', () => {
    expect(siguienteValor(opciones, 'otro', 'ArrowLeft')).toBe('digital')
    expect(siguienteValor(opciones, 'digital', 'ArrowLeft')).toBe('fisico')
  })

  it('ArrowUp hace lo mismo que ArrowLeft', () => {
    expect(siguienteValor(opciones, 'digital', 'ArrowUp')).toBe('fisico')
  })

  it('la navegación es circular: ArrowRight en el último va al primero', () => {
    expect(siguienteValor(opciones, 'otro', 'ArrowRight')).toBe('fisico')
  })

  it('la navegación es circular: ArrowLeft en el primero va al último', () => {
    expect(siguienteValor(opciones, 'fisico', 'ArrowLeft')).toBe('otro')
  })

  it('Space y Enter no cambian la selección (eso lo maneja el onClick del botón)', () => {
    expect(siguienteValor(opciones, 'digital', ' ')).toBe('digital')
    expect(siguienteValor(opciones, 'digital', 'Enter')).toBe('digital')
  })

  it('una tecla desconocida devuelve el valor sin cambios', () => {
    expect(siguienteValor(opciones, 'fisico', 'Tab')).toBe('fisico')
    expect(siguienteValor(opciones, 'fisico', 'Escape')).toBe('fisico')
  })

  it('si el valor actual no está en las opciones, devuelve el valor sin cambios', () => {
    expect(siguienteValor(opciones, 'desconocido', 'ArrowRight')).toBe('desconocido')
  })

  it('funciona con dos opciones (Sí / No)', () => {
    const siNo: Opcion[] = [{ valor: 'si', etiqueta: 'Sí' }, { valor: 'no', etiqueta: 'No' }]
    expect(siguienteValor(siNo, 'si', 'ArrowRight')).toBe('no')
    expect(siguienteValor(siNo, 'no', 'ArrowRight')).toBe('si')
    expect(siguienteValor(siNo, 'si', 'ArrowLeft')).toBe('no')
  })
})
