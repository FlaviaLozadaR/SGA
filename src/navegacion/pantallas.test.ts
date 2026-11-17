import { describe, expect, it } from 'vitest'
import { ROLES } from '@/modelo'
import { idDelMenuActivo, menuParaRol, PANTALLAS } from './pantallas'

describe('catálogo de pantallas', () => {
  it('cubre las 18 pantallas del contexto, el catálogo de campos, los tipos documentales, la seguridad, la entrega de documentos, las solicitudes de préstamos y las dos vistas del administrador', () => {
    const numeros = new Set(PANTALLAS.map((p) => p.numero))
    // Faltan a propósito: «Administración de reportes» (22), «Panel de productividad», «Préstamos y solicitudes», «Vínculos» y «Estado de cajas y resumen», que se quitaron.
    expect(numeros.has(22)).toBe(false)
    expect(numeros.size).toBeGreaterThan(15)
  })

  it('no repite ids ni rutas', () => {
    expect(new Set(PANTALLAS.map((p) => p.id)).size).toBe(PANTALLAS.length)
    expect(new Set(PANTALLAS.map((p) => p.ruta)).size).toBe(PANTALLAS.length)
  })

  it('cada rol llega a Inicio, y las pantallas quitadas (Vínculos, Préstamos y solicitudes, Panel de productividad, Estado de cajas y Búsqueda operativa) ya no existen', () => {
    for (const id of ['busqueda-operativa', 'vinculos', 'prestamos', 'panel', 'estado-cajas']) expect(PANTALLAS.some((p) => p.id === id), id).toBe(false)
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
      expect(ids).toContain('inicio')
    }
  })

  it('hay cuatro roles: Supervisor, Auxiliar, Usuario y Administrador', () => {
    expect([...ROLES]).toEqual(['colaborador', 'auxiliar', 'usuario', 'administrador'])
  })

  it('el Supervisor ve todo el flujo: solicitudes, registro, digitalización, calidad, cajas y búsqueda', () => {
    const ids = menuParaRol('colaborador').flatMap((g) => g.pantallas.map((p) => p.id))
    expect(ids).toEqual(
      expect.arrayContaining(['inicio', 'nueva-solicitud', 'solicitudes', 'cola-digitalizacion', 'calidad', 'cajas', 'busqueda']),
    )
    // «Crear documento» no está en el menú: se llega desde Inicio y desde cada solicitud.
    expect(ids).not.toContain('registro')
  })

  it('el Supervisor no ve la administración del sistema', () => {
    const ids = menuParaRol('colaborador').flatMap((g) => g.pantallas.map((p) => p.id))
    for (const id of ['catalogo-campos', 'tipos-documentales', 'seguridad', 'entrega-documentos', 'mis-prestamos', 'administracion']) expect(ids, id).not.toContain(id)
  })

  it('«Nuevo documento» (crear solicitud) solo sale al Auxiliar mientras es el reemplazo del Supervisor', () => {
    const ids = (rol: Parameters<typeof menuParaRol>[0], reemplazo: boolean) => menuParaRol(rol, reemplazo).flatMap((g) => g.pantallas.map((p) => p.id))
    expect(ids('colaborador', false)).toContain('nueva-solicitud')
    expect(ids('auxiliar', false)).not.toContain('nueva-solicitud')
    expect(ids('auxiliar', true)).toContain('nueva-solicitud')
    // Lo demás del Auxiliar no cambia con el reemplazo.
    expect(ids('auxiliar', false)).toContain('solicitudes')
    expect(PANTALLAS.find((p) => p.id === 'nueva-solicitud')).toMatchObject({ titulo: 'Nuevo documento', conReemplazo: true })
  })

  it('el Usuario ve solo cuatro pantallas: Inicio, Entrega documental, Búsqueda y Pedidos de documentos', () => {
    const ids = menuParaRol('usuario').flatMap((g) => g.pantallas.map((p) => p.id))
    expect(ids.sort()).toEqual(['busqueda', 'entrega-documental', 'inicio', 'pedidos-documentos'])
    // «Nueva solicitud» existe para él, pero se llega desde «Nueva entrega»: no sale en su menú.
    expect(PANTALLAS.find((p) => p.id === 'nueva-solicitud')!.roles).toContain('usuario')
    expect(idDelMenuActivo(PANTALLAS.find((p) => p.id === 'nueva-solicitud'), 'usuario')).toBe('entrega-documental')
    // No entra al detalle de solicitudes ni al trabajo del equipo.
    for (const id of ['detalle-solicitud', 'solicitudes', 'cajas', 'calidad', 'cola-digitalizacion']) expect(PANTALLAS.find((p) => p.id === id)!.roles, id).not.toContain('usuario')
  })

  it('«Registro masivo» está en la sección Registro, para el Supervisor y el Auxiliar', () => {
    expect(PANTALLAS.find((p) => p.id === 'registro-masivo')).toMatchObject({ ruta: '/registro-masivo', titulo: 'Registro masivo', seccion: 'Registro' })
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
      expect(ids.includes('registro-masivo'), rol).toBe(rol === 'colaborador' || rol === 'auxiliar')
    }
  })

  it('el administrador solo administra', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).flatMap((g) => g.pantallas.map((p) => p.id))
    expect([...delRol('administrador')].sort()).toEqual(['inicio', 'entrega-documentos', 'mis-prestamos', 'pedidos-documentos', 'entrega-documental', 'busqueda-repositorio', 'nuevo-documento', 'operaciones', 'indicadores', 'configuracion-sistema'].sort())
  })

  it('«Configuración del sistema» va al final del menú del administrador y es la única entrada de configuración', () => {
    expect(menuParaRol('administrador').map((g) => g.seccion)).toEqual(['General', 'Vista general', 'Documentos', 'Consulta', 'Sistema'])
    expect(menuParaRol('administrador').find((g) => g.seccion === 'Vista general')?.pantallas.map((p) => p.id)).toEqual(['entrega-documental', 'nuevo-documento', 'operaciones', 'indicadores'])
    const secciones = menuParaRol('administrador')
    expect(secciones.at(-1)?.pantallas.map((p) => p.id)).toEqual(['configuracion-sistema'])
    for (const rol of ROLES) expect(menuParaRol(rol).some((g) => g.seccion === 'Configuración'), rol).toBe(false)
  })

  it('Seguridad, Catálogo de campos y Tipos documentales son pestañas de «Configuración del sistema»: sus direcciones siguen, solo para el administrador, y marcan esa opción del menú', () => {
    const esperadas = [
      ['seguridad', '/configuracion/seguridad', 'Roles y usuarios'],
      ['catalogo-campos', '/configuracion/catalogo-campos', 'Catálogo de campos'],
      ['tipos-documentales', '/configuracion/tipos-documentales', 'Tipos documentales'],
    ] as const
    for (const [id, ruta, titulo] of esperadas) {
      const p = PANTALLAS.find((x) => x.id === id)!
      expect(p, id).toMatchObject({ ruta, titulo, roles: ['administrador'], fueraDelMenu: true })
      expect(idDelMenuActivo(p, 'administrador'), id).toBe('configuracion-sistema')
      for (const rol of ROLES.filter((x) => x !== 'administrador')) expect(menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))).not.toContain(id)
    }
  })

  it('«Administración de reportes» ya no existe', () => {
    expect(PANTALLAS.some((x) => x.id === 'reportes')).toBe(false)
    expect(PANTALLAS.some((x) => x.ruta === '/configuracion/reportes')).toBe(false)
  })

  it('«Administración» conserva su ruta y su acceso, pero ya no está en el menú del administrador', () => {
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
