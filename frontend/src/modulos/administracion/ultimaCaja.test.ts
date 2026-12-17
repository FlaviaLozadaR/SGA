import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { ultimaCajaAnotada } from './SelectoresDeCaja'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

describe('la caja que sale de entrada al enviar a Archivo Final', () => {
  it('es la última que se eligió en el proceso: la del envío a Archivo Intermedio, y no la de Producción', async () => {
    const copia = structuredClone(originales)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'en_digitalizacion', formato: 'fisico', cantidadDocumentos: 1 })
    const completo = copia.documentos.find((x) => x.solicitudId === 's-405' && x.estado === 'por_digitalizar')!
    for (const d of copia.documentos.filter((x) => x.solicitudId === 's-405')) {
      if (d.id !== completo.id) d.estado = 'anulado'
      else Object.assign(d, { estado: 'por_digitalizar', pdf: { nombre: 'a.pdf', tamano: 1, paginas: 1 }, cajasPorEtapa: { trabajo: 'PROD-1' }, contenedoresPorEtapa: { trabajo: 'Cosido 01' } })
    }
    const servicios = serviciosDePrueba(copia, null)
    await servicios.solicitudes.enviarAlArchivo('s-405', 'u-marco', 'AI', SUPERVISOR, { caja: 'DEF-9', contenedor: 'Cosido 07' })
    const documentos = await listarTodo(servicios.documentos, { filtros: { solicitudId: 's-405' } })
    expect(ultimaCajaAnotada(documentos)).toEqual({ caja: 'DEF-9', contenedor: 'Cosido 07' })
  })
})
