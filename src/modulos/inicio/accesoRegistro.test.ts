import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { menuParaRol } from '@/navegacion/pantallas'
import { rutaDe } from '@/navegacion/destinos'
import { destinoDeCrearRegistro, ESTADOS_SOLICITUD_POR_REGISTRAR } from './accesoRegistro'

const solicitud = { id: 's-x', codigoGenerico: 'SOL-2026-0999' }
const borrador = (id: string, extra = {}) => ({ ...datos.documentos[0]!, id, solicitudId: 's-x', estado: 'borrador' as const, documentoPadreId: null, ...extra })

describe('acceso directo «Crear registro»', () => {
  it('lleva al primer borrador de la solicitud', () => {
    const ruta = rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-2'), borrador('d-1')]))
    expect(ruta).toBe('/registro?solicitud=SOL-2026-0999&documento=d-1')
  })

  it('sin borradores lleva a la solicitud, para crear un documento nuevo', () => {
    expect(rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-1', { estado: 'publicado' })]))).toBe('/registro?solicitud=SOL-2026-0999')
    expect(rutaDe(destinoDeCrearRegistro(solicitud, []))).toBe('/registro?solicitud=SOL-2026-0999')
  })

  it('ignora los adjuntos y los borradores de otras solicitudes', () => {
    const ruta = rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-1', { documentoPadreId: 'd-9' }), borrador('d-0', { solicitudId: 's-otra' })]))
    expect(ruta).toBe('/registro?solicitud=SOL-2026-0999')
  })

  it('usa los mismos estados de solicitud que la pantalla de registro', () => {
    expect(ESTADOS_SOLICITUD_POR_REGISTRAR).toEqual(['asignada', 'en_proceso'])
  })
})

describe('nombre en el menú', () => {
  it('Producción ve «Crear documento», y la ruta sigue siendo /registro', () => {
    const pantallas = menuParaRol('produccion').flatMap((g) => g.pantallas)
    const crear = pantallas.find((p) => p.id === 'registro')
    expect(crear?.titulo).toBe('Crear documento')
    expect(crear?.ruta).toBe('/registro')
    expect(pantallas.some((p) => p.titulo === 'Registro de documento')).toBe(false)
  })
})
