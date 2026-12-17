import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { esArchivoIntermedio, type Actor } from '@/modelo'
import { crearServiciosMock } from '.'
import { OcrSimulado } from '../ocr/ocr-simulado'

const supervisor: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const usuario: Actor = { usuarioId: 'u-daniela', rol: 'usuario' }
const nuevo = () => crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), structuredClone(datos), { almacenamiento: null, ahora: () => '2026-11-05T10:30:00' })
const enArchivo = structuredClone(datos).documentos.filter((d) => d.formato === 'fisico' && esArchivoIntermedio(d))

describe('servicio de préstamos', () => {
  it('hay documentos físicos en Archivo Intermedio para probar', () => {
    expect(enArchivo.length).toBeGreaterThan(2)
  })

  it('cualquiera pide: queda por atender, con código del sistema y en el historial', async () => {
    const s = nuevo()
    const p = await s.prestamos.solicitar({ documentoIds: [enArchivo[0]!.id], motivo: ' para una auditoría ' }, usuario)
    expect(p.codigo).toBe('PRE-0001')
    expect(p.estado).toBe('por_atender')
    expect(p.motivo).toBe('para una auditoría')
    expect(p.solicitanteId).toBe('u-daniela')
    const hist = await s.historial.listar({ filtros: { entidad: 'documento', entidadId: enArchivo[0]!.id } })
    expect(hist.elementos.some((e) => e.accion === 'Pidió prestado')).toBe(true)
  })

  it('no se pide dos veces lo mismo ni nada sin documentos', async () => {
    const s = nuevo()
    await s.prestamos.solicitar({ documentoIds: [enArchivo[0]!.id] }, usuario)
    await expect(s.prestamos.solicitar({ documentoIds: [enArchivo[0]!.id] }, usuario)).rejects.toThrow(/ya está en el pedido/i)
    await expect(s.prestamos.solicitar({ documentoIds: [] }, usuario)).rejects.toThrow()
    // De un digital se pide acceso: lo puede pedir cada persona, pero una sola vez.
    const digital = datos.documentos.find((d) => d.formato === 'digital' && d.estado === 'publicado')!
    await s.prestamos.solicitar({ documentoIds: [digital.id] }, usuario)
    await expect(s.prestamos.solicitar({ documentoIds: [digital.id] }, usuario)).rejects.toThrow(/ya está en tu pedido/i)
  })

  it('solo el equipo de archivo atiende; el pedido pasa por tomar, reunir, entregar y devolver', async () => {
    const s = nuevo()
    const [a, b] = [enArchivo[1]!.id, enArchivo[2]!.id]
    const p = await s.prestamos.solicitar({ documentoIds: [a, b] }, usuario)
    await expect(s.prestamos.tomar(p.id, usuario)).rejects.toThrow()
    await s.prestamos.tomar(p.id, supervisor)
    await expect(s.prestamos.entregar(p.id, { destino: 'Piso 3', recibidoPor: 'Pedro' }, supervisor)).rejects.toThrow(/faltan/i)
    await s.prestamos.marcarDocumento(p.id, a, 'listo', undefined, supervisor)
    await s.prestamos.marcarDocumento(p.id, b, 'no_disponible', undefined, supervisor)
    // Con un documento incompleto no se entrega: solo cuando están todos completos.
    await expect(s.prestamos.entregar(p.id, { destino: 'Piso 3', recibidoPor: 'Pedro' }, supervisor)).rejects.toThrow(/faltan 1 de 2/i)
    await s.prestamos.marcarDocumento(p.id, b, 'listo', undefined, supervisor)
    await expect(s.prestamos.entregar(p.id, { destino: '', recibidoPor: 'Pedro' }, supervisor)).rejects.toThrow()
    const entregado = await s.prestamos.entregar(p.id, { destino: 'Piso 3', recibidoPor: 'Pedro' }, supervisor)
    expect(entregado.estado).toBe('entregado')
    // Lo entregado no se puede volver a pedir.
    await expect(s.prestamos.solicitar({ documentoIds: [a] }, usuario)).rejects.toThrow()
    const devuelto = await s.prestamos.registrarDevolucion(p.id, supervisor)
    expect(devuelto.estado).toBe('devuelto')
    expect(devuelto.fechaDevolucion).not.toBeNull()
  })

  it('cancela quien pidió o el archivo, solo antes de entregar', async () => {
    const s = nuevo()
    const p = await s.prestamos.solicitar({ documentoIds: [enArchivo[3]!.id] }, usuario)
    await expect(s.prestamos.cancelar(p.id, { usuarioId: 'u-otro', rol: 'gestor' })).rejects.toThrow()
    expect((await s.prestamos.cancelar(p.id, usuario)).estado).toBe('cancelado')
    await s.prestamos.solicitar({ documentoIds: [enArchivo[3]!.id] }, usuario)
  })

  it('lo prestado no se despacha a Archivo Final', async () => {
    const s = nuevo()
    await s.prestamos.solicitar({ documentoIds: [enArchivo[0]!.id] }, usuario)
    await expect(s.documentos.despacharAArchivoExterno([enArchivo[0]!.id], { cajaExterna: '123', contenedor: 'C1' }, supervisor)).rejects.toThrow(/prestado/i)
  })
})

describe('asignar quién atiende un préstamo', () => {
  it('solo el Supervisor asigna, a alguien del equipo activo; y un auxiliar no toma lo asignado a otro', async () => {
    const s = nuevo()
    const p = await s.prestamos.solicitar({ documentoIds: [enArchivo[0]!.id] }, usuario)
    const auxiliar = datos.usuarios.find((u) => u.activo && u.roles.includes('auxiliar'))!
    await expect(s.prestamos.asignar(p.id, auxiliar.id, { usuarioId: auxiliar.id, rol: 'auxiliar' })).rejects.toThrow()
    await expect(s.prestamos.asignar(p.id, 'u-alejandra', supervisor)).rejects.toThrow(/equipo/i)
    expect((await s.prestamos.asignar(p.id, auxiliar.id, supervisor)).atendidoPorId).toBe(auxiliar.id)
    await expect(s.prestamos.tomar(p.id, { usuarioId: 'u-otro', rol: 'auxiliar' })).rejects.toThrow(/asignado/i)
    expect((await s.prestamos.tomar(p.id, { usuarioId: auxiliar.id, rol: 'auxiliar' })).estado).toBe('preparando')
    expect((await s.prestamos.asignar(p.id, null, supervisor)).atendidoPorId).toBeNull()
  })
})
