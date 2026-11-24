import { describe, expect, it } from 'vitest'
import { cajaEsObligatoria, cajasParaGuardar, esFisica, etapaDeLaSolicitud, etapasDelPanel, pideCaja } from './etapasDelFlujo'

const solicitud = (estado: Parameters<typeof etapaDeLaSolicitud>[0]['estado'], formato: 'fisico' | 'digital' = 'fisico') => ({ id: 's-1', estado, formato })
const nadaEnCalidad = new Set<string>()

describe('la etapa que hereda un documento nuevo', () => {
  it('sale del estado de su solicitud', () => {
    expect(etapaDeLaSolicitud(solicitud('recibida'), nadaEnCalidad)).toBe('ingreso')
    expect(etapaDeLaSolicitud(solicitud('asignada'), nadaEnCalidad)).toBe('produccion')
    expect(etapaDeLaSolicitud(solicitud('en_proceso'), nadaEnCalidad)).toBe('produccion')
    expect(etapaDeLaSolicitud(solicitud('en_digitalizacion'), nadaEnCalidad)).toBe('digitalizacion')
    expect(etapaDeLaSolicitud(solicitud('completada'), nadaEnCalidad)).toBe('archivo')
    expect(etapaDeLaSolicitud(solicitud('cancelada'), nadaEnCalidad)).toBeNull()
  })

  it('Calidad sale de los documentos: una solicitud en digitalización con documentos en calidad está en Control de Calidad', () => {
    expect(etapaDeLaSolicitud(solicitud('en_digitalizacion'), new Set(['s-1']))).toBe('calidad')
  })

  it('una solicitud física sin recibir sigue en Recolección; una digital ya está en Ingreso', () => {
    expect(etapaDeLaSolicitud(solicitud('enviada', 'fisico'), nadaEnCalidad)).toBe('recoleccion')
    expect(etapaDeLaSolicitud(solicitud('enviada', 'digital'), nadaEnCalidad)).toBe('ingreso')
  })
})

describe('lo físico y lo digital', () => {
  it('Recolección solo existe para lo físico', () => {
    expect(etapasDelPanel(true)).toEqual(['recoleccion', 'ingreso', 'produccion', 'calidad', 'digitalizacion', 'archivo'])
    expect(etapasDelPanel(false)).toEqual(['ingreso', 'produccion', 'calidad', 'digitalizacion', 'archivo'])
    expect(esFisica({ formato: 'fisico' })).toBe(true)
    expect(esFisica({ formato: 'digital' })).toBe(false)
  })

  it('solo lo físico pide caja, y no en Recolección', () => {
    expect(pideCaja(true, 'produccion')).toBe(true)
    expect(pideCaja(true, 'recoleccion')).toBe(false)
    expect(pideCaja(false, 'produccion')).toBe(false)
  })

  it('la caja de la etapa actual es obligatoria; las demás son opcionales', () => {
    expect(cajaEsObligatoria(true, 'digitalizacion', 'digitalizacion')).toBe(true)
    expect(cajaEsObligatoria(true, 'digitalizacion', 'ingreso')).toBe(false)
    expect(cajaEsObligatoria(true, 'recoleccion', 'recoleccion')).toBe(false)
    expect(cajaEsObligatoria(false, 'produccion', 'produccion')).toBe(false)
  })
})

describe('lo que se guarda', () => {
  it('solo las etapas con una caja escrita, sin espacios sobrantes', () => {
    expect(cajasParaGuardar({ ingreso: '  ', produccion: ' 01 ', archivo: '' })).toEqual({ produccion: '01' })
    expect(cajasParaGuardar({})).toEqual({})
  })
})
