import { describe, expect, it } from 'vitest'
import { descriptoresDelTipo } from '@/modulos/documentos/campos'
import { datos } from '.'

/** Los datos del dibujo del cliente que faltaban en «PAGO A PROVEEDORES - CONTRATACION DIRECTA» ahora son campos normales. */

const TIPO = 'td-pago-a-proveedores-contratacion-directa'
const tipo = datos.tiposDocumentales.find((t) => t.id === TIPO)!
const campo = (nombre: string) => datos.campos.find((c) => c.nombre === nombre)

const NUEVOS: [string, 'T' | 'N' | 'L' | 'C', string][] = [
  ['Detalle de material y/o servicio', 'T', 'Contrataciones de Bienes y Servicios'],
  ['Monto', 'N', 'Contabilidad'],
  ['Firma de Fiscal de YPFB', 'C', 'Genérico'],
]

describe('campos del dibujo del cliente en «Pago a proveedores - contratación directa»', () => {
  it.each(NUEVOS)('«%s» es un campo del catálogo de tipo %s, en el catálogo «%s»', (nombre, tipoDato, catalogo) => {
    const c = campo(nombre)!
    expect(c).toBeDefined()
    expect(c.tipoDato).toBe(tipoDato)
    expect(datos.catalogos.find((x) => x.id === c.catalogoId)?.nombre).toBe(catalogo)
    expect(tipo.campos.some((x) => x.campoId === c.id)).toBe(true)
  })

  it('el formulario del tipo trae los datos del cliente, con los 4 de antes primero', () => {
    const etiquetas = descriptoresDelTipo(tipo, datos.campos).map((d) => d.etiqueta)
    expect(etiquetas.slice(0, 4)).toEqual(['Nivel PTD', 'Fecha de Inicio', 'Fecha Fin', 'RefGestión'])
    for (const esperado of [
      'Código de Proveedor',
      'Contrato Marco/Pedido',
      'Orden de Servicio',
      'HES',
      'Detalle de material y/o servicio',
      'Boletín de Medición',
      'Monto',
      'RefGestor',
      'Nro. Solicitud',
      'Clasificador de Documentos del Proveedor',
      'Firma de Fiscal de YPFB',
    ]) {
      expect(etiquetas, esperado).toContain(esperado)
    }
  })

  it('«Contrato marco o pedido» es el dato fijo del documento, que ya se puede mover como los demás', () => {
    expect(tipo.camposBase.map((b) => b.campo)).toContain('contratoMarco')
  })

  it('los campos que ya existían se reutilizan (no se duplican en el catálogo)', () => {
    for (const nombre of ['Código de Proveedor', 'HES', 'Orden de Servicio', 'Boletín de Medición', 'RefGestor', 'Nro. Solicitud', 'Clasificador de Documentos del Proveedor']) {
      expect(datos.campos.filter((c) => c.nombre === nombre), nombre).toHaveLength(1)
    }
  })

  it('los datos de ejemplo no trajeron un campo «Sub tipo documental»: eso queda para después', () => {
    expect(campo('Sub tipo documental')).toBeUndefined()
  })
})
