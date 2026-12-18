import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { Actor } from '@/modelo'
import { crearServiciosMock } from '.'
import { OcrSimulado } from '../ocr/ocr-simulado'

const supervisor: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const nuevo = () => crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), structuredClone(datos), { almacenamiento: null, ahora: () => '2026-11-05T10:30:00' })
const docs = structuredClone(datos).documentos.filter((d) => d.estado !== 'anulado')

describe('servicio de carpetas de proceso', () => {
  it('crea con código del sistema, rechaza repetidas y anota en el historial', async () => {
    const s = nuevo()
    const c = await s.carpetas.crear({ tipo: 'contratacion', numeroProceso: 'PC-2026-999', nombre: 'Prueba', descripcion: '' }, supervisor)
    expect(c.codigo).toBe('EXP-000148')
    expect(c.estado).toBe('activa')
    await expect(s.carpetas.crear({ tipo: 'contratacion', numeroProceso: 'pc-2026-999', nombre: 'Otra', descripcion: '' }, supervisor)).rejects.toThrow(/ya existe/i)
    const historial = (await s.historial.listar({ tamanoPagina: 5000 })).elementos
    expect(historial.some((e) => e.entidad === 'carpeta' && e.entidadId === c.id && e.accion === 'Creó la carpeta')).toBe(true)
  })

  it('Usuario y Gestor no pueden crear ni agregar', async () => {
    const s = nuevo()
    for (const rol of ['usuario', 'gestor'] as const) {
      await expect(s.carpetas.crear({ tipo: 'contratacion', numeroProceso: 'X-1', nombre: 'X', descripcion: '' }, { usuarioId: 'u-lucia', rol })).rejects.toThrow()
      await expect(s.carpetas.agregarDocumentos('cp-001', [docs[0]!.id], { usuarioId: 'u-lucia', rol })).rejects.toThrow()
    }
  })

  it('agrega, mueve solo con confirmación, quita y no deja cambiar una carpeta cerrada', async () => {
    const s = nuevo()
    const [a, b] = [docs[0]!.id, docs[1]!.id]
    expect(await s.carpetas.agregarDocumentos('cp-001', [a, b], supervisor)).toBe(2)
    expect((await s.documentos.obtener(a)).carpetaId).toBe('cp-001')
    // Ya están: no se cuentan de nuevo.
    expect(await s.carpetas.agregarDocumentos('cp-001', [a], supervisor)).toBe(0)
    await expect(s.carpetas.agregarDocumentos('cp-002', [a], supervisor)).rejects.toThrow(/otra carpeta/i)
    expect(await s.carpetas.agregarDocumentos('cp-002', [a], supervisor, { mover: true })).toBe(1)
    expect((await s.documentos.obtener(a)).carpetaId).toBe('cp-002')
    await s.carpetas.quitarDocumento('cp-001', b, supervisor)
    expect((await s.documentos.obtener(b)).carpetaId).toBeNull()
    await s.carpetas.cambiarEstado('cp-001', 'cerrada', supervisor)
    await expect(s.carpetas.agregarDocumentos('cp-001', [b], supervisor)).rejects.toThrow(/cerrada/i)
  })

  it('edita sin cambiar el código y no permite repetir el número de proceso de otra', async () => {
    const s = nuevo()
    const c = await s.carpetas.editar('cp-001', { tipo: 'contratacion', numeroProceso: 'PC-2026-035', nombre: 'Transporte (corregido)', descripcion: 'x' }, supervisor)
    expect(c.nombre).toBe('Transporte (corregido)')
    expect(c.codigo).toBe('EXP-000145')
    await expect(s.carpetas.editar('cp-001', { tipo: 'ingenieria', numeroProceso: 'PI-2026-012', nombre: 'a', descripcion: '' }, supervisor)).rejects.toThrow(/ya existe/i)
    await expect(s.carpetas.editar('cp-001', { tipo: 'contratacion', numeroProceso: 'PC-2026-035', nombre: 'a', descripcion: '' }, { usuarioId: 'u-lucia', rol: 'usuario' })).rejects.toThrow()
  })

  it('al eliminar, los documentos no se borran: quedan sin carpeta, y queda constancia', async () => {
    const s = nuevo()
    const a = docs[0]!.id
    await s.carpetas.agregarDocumentos('cp-001', [a], supervisor)
    await s.carpetas.eliminar('cp-001', supervisor)
    await expect(s.carpetas.obtener('cp-001')).rejects.toThrow()
    const documento = await s.documentos.obtener(a)
    expect(documento.carpetaId).toBeNull()
    const historial = (await s.historial.listar({ tamanoPagina: 5000 })).elementos
    expect(historial.some((e) => e.entidad === 'carpeta' && e.entidadId === 'cp-001' && e.accion === 'Eliminó la carpeta')).toBe(true)
    await expect(s.carpetas.eliminar('cp-002', { usuarioId: 'u-lucia', rol: 'gestor' })).rejects.toThrow()
  })
})

describe('servicio de tipos de carpeta', () => {
  const administrador: Actor = { usuarioId: 'u-lucia', rol: 'administrador' }

  it('solo el administrador crea, valida el prefijo y no repite nombre ni prefijo', async () => {
    const s = nuevo()
    const t = await s.tiposDeCarpeta.crear({ nombre: 'Licitación de Obras', prefijo: 'lo-', descripcion: '', tiposPermitidos: ['td-cartas'] }, administrador)
    expect(t).toMatchObject({ id: 'licitacion-de-obras', prefijo: 'LO-' })
    await expect(s.tiposDeCarpeta.crear({ nombre: 'Otro', prefijo: 'LO-', descripcion: '', tiposPermitidos: ['td-cartas'] }, administrador)).rejects.toThrow(/ya lo usa/i)
    await expect(s.tiposDeCarpeta.crear({ nombre: 'licitación de obras', prefijo: 'XX-', descripcion: '', tiposPermitidos: ['td-cartas'] }, administrador)).rejects.toThrow(/ya existe/i)
    await expect(s.tiposDeCarpeta.crear({ nombre: 'Sin guion', prefijo: 'ABC', descripcion: '', tiposPermitidos: ['td-cartas'] }, administrador)).rejects.toThrow(/prefijo/i)
    await expect(s.tiposDeCarpeta.crear({ nombre: 'Del Supervisor', prefijo: 'DS-', descripcion: '', tiposPermitidos: ['td-cartas'] }, supervisor)).rejects.toThrow(/administrador/i)
  })

  it('edita y no elimina un tipo que alguna carpeta usa; sí uno libre', async () => {
    const s = nuevo()
    await s.tiposDeCarpeta.editar('contratacion', { nombre: 'Proceso de Contratación', prefijo: 'PC-', descripcion: 'nueva', tiposPermitidos: ['td-cartas'] }, administrador)
    expect((await s.tiposDeCarpeta.obtener('contratacion')).descripcion).toBe('nueva')
    await expect(s.tiposDeCarpeta.eliminar('contratacion', administrador)).rejects.toThrow(/tiene 1 carpeta/i)
    const libre = await s.tiposDeCarpeta.crear({ nombre: 'Libre', prefijo: 'LI-', descripcion: '', tiposPermitidos: ['td-cartas'] }, administrador)
    await s.tiposDeCarpeta.eliminar(libre.id, administrador)
    await expect(s.tiposDeCarpeta.obtener(libre.id)).rejects.toThrow()
  })
})
