import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import type { Actor } from '@/modelo'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }

describe('una solicitud con muchos documentos', () => {
  it('pasa de etapa igual: de Ingreso a Producción y a Control de Calidad', async () => {
    const copia = structuredClone(originales)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'recibida', formato: 'digital', cantidadDocumentos: 150 })
    const modelo = copia.documentos.find((d) => d.solicitudId === 's-405' && d.estado === 'por_digitalizar')!
    copia.documentos = copia.documentos.filter((d) => d.solicitudId !== 's-405')
    for (let i = 0; i < 150; i++) copia.documentos.push({ ...modelo, id: `d-muchos-${i}`, codigoBarras: String(900000000 + i), codigoDocumento: null, estado: 'borrador', folio: '150' })
    const servicios = serviciosDePrueba(copia, null)

    expect((await servicios.solicitudes.comenzarRegistro('s-405', SUPERVISOR)).estado).toBe('en_proceso')
    expect((await servicios.solicitudes.enviarACalidad('s-405', SUPERVISOR)).estado).toBe('en_calidad')
  })
})
