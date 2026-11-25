import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { menuParaRol, PANTALLAS } from '@/navegacion/pantallas'
import { rutaDe } from '@/navegacion/destinos'
import { destinoDeCrearRegistro, ESTADOS_SOLICITUD_POR_REGISTRAR } from './accesoRegistro'

const solicitud = { id: 's-x', codigoGenerico: '2026-0999' }
const borrador = (id: string, extra = {}) => ({ ...datos.documentos[0]!, id, solicitudId: 's-x', estado: 'borrador' as const, documentoPadreId: null, ...extra })

describe('acceso directo «Crear registro»', () => {
  it('lleva al primer borrador de la solicitud', () => {
    const ruta = rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-2'), borrador('d-1')]))
    expect(ruta).toBe('/registro?solicitud=2026-0999&documento=d-1')
  })

  it('sin borradores lleva a la solicitud, para crear un documento nuevo', () => {
    expect(rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-1', { estado: 'publicado' })]))).toBe('/registro?solicitud=2026-0999')
    expect(rutaDe(destinoDeCrearRegistro(solicitud, []))).toBe('/registro?solicitud=2026-0999')
  })

  it('ignora los adjuntos y los borradores de otras solicitudes', () => {
    const ruta = rutaDe(destinoDeCrearRegistro(solicitud, [borrador('d-1', { documentoPadreId: 'd-9' }), borrador('d-0', { solicitudId: 's-otra' })]))
    expect(ruta).toBe('/registro?solicitud=2026-0999')
  })

  it('usa los mismos estados de solicitud que la pantalla de registro', () => {
    expect(ESTADOS_SOLICITUD_POR_REGISTRAR).toEqual(['asignada', 'en_proceso'])
  })
})

describe('nombre y lugar de «Crear documento»', () => {
  it('ya no está en el menú, pero sigue siendo la pantalla /registro, y el acceso directo de Inicio lleva a ella', () => {
    const pantalla = PANTALLAS.find((p) => p.id === 'registro')!
    expect(pantalla.titulo).toBe('Crear documento')
    expect(pantalla.ruta).toBe('/registro')
    expect(pantalla.roles).toEqual(['colaborador', 'auxiliar', 'administrador'])
    expect(menuParaRol('colaborador').some((p) => p.id === 'registro')).toBe(false)
    expect(rutaDe(destinoDeCrearRegistro({ id: 's-396', codigoGenerico: '2026-0134' }, []))).toBe('/registro?solicitud=2026-0134')
  })
})
