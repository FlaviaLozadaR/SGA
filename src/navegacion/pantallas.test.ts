import { describe, expect, it } from 'vitest'
import { ROLES } from '@/modelo'
import { idDelMenuActivo, menuParaRol, PANTALLAS } from './pantallas'

describe('catálogo de pantallas', () => {
  it('cubre las 18 pantallas del contexto, el catálogo de campos, los tipos documentales y la seguridad', () => {
    const numeros = new Set(PANTALLAS.map((p) => p.numero))
    expect([...numeros].sort((a, b) => a - b)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1))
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
    // «Crear documento» ya no está en el menú: se llega desde Inicio y desde cada solicitud.
    expect(delRol('produccion')).not.toContain('registro')
    expect(delRol('produccion')).toContain('mis-solicitudes')
    expect(delRol('usuario_final')).not.toContain('registro')
    expect(delRol('calidad')).toContain('calidad')
    expect(delRol('digitalizacion')).not.toContain('calidad')
    expect(delRol('administrador')).toEqual(['inicio', 'catalogo-campos', 'tipos-documentales', 'seguridad', 'busqueda-operativa', 'vinculos', 'administracion'])
  })

  it('«Configuración» va justo debajo de General y solo la ve el administrador', () => {
    expect(menuParaRol('administrador').map((g) => g.seccion).slice(0, 2)).toEqual(['General', 'Configuración'])
    expect(menuParaRol('administrador').find((g) => g.seccion === 'Configuración')?.pantallas.map((p) => p.id)).toEqual(['catalogo-campos', 'tipos-documentales', 'seguridad'])
    for (const rol of ROLES.filter((r) => r !== 'administrador')) {
      expect(menuParaRol(rol).some((g) => g.seccion === 'Configuración')).toBe(false)
    }
  })

  it('«Tipos documentales» va debajo de «Catálogo de campos», con su ruta y solo para administrador', () => {
    const p = PANTALLAS.find((x) => x.id === 'tipos-documentales')!
    expect(p).toMatchObject({ ruta: '/configuracion/tipos-documentales', titulo: 'Tipos documentales', roles: ['administrador'], seccion: 'Configuración' })
    expect(idDelMenuActivo(p, 'administrador')).toBe('tipos-documentales')
    for (const rol of ROLES.filter((x) => x !== 'administrador')) {
      expect(menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))).not.toContain('tipos-documentales')
    }
  })

  it('«Seguridad» va debajo de «Tipos documentales», con su ruta y solo para administrador', () => {
    const p = PANTALLAS.find((x) => x.id === 'seguridad')!
    expect(p).toMatchObject({ ruta: '/configuracion/seguridad', titulo: 'Seguridad', roles: ['administrador'], seccion: 'Configuración' })
    expect(idDelMenuActivo(p, 'administrador')).toBe('seguridad')
    for (const rol of ROLES.filter((x) => x !== 'administrador')) {
      expect(menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))).not.toContain('seguridad')
    }
  })

  it('«Catálogo de campos» tiene su propia ruta, título y acceso solo de administrador', () => {
    const p = PANTALLAS.find((x) => x.id === 'catalogo-campos')!
    expect(p).toMatchObject({ ruta: '/configuracion/catalogo-campos', titulo: 'Catálogo de campos', roles: ['administrador'], seccion: 'Configuración' })
    expect(idDelMenuActivo(p, 'administrador')).toBe('catalogo-campos')
    // Administración conserva su ruta y su acceso.
    expect(PANTALLAS.find((x) => x.id === 'administracion')).toMatchObject({ ruta: '/administracion', roles: ['administrador'] })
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

  describe('opción del menú marcada como activa', () => {
    const pantalla = (id: string) => PANTALLAS.find((p) => p.id === id)!

    it('en el detalle de una solicitud se marca «Mis solicitudes» (o «Solicitudes y asignación» para Archivo Central)', () => {
      expect(idDelMenuActivo(pantalla('detalle-solicitud'), 'produccion')).toBe('mis-solicitudes')
      expect(idDelMenuActivo(pantalla('detalle-solicitud'), 'usuario_final')).toBe('mis-solicitudes')
      expect(idDelMenuActivo(pantalla('detalle-solicitud'), 'archivo_central')).toBe('solicitudes')
    })

    it('las demás pantallas anidadas marcan la opción de la que cuelgan', () => {
      expect(idDelMenuActivo(pantalla('registro'), 'produccion')).toBe('mis-solicitudes')
      expect(idDelMenuActivo(pantalla('registro-lote'), 'produccion')).toBe('mis-solicitudes')
      expect(idDelMenuActivo(pantalla('detalle-caja'), 'produccion')).toBe('cajas')
      expect(idDelMenuActivo(pantalla('detalle-caja'), 'archivo_central')).toBe('cajas')
      expect(idDelMenuActivo(pantalla('lote-calidad'), 'calidad')).toBe('calidad')
      expect(idDelMenuActivo(pantalla('revision-calidad'), 'calidad')).toBe('calidad')
    })

    it('una pantalla del menú se marca a sí misma', () => {
      expect(idDelMenuActivo(pantalla('cajas'), 'produccion')).toBe('cajas')
      expect(idDelMenuActivo(undefined, 'produccion')).toBeUndefined()
    })

    it('toda pantalla fuera del menú marca, para cada rol que la ve, una opción que ese rol sí tiene en su menú', () => {
      for (const p of PANTALLAS.filter((x) => x.fueraDelMenu)) {
        for (const rol of p.roles) {
          const id = idDelMenuActivo(p, rol)
          const delMenu = menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))
          expect(id, `${p.id} para ${rol}`).toBeDefined()
          expect(delMenu, `${p.id} para ${rol}`).toContain(id)
        }
      }
    })
  })
})
