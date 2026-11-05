import { describe, expect, it } from 'vitest'
import { ROLES } from '@/modelo'
import { menuParaRol, PANTALLAS } from './pantallas'

describe('catálogo de pantallas', () => {
  it('cubre las 18 pantallas del contexto', () => {
    const numeros = new Set(PANTALLAS.map((p) => p.numero))
    expect([...numeros].sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
  })

  it('no repite ids ni rutas', () => {
    expect(new Set(PANTALLAS.map((p) => p.id)).size).toBe(PANTALLAS.length)
    expect(new Set(PANTALLAS.map((p) => p.ruta)).size).toBe(PANTALLAS.length)
  })

  it('cada rol llega a Inicio y a Vínculos', () => {
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
      expect(ids).toContain('inicio')
      expect(ids).toContain('vinculos')
    }
  })

  it('el menú muestra a cada rol solo lo suyo', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
    expect(delRol('produccion')).toContain('registro')
    expect(delRol('usuario_final')).not.toContain('registro')
    expect(delRol('calidad')).toContain('calidad')
    expect(delRol('digitalizacion')).not.toContain('calidad')
    expect(delRol('administrador')).toEqual(['inicio', 'busqueda-operativa', 'vinculos', 'administracion'])
  })

  it('el detalle de solicitud no está en el menú, pero sí sus listas', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
    for (const rol of ROLES) expect(delRol(rol)).not.toContain('detalle-solicitud')
    expect(delRol('produccion')).toContain('mis-solicitudes')
    expect(delRol('usuario_final')).toEqual(expect.arrayContaining(['mis-solicitudes', 'nueva-solicitud']))
    expect(delRol('archivo_central')).toEqual(expect.arrayContaining(['solicitudes', 'nueva-solicitud']))
    expect(delRol('archivo_central')).not.toContain('mis-solicitudes')
    expect(delRol('calidad')).not.toContain('nueva-solicitud')
  })

  it('ninguna sección queda vacía', () => {
    for (const rol of ROLES) for (const grupo of menuParaRol(rol)) expect(grupo.pantallas.length).toBeGreaterThan(0)
  })
})
