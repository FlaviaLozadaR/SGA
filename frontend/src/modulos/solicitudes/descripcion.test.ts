import { describe, expect, it } from 'vitest'
import { descripcionDeLaSolicitud } from './descripcion'

const tipos = [
  { id: 'a', nombre: 'Contrato SAP' },
  { id: 'b', nombre: 'Cartas' },
]

describe('descripción de la solicitud', () => {
  it('usa la descripción que escribió quien creó la entrega', () => {
    expect(descripcionDeLaSolicitud({ observaciones: '  Contrato de Mantenimiento Oleoducto ', tipoDocumentalIds: ['a'] }, tipos)).toBe('Contrato de Mantenimiento Oleoducto')
  })

  it('sin descripción, la nombra por su tipo documental', () => {
    expect(descripcionDeLaSolicitud({ observaciones: null, tipoDocumentalIds: ['a'] }, tipos)).toBe('Contrato SAP')
    expect(descripcionDeLaSolicitud({ observaciones: '', tipoDocumentalIds: ['a', 'b'] }, tipos)).toBe('Contrato SAP y 1 más')
  })

  it('sin nada que mostrar, dice «Sin descripción»', () => {
    expect(descripcionDeLaSolicitud({ observaciones: null, tipoDocumentalIds: [] }, tipos)).toBe('Sin descripción')
  })
})
