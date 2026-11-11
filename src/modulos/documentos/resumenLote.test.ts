import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { leerContenedor, type Documento } from '@/modelo'
import { contenedorDelLote, registradosDeLaSolicitud, textoEnLote, textoEnSolicitud } from './resumenLote'

const doc = (id: string, estado: Documento['estado'], extra: Partial<Documento> = {}): Documento => ({
  ...datos.documentos[0]!,
  id,
  solicitudId: 's-x',
  estado,
  documentoPadreId: null,
  ...extra,
})

describe('resumen del registro en lote', () => {
  it('«En este lote» cuenta lo del lote y «En la solicitud» el total real, con el esperado', () => {
    expect(textoEnLote(3)).toBe('En este lote: 3 registrados')
    expect(textoEnSolicitud(8, 12)).toBe('En la solicitud: 8 de 12 esperados')
  })

  it('en singular cuando es uno', () => {
    expect(textoEnLote(1)).toBe('En este lote: 1 registrado')
    expect(textoEnSolicitud(1, 1)).toBe('En la solicitud: 1 de 1 esperado')
  })

  it('el total de la solicitud incluye lo registrado antes y fuera del lote', () => {
    const documentos = [
      doc('d-1', 'por_digitalizar'),
      doc('d-2', 'en_calidad'),
      doc('d-3', 'publicado'),
      doc('d-4', 'observado_datos'),
      doc('d-5', 'por_digitalizar'),
    ]
    // Del lote fueron 2, pero en la solicitud hay 5 registrados.
    expect(registradosDeLaSolicitud(documentos)).toBe(5)
  })

  it('no cuenta los borradores, los anulados ni los adjuntos', () => {
    const documentos = [doc('d-1', 'por_digitalizar'), doc('d-2', 'borrador'), doc('d-3', 'anulado'), doc('d-4', 'por_digitalizar', { documentoPadreId: 'd-1' })]
    expect(registradosDeLaSolicitud(documentos)).toBe(1)
  })
})

describe('contenedor del lote', () => {
  it('queda como en Crear documento: el tipo y el número, por ejemplo «Carpeta 01»', () => {
    expect(contenedorDelLote('Carpeta', '01')).toBe('Carpeta 01')
    expect(contenedorDelLote(' Anillado ', ' 3 ')).toBe('Anillado 3')
  })

  it('al abrir el documento se separa bien en tipo y número (antes salía «01 01»)', () => {
    expect(leerContenedor(contenedorDelLote('Carpeta', '01'))).toEqual({ tipo: 'Carpeta', numero: '01' })
    expect(leerContenedor(contenedorDelLote('Caja grande', '2'))).toEqual({ tipo: 'Caja grande', numero: '2' })
  })

  it('un número solo, escrito sin tipo, ya no se toma por el tipo: el origen del «01 01»', () => {
    // El campo libre del lote guardaba «01»; al abrirlo, «01» pasaba a ser el tipo y el número quedaba vacío.
    expect(leerContenedor('01')).toEqual({ tipo: '01', numero: '' })
    expect(contenedorDelLote('Carpeta', '01')).not.toBe('01')
  })

  it('sin número no hay contenedor', () => {
    expect(contenedorDelLote('Carpeta', '')).toBeNull()
    expect(contenedorDelLote('Carpeta', '   ')).toBeNull()
  })
})
