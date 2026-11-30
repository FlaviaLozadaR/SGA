import { describe, expect, it } from 'vitest'
import { puedeEnCajas } from '@/modelo/permisosCajas'
import { rutaDe } from '@/navegacion/destinos'
import { destinoEtiquetaDeCocido, destinoEtiquetaDeDocumento, destinoEtiquetasDeSolicitud } from './etiquetas'

describe('a dónde llevan los botones «Imprimir»', () => {
  it('preselecciona la solicitud o el documento en la pantalla Etiqueta', () => {
    expect(destinoEtiquetasDeSolicitud('2026-0141')).toEqual({
      pantallaId: 'etiqueta',
      filtros: { solicitud: '2026-0141' },
    })
    expect(destinoEtiquetaDeDocumento('014230209')).toEqual({
      pantallaId: 'etiqueta',
      filtros: { documento: '014230209' },
    })
  })

  it('un documento abre la pantalla Etiqueta con ese documento ya elegido', () => {
    expect(rutaDe(destinoEtiquetaDeDocumento('014230211'))).toBe('/etiquetas?documento=014230211')
  })

  it('una solicitud abre la pantalla Etiqueta con todas sus etiquetas listas para imprimir', () => {
    expect(rutaDe(destinoEtiquetasDeSolicitud('2026-0142'))).toBe('/etiquetas?solicitud=2026-0142')
  })

  it('un cosido abre la pantalla Etiqueta con su caja y su cosido ya elegidos', () => {
    expect(rutaDe(destinoEtiquetaDeCocido('013000642', 'Cosido 03'))).toBe('/etiquetas?enCaja=013000642&cosido=Cosido+03')
  })

  it('imprimen etiquetas el Supervisor, el Auxiliar y el administrador', () => {
    expect(puedeEnCajas('imprimir_etiqueta', 'colaborador')).toBe(true)
    expect(puedeEnCajas('imprimir_etiqueta', 'auxiliar')).toBe(true)
    expect(puedeEnCajas('imprimir_etiqueta', 'administrador')).toBe(true)
    for (const rol of ['gestor', 'usuario'] as const) {
      expect(puedeEnCajas('imprimir_etiqueta', rol)).toBe(false)
    }
  })
})
