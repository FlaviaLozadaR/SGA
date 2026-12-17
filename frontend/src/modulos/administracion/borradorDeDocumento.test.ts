import { describe, expect, it } from 'vitest'
import { memoria } from '@/servicios/mock/pruebas'
import { descartarBorrador, guardarBorrador, leerBorrador, type BorradorDeDocumento } from './borradorDeDocumento'

const borrador: BorradorDeDocumento = { direccion: '?solicitud=s-1', solicitudId: 's-1', documentoId: '', tipoId: 't-1', tipoDeLaPersona: false, valores: { titulo: 'Llaves' }, cajas: {}, folio: '3', folioDigital: null }

describe('borrador de «Nuevo documento»', () => {
  it('se recupera solo para la misma persona y la misma dirección, hasta que se descarta', () => {
    const donde = { ...memoria(), removeItem: (clave: string) => datos.setItem(clave, 'null') }
    const datos = donde
    guardarBorrador('u-1', borrador, donde)
    expect(leerBorrador('u-1', '?solicitud=s-1', donde)).toEqual(borrador)
    expect(leerBorrador('u-2', '?solicitud=s-1', donde)).toBeNull()
    expect(leerBorrador('u-1', '?solicitud=s-2', donde)).toBeNull()
    descartarBorrador('u-1', donde)
    expect(leerBorrador('u-1', '?solicitud=s-1', donde)).toBeNull()
  })
})
