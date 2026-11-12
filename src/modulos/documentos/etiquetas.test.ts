import { describe, expect, it } from 'vitest'
import { rutaDe } from '@/navegacion/destinos'
import { destinoEtiquetaDeCocido, destinoEtiquetaDeDocumento, destinoEtiquetasDeSolicitud } from './etiquetas'

describe('a dónde llevan los botones «Imprimir»', () => {
  it('un documento abre la pantalla Etiqueta con ese documento ya elegido', () => {
    expect(rutaDe(destinoEtiquetaDeDocumento('014230211'))).toBe('/etiquetas?documento=014230211')
  })

  it('una solicitud abre la pantalla Etiqueta con todas sus etiquetas listas para imprimir', () => {
    expect(rutaDe(destinoEtiquetasDeSolicitud('SOL-2026-0417'))).toBe('/etiquetas?solicitud=SOL-2026-0417')
  })

  it('un cocido abre la pantalla Etiqueta con su caja y su cocido ya elegidos', () => {
    expect(rutaDe(destinoEtiquetaDeCocido('013000642', 'Cocido 03'))).toBe('/etiquetas?enCaja=013000642&cocido=Cocido+03')
  })
})
