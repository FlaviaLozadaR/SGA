import { describe, expect, it } from 'vitest'
import { cajasDelDocumento, cajasParaGuardar, problemasDeLaCaja } from '@/modelo'
import { cajaCompleta, esFisica, etapaDeLaSolicitud, etapasDelPanel, exigeCajaDeTrabajo } from '@/modelo/reglas/etapasDelFlujo'

const solicitud = (estado: Parameters<typeof etapaDeLaSolicitud>[0]['estado'], formato: 'fisico' | 'digital' = 'fisico') => ({ id: 's-1', estado, formato })
const nadaEnCalidad = new Set<string>()

describe('la etapa que hereda un documento nuevo', () => {
  it('sale del estado de su solicitud', () => {
    expect(etapaDeLaSolicitud(solicitud('recibida'), nadaEnCalidad)).toBe('ingreso')
    expect(etapaDeLaSolicitud(solicitud('asignada'), nadaEnCalidad)).toBe('ingreso')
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

  it('la caja y el contenedor de trabajo se piden solo en lo físico, en Producción, Control de Calidad y Digitalización', () => {
    for (const etapa of ['produccion', 'calidad', 'digitalizacion'] as const) expect(exigeCajaDeTrabajo(true, etapa), etapa).toBe(true)
    for (const etapa of ['recoleccion', 'ingreso', 'archivo'] as const) expect(exigeCajaDeTrabajo(true, etapa), etapa).toBe(false)
    expect(exigeCajaDeTrabajo(false, 'produccion')).toBe(false)
    expect(exigeCajaDeTrabajo(true, null)).toBe(false)
  })

  it('«completa» es tener la caja y el contenedor', () => {
    expect(cajaCompleta({ caja: '3', contenedor: '12' })).toBe(true)
    expect(cajaCompleta({ caja: '3', contenedor: ' ' })).toBe(false)
    expect(cajaCompleta(undefined)).toBe(false)
  })
})

describe('lo que se guarda', () => {
  it('solo lo escrito, sin espacios sobrantes', () => {
    expect(cajasParaGuardar({ trabajo: { caja: ' 3 ', contenedor: ' 12 ' }, archivo_intermedio: { caja: '', contenedor: '' } })).toEqual({
      cajasPorEtapa: { trabajo: '3' },
      contenedoresPorEtapa: { trabajo: '12' },
    })
    expect(cajasParaGuardar({})).toEqual({ cajasPorEtapa: {}, contenedoresPorEtapa: {} })
  })

  it('los documentos anotados antes del contenedor toman su primera caja de etapa como la de trabajo', () => {
    expect(cajasDelDocumento({ cajasPorEtapa: { ingreso: '1', calidad: '5' } })).toEqual({ trabajo: { caja: '5', contenedor: '' } })
    expect(cajasDelDocumento({ cajasPorEtapa: { trabajo: '7', archivo_intermedio: '9' }, contenedoresPorEtapa: { trabajo: '2', archivo_intermedio: '4' } })).toEqual({
      trabajo: { caja: '7', contenedor: '2' },
      archivo_intermedio: { caja: '9', contenedor: '4' },
    })
  })

  it('dice qué falta: la caja, el contenedor o los dos', () => {
    expect(problemasDeLaCaja({ cajasPorEtapa: { trabajo: '3' } }, 'trabajo')).toEqual([expect.stringContaining('contenedor')])
    expect(problemasDeLaCaja({}, 'archivo_intermedio')).toHaveLength(2)
    expect(problemasDeLaCaja({ cajasPorEtapa: { trabajo: '3' }, contenedoresPorEtapa: { trabajo: '1' } }, 'trabajo')).toEqual([])
  })
})
