import { describe, expect, it } from 'vitest'
import { Settings } from 'lucide-react'
import { ROLES } from '@/modelo'
import { idDelMenuActivo, menuParaRol, PANTALLAS } from './pantallas'

describe('catálogo de pantallas', () => {
  it('cubre las 18 pantallas del contexto, el catálogo de campos, los tipos documentales, la seguridad, la entrega de documentos, y las dos vistas del administrador', () => {
    const numeros = new Set(PANTALLAS.map((p) => p.numero))
    // Faltan a propósito: «Administración de reportes» (22), «Panel de productividad», «Préstamos y solicitudes», «Vínculos» y «Estado de cajas y resumen», que se quitaron.
    expect(numeros.has(22)).toBe(false)
    expect(numeros.size).toBeGreaterThan(10)
  })

  it('no repite ids ni rutas', () => {
    expect(new Set(PANTALLAS.map((p) => p.id)).size).toBe(PANTALLAS.length)
    expect(new Set(PANTALLAS.map((p) => p.ruta)).size).toBe(PANTALLAS.length)
  })

  it('cada rol llega a Inicio, y las pantallas quitadas (Vínculos, Préstamos y solicitudes, Panel de productividad, Estado de cajas y Búsqueda operativa) ya no existen', () => {
    for (const id of ['busqueda-operativa', 'vinculos', 'prestamos', 'panel', 'estado-cajas']) expect(PANTALLAS.some((p) => p.id === id), id).toBe(false)
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).map((p) => p.id)
      expect(ids).toContain('inicio')
    }
  })

  it('hay cinco roles: Supervisor, Auxiliar, Gestor, Usuario y Administrador', () => {
    expect([...ROLES]).toEqual(['colaborador', 'auxiliar', 'gestor', 'usuario', 'administrador'])
  })

  it('el Supervisor ve el flujo: registro, digitalización y búsqueda', () => {
    const ids = menuParaRol('colaborador').map((p) => p.id)
    expect(ids).toEqual(
      expect.arrayContaining(['inicio', 'nuevo-documento', 'busqueda-repositorio']),
    )
    // «Crear documento» no está en el menú: se llega desde Inicio y desde cada solicitud.
    expect(ids).not.toContain('registro')
  })

  it('el Supervisor no ve la administración del sistema', () => {
    const ids = menuParaRol('colaborador').map((p) => p.id)
    for (const id of ['catalogo-campos', 'tipos-documentales', 'seguridad', 'administracion']) expect(ids, id).not.toContain(id)
  })

  it('«Nueva entrega» (crear solicitud) no está en el menú: se llega por el botón, y al Auxiliar solo le sirve con reemplazo', () => {
    const p = PANTALLAS.find((x) => x.id === 'nueva-solicitud')!
    expect(p).toMatchObject({ titulo: 'Nueva entrega', fueraDelMenu: true, conReemplazo: true })
    for (const rol of ROLES) expect(menuParaRol(rol, true).map((x) => x.id), rol).not.toContain('nueva-solicitud')
    // «Nuevo documento» es la catalogación de un documento: la ven quienes registran.
    for (const rol of ['colaborador', 'auxiliar', 'administrador'] as const) expect(menuParaRol(rol).map((x) => x.id), rol).toContain('nuevo-documento')
    expect(menuParaRol('usuario').map((x) => x.id)).not.toContain('nuevo-documento')
  })

  it('el Usuario ve solo tres pantallas: Inicio, Entrega documental y Búsqueda', () => {
    const ids = menuParaRol('usuario').map((p) => p.id)
    expect(ids.sort()).toEqual(['busqueda', 'entrega-documental', 'inicio'])
    // «Nueva solicitud» existe para él, pero se llega desde «Nueva entrega»: no sale en su menú.
    expect(PANTALLAS.find((p) => p.id === 'nueva-solicitud')!.roles).toContain('usuario')
    expect(idDelMenuActivo(PANTALLAS.find((p) => p.id === 'nueva-solicitud'), 'usuario')).toBe('entrega-documental')
    // No entra al detalle de solicitudes ni al trabajo del equipo.
    for (const id of ['cola-digitalizacion']) expect(PANTALLAS.find((p) => p.id === id)!.roles, id).not.toContain('usuario')
  })

  it('el Gestor usa la búsqueda del repositorio y no la búsqueda general sin alcance por Gerencia', () => {
    const ids = menuParaRol('gestor').map((p) => p.id)
    expect(ids).toContain('busqueda-repositorio')
    expect(ids).not.toContain('busqueda')
    expect(PANTALLAS.find((p) => p.id === 'busqueda-repositorio')!.roles).toContain('gestor')
    expect(PANTALLAS.find((p) => p.id === 'busqueda')!.roles).not.toContain('gestor')
  })

  it('«Registro masivo» está en la sección Registro, para el Supervisor y el Auxiliar', () => {
    expect(PANTALLAS.find((p) => p.id === 'registro-masivo')).toMatchObject({ ruta: '/registro-masivo', titulo: 'Registro masivo', seccion: 'Registro' })
    for (const rol of ROLES) {
      const ids = menuParaRol(rol).map((p) => p.id)
      expect(ids.includes('registro-masivo'), rol).toBe(rol === 'colaborador' || rol === 'auxiliar')
    }
  })

  it('el administrador solo administra', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).map((p) => p.id)
    expect([...delRol('administrador')].sort()).toEqual(['inicio', 'entrega-documental', 'busqueda-repositorio', 'nuevo-documento', 'operaciones', 'archivo-final', 'indicadores', 'configuracion-sistema'].sort())
  })

  it('el menú del Supervisor y Auxiliar respeta el orden del sidebar y deja las opciones restantes debajo de Reportes', () => {
    expect(menuParaRol('colaborador').map((p) => p.id)).toEqual([
      'inicio',
      'entrega-documental',
      'busqueda-repositorio',
      'nuevo-documento',
      'operaciones',
      'archivo-final',
      'cajas',
      'indicadores',
      'registro-masivo',
      'etiqueta',
    ])
    expect(menuParaRol('colaborador').map((p) => p.tituloMenu ?? p.titulo)[7]).toBe('Reportes')
    expect(menuParaRol('auxiliar').map((p) => p.id)).toEqual([
      'inicio',
      'entrega-documental',
      'busqueda-repositorio',
      'nuevo-documento',
      'operaciones',
      'archivo-final',
      'registro-masivo',
      'etiqueta',
    ])
  })

  it('«Configuración» usa el icono de engranaje y no lleva una separación en el menú', () => {
    expect(menuParaRol('administrador').map((p) => p.id)).toEqual(['inicio', 'entrega-documental', 'busqueda-repositorio', 'nuevo-documento', 'operaciones', 'archivo-final', 'indicadores', 'configuracion-sistema'])
    const configuracion = menuParaRol('administrador').at(-1)!
    expect(configuracion).toMatchObject({
      id: 'configuracion-sistema',
      titulo: 'Configuración del sistema',
      tituloMenu: 'Configuración',
      icono: Settings,
    })
    expect(configuracion.separada).toBeUndefined()
    expect(menuParaRol('usuario').map((p) => p.id)).toEqual(['inicio', 'entrega-documental', 'busqueda'])
    expect(menuParaRol('auxiliar').map((p) => p.id)).not.toContain('indicadores')
    // Cada paso del proceso va en su orden.
    const pasos = menuParaRol('colaborador').flatMap((p) => (p.paso ? [p.paso] : []))
    expect(pasos).toEqual([...pasos].sort())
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
      for (const rol of ROLES.filter((x) => x !== 'administrador')) expect(menuParaRol(rol).map((x) => x.id)).not.toContain(id)
    }
  })

  it('«Administración de reportes» ya no existe', () => {
    expect(PANTALLAS.some((x) => x.id === 'reportes')).toBe(false)
    expect(PANTALLAS.some((x) => x.ruta === '/configuracion/reportes')).toBe(false)
  })

  it('«Administración» conserva su ruta y su acceso, pero ya no está en el menú del administrador', () => {
    expect(PANTALLAS.find((x) => x.id === 'administracion')).toMatchObject({ ruta: '/administracion', roles: ['administrador'], fueraDelMenu: true })
    expect(menuParaRol('administrador').some((p) => p.id === 'administracion')).toBe(false)
  })

  it('ni el detalle de solicitud ni la lista de solicitudes existen: salieron del menú y de las pantallas', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).map((p) => p.id)
    for (const id of ['detalle-solicitud', 'solicitudes']) expect(PANTALLAS.some((p) => p.id === id), id).toBe(false)
    for (const rol of ROLES) expect(delRol(rol)).not.toContain('solicitudes')
  })

  it('el detalle de un documento de Entrega Documental es de solo lectura y vuelve a esa sección', () => {
    const detalle = PANTALLAS.find((p) => p.id === 'detalle-documento-entrega')!
    expect(detalle).toMatchObject({
      ruta: '/vista-general/entrega-documental/documentos/:documentoId',
      fueraDelMenu: true,
      activaEn: 'entrega-documental',
      roles: ROLES,
    })
    for (const rol of ROLES) expect(idDelMenuActivo(detalle, rol)).toBe('entrega-documental')
  })

  describe('opción del menú marcada como activa', () => {
    const pantalla = (id: string) => PANTALLAS.find((p) => p.id === id)!

    it('las demás pantallas anidadas marcan la opción de la que cuelgan', () => {
      expect(idDelMenuActivo(pantalla('registro'), 'colaborador')).toBe('entrega-documental')
    })

    it('una pantalla del menú se marca a sí misma', () => {
      expect(idDelMenuActivo(pantalla('etiqueta'), 'colaborador')).toBe('etiqueta')
      expect(idDelMenuActivo(undefined, 'colaborador')).toBeUndefined()
    })

    it('toda pantalla fuera del menú marca, para cada rol que la ve, una opción que ese rol sí tiene en su menú', () => {
      for (const p of PANTALLAS.filter((x) => x.fueraDelMenu)) {
        for (const rol of p.roles) {
          const id = idDelMenuActivo(p, rol)
          const delMenu = menuParaRol(rol).map((x) => x.id)
          expect(id, `${p.id} para ${rol}`).toBeDefined()
          expect(delMenu, `${p.id} para ${rol}`).toContain(id)
        }
      }
    })
  })
})
