import { describe, expect, it } from 'vitest'
import { carpetaAdmiteCambios, puedeGestionarCarpetas, siguienteCodigoDeCarpeta, type Carpeta, type Documento } from '@/modelo'
const tipos = [{ id: 'contratacion', nombre: 'Proceso de Contratación', prefijo: 'PC-', descripcion: '', tiposPermitidos: [] }]
import { candidatosParaCarpeta, documentosDeLaCarpeta, filtrarCarpetas } from './carpetas'

const carpeta = { id: 'cp-1', codigo: 'EXP-000001', tipo: 'contratacion', numeroProceso: 'PC-2026-035', nombre: 'Transporte Terrestre', descripcion: 'Servicio logístico', estado: 'activa', fechaCreacion: '2026-01-01', creadaPorId: 'u' } as Carpeta
const doc = (id: string, extra: Partial<Documento> = {}) => ({ id, codigoBarras: `0142${id}`, codigoDocumento: `DOC-${id}`, titulo: `Titulo ${id}`, numeroPedido: null, contratoMarco: null, estado: 'publicado', ...extra }) as unknown as Documento

describe('carpetas de proceso', () => {
  it('el código sigue al mayor ya usado', () => {
    expect(siguienteCodigoDeCarpeta([])).toBe('EXP-000001')
    expect(siguienteCodigoDeCarpeta(['EXP-000145', 'EXP-000147', 'EXP-000009'])).toBe('EXP-000148')
  })

  it('solo el equipo de archivo gestiona; cerrada no admite cambios', () => {
    expect(['colaborador', 'auxiliar', 'administrador'].every((r) => puedeGestionarCarpetas(r as never))).toBe(true)
    expect(puedeGestionarCarpetas('usuario')).toBe(false)
    expect(puedeGestionarCarpetas('gestor')).toBe(false)
    expect(carpetaAdmiteCambios({ estado: 'en_auditoria' })).toBe(true)
    expect(carpetaAdmiteCambios({ estado: 'cerrada' })).toBe(false)
  })

  it('filtra por texto, tipo y estado', () => {
    expect(filtrarCarpetas([carpeta], { texto: 'transporte 035', tipo: '', estado: '' }, tipos)).toHaveLength(1)
    expect(filtrarCarpetas([carpeta], { texto: '', tipo: 'auditoria', estado: '' }, tipos)).toHaveLength(0)
    expect(filtrarCarpetas([carpeta], { texto: '', tipo: '', estado: 'cerrada' }, tipos)).toHaveLength(0)
  })

  it('los documentos de la carpeta no cuentan los anulados', () => {
    const docs = [doc('1', { carpetaId: 'cp-1' }), doc('2', { carpetaId: 'cp-1', estado: 'anulado' }), doc('3')]
    expect(documentosDeLaCarpeta(docs, 'cp-1').map((d) => d.id)).toEqual(['1'])
  })

  it('los candidatos excluyen anulados y los que ya están; se encuentran por pedido o contrato', () => {
    const docs = [doc('1', { carpetaId: 'cp-1' }), doc('2', { estado: 'anulado' }), doc('3', { numeroPedido: '4500131022' }), doc('4', { carpetaId: 'cp-9', contratoMarco: 'CM-77' })]
    expect(candidatosParaCarpeta(docs, carpeta, '').map((d) => d.id)).toEqual(['3', '4'])
    expect(candidatosParaCarpeta(docs, carpeta, '4500131022').map((d) => d.id)).toEqual(['3'])
    expect(candidatosParaCarpeta(docs, carpeta, 'cm-77').map((d) => d.id)).toEqual(['4'])
    expect(candidatosParaCarpeta(docs, { ...carpeta, estado: 'cerrada' }, '')).toEqual([])
  })
})
