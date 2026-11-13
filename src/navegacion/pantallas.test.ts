import { describe, expect, it } from 'vitest'
import { ROLES } from '@/modelo'
import { idDelMenuActivo, menuParaRol, PANTALLAS } from './pantallas'

describe('catálogo de pantallas', () => {
  it('cubre las 18 pantallas del contexto, el catálogo de campos, los tipos documentales, la seguridad, los reportes, la entrega de documentos, las solicitudes de préstamos y las dos vistas del administrador', () => {
    const numeros = new Set(PANTALLAS.map((p) => p.numero))
    expect([...numeros].sort((a, b) => a - b)).toEqual(Array.from({ length: 26 }, (_, i) => i + 1))
  })

  it('no repite ids ni rutas', () => {
    expect(new Set(PANTALLAS.map((p) => p.id)).size).toBe(PANTALLAS.length)
    expect(new Set(PANTALLAS.map((p) => p.ruta)).size).toBe(PANTALLAS.length)
  })

  it('cada rol llega a Inicio; Vínculos y Búsqueda operativa son del Colaborador y del Auxiliar, no del administrador', () => {
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
      expect(ids).toContain('inicio')
      for (const id of ['vinculos', 'busqueda-operativa']) expect(ids.includes(id), `${id} / ${rol}`).toBe(rol !== 'administrador')
    }
  })

  it('hay tres roles de la app: Colaborador, Auxiliar y Administrador', () => {
    expect([...ROLES]).toEqual(['colaborador', 'auxiliar', 'administrador'])
  })

  it('el Colaborador ve todo el flujo: solicitudes, registro, digitalización, calidad, cajas, búsqueda y préstamos', () => {
    const ids = menuParaRol('colaborador').flatMap((g) => g.pantallas.map((p) => p.id))
    expect(ids).toEqual(
      expect.arrayContaining(['inicio', 'nueva-solicitud', 'solicitudes', 'cola-digitalizacion', 'calidad', 'cajas', 'busqueda', 'busqueda-operativa', 'auditoria', 'panel', 'prestamos', 'vinculos']),
    )
    // «Crear documento» no está en el menú: se llega desde Inicio y desde cada solicitud.
    expect(ids).not.toContain('registro')
  })

  it('el Colaborador no ve la administración del sistema', () => {
    const ids = menuParaRol('colaborador').flatMap((g) => g.pantallas.map((p) => p.id))
    for (const id of ['catalogo-campos', 'tipos-documentales', 'seguridad', 'reportes', 'entrega-documentos', 'mis-prestamos', 'administracion']) expect(ids, id).not.toContain(id)
  })

  it('el administrador solo administra', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
    expect([...delRol('administrador')].sort()).toEqual(['inicio', 'catalogo-campos', 'tipos-documentales', 'seguridad', 'reportes', 'entrega-documentos', 'mis-prestamos', 'entrega-documental', 'configuracion-sistema'].sort())
  })

  it('«Configuración» va justo debajo de General y solo la ve el administrador', () => {
    expect(menuParaRol('administrador').map((g) => g.seccion).slice(0, 3)).toEqual(['General', 'Vista general', 'Configuración'])
    expect(menuParaRol('administrador').find((g) => g.seccion === 'Vista general')?.pantallas.map((p) => p.id)).toEqual(['entrega-documental'])
    // «Configuración del sistema» va al final del menú del administrador.
    const secciones = menuParaRol('administrador')
    expect(secciones.at(-1)).toMatchObject({ seccion: 'Sistema' })
    expect(secciones.at(-1)?.pantallas.map((p) => p.id)).toEqual(['configuracion-sistema'])
    expect(menuParaRol('administrador').find((g) => g.seccion === 'Configuración')?.pantallas.map((p) => p.id)).toEqual(['catalogo-campos', 'tipos-documentales', 'seguridad', 'reportes'])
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

  it('«Administración de reportes» va debajo de «Seguridad», con su ruta y solo para administrador', () => {
    const p = PANTALLAS.find((x) => x.id === 'reportes')!
    expect(p).toMatchObject({ ruta: '/configuracion/reportes', titulo: 'Administración de reportes', roles: ['administrador'], seccion: 'Configuración' })
    expect(idDelMenuActivo(p, 'administrador')).toBe('reportes')
    for (const rol of ROLES.filter((x) => x !== 'administrador')) {
      expect(menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))).not.toContain('reportes')
    }
  })

  it('«Catálogo de campos» tiene su propia ruta, título y acceso solo de administrador', () => {
    const p = PANTALLAS.find((x) => x.id === 'catalogo-campos')!
    expect(p).toMatchObject({ ruta: '/configuracion/catalogo-campos', titulo: 'Catálogo de campos', roles: ['administrador'], seccion: 'Configuración' })
    expect(idDelMenuActivo(p, 'administrador')).toBe('catalogo-campos')
    // Administración conserva su ruta y su acceso.
    // Administración conserva su ruta y su acceso, pero ya no está en el menú del administrador.
    expect(PANTALLAS.find((x) => x.id === 'administracion')).toMatchObject({ ruta: '/administracion', roles: ['administrador'], fueraDelMenu: true })
    expect(menuParaRol('administrador').some((g) => g.pantallas.some((p) => p.id === 'administracion'))).toBe(false)
  })

  it('el detalle de solicitud no está en el menú, pero sí sus listas', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
    for (const rol of ROLES) expect(delRol(rol)).not.toContain('detalle-solicitud')
    expect(delRol('colaborador')).toEqual(expect.arrayContaining(['solicitudes', 'nueva-solicitud']))
  })

  it('ninguna sección queda vacía', () => {
    for (const rol of ROLES) for (const grupo of menuParaRol(rol)) expect(grupo.pantallas.length).toBeGreaterThan(0)
  })

  describe('opción del menú marcada como activa', () => {
    const pantalla = (id: string) => PANTALLAS.find((p) => p.id === id)!

    it('en el detalle de una solicitud se marca la lista de solicitudes', () => {
      expect(idDelMenuActivo(pantalla('detalle-solicitud'), 'colaborador')).toBe('solicitudes')
    })

    it('las demás pantallas anidadas marcan la opción de la que cuelgan', () => {
      expect(idDelMenuActivo(pantalla('registro'), 'colaborador')).toBe('solicitudes')
      expect(idDelMenuActivo(pantalla('registro-lote'), 'colaborador')).toBe('solicitudes')
      expect(idDelMenuActivo(pantalla('detalle-caja'), 'colaborador')).toBe('cajas')
      expect(idDelMenuActivo(pantalla('lote-calidad'), 'colaborador')).toBe('calidad')
      expect(idDelMenuActivo(pantalla('revision-calidad'), 'colaborador')).toBe('calidad')
    })

    it('una pantalla del menú se marca a sí misma', () => {
      expect(idDelMenuActivo(pantalla('cajas'), 'colaborador')).toBe('cajas')
      expect(idDelMenuActivo(undefined, 'colaborador')).toBeUndefined()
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
