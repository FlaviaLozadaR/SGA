import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Documento } from '@/modelo'
import { recibioPdfHacePoco } from './operaciones'

const con = (fecha: string): Documento => ({ ...datos.documentos[0]!, pdf: { nombre: 'a.pdf', tamano: 1, paginas: 1, subidoPorId: 'u', fecha } })
const AHORA = new Date('2026-12-10T12:00:00')

describe('el punto amarillo de Digitalización', () => {
  it('sale durante la media hora siguiente a la carga', () => {
    expect(recibioPdfHacePoco([con('2026-12-10T11:59:00')], AHORA)).toBe(true)
    expect(recibioPdfHacePoco([con('2026-12-10T11:30:01')], AHORA)).toBe(true)
  })

  it('después se quita, y sin PDF no sale', () => {
    expect(recibioPdfHacePoco([con('2026-12-10T11:30:00')], AHORA)).toBe(false)
    expect(recibioPdfHacePoco([con('2026-12-07T10:39:00')], AHORA)).toBe(false)
    expect(recibioPdfHacePoco([{ ...datos.documentos[0]!, pdf: undefined }, null], AHORA)).toBe(false)
  })

  it('basta con que uno de los documentos sea reciente', () => {
    expect(recibioPdfHacePoco([con('2026-12-01T08:00:00'), con('2026-12-10T11:45:00')], AHORA)).toBe(true)
  })
})
