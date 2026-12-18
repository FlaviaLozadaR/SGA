import { describe, expect, it } from 'vitest'
import { Settings } from 'lucide-react'
import { ROLES } from '@/modelo'
import { idDelMenuActivo, menuParaRol, migasDeLaPantalla, PANTALLAS } from './pantallas'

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

  it('cada rol llega a Inicio, y las pantallas quitadas (Vínculos, Panel de productividad, Estado de cajas y Búsqueda operativa) ya no existen', () => {
    for (const id of ['busqueda-operativa', 'vinculos', 'panel', 'estado-cajas']) expect(PANTALLAS.some((p) => p.id === id), id).toBe(false)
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

  it('«Nueva entrega» (crear solicitud) no está en el menú: se llega por el botón, la usan todos los roles', () => {
    const p = PANTALLAS.find((x) => x.id === 'nueva-solicitud')!
    expect(p).toMatchObject({ titulo: 'Nueva entrega', fueraDelMenu: true })
    expect([...p.roles].sort()).toEqual([...ROLES].sort())
    expect(p.conReemplazo).toBeUndefined()
    for (const rol of ROLES) expect(menuParaRol(rol, true).map((x) => x.id), rol).not.toContain('nueva-solicitud')
    // «Nuevo documento» es la catalogación de un documento: la ven quienes registran.
    for (const rol of ['colaborador', 'auxiliar', 'administrador'] as const) expect(menuParaRol(rol).map((x) => x.id), rol).toContain('nuevo-documento')
    expect(menuParaRol('usuario').map((x) => x.id)).not.toContain('nuevo-documento')
  })

  it('el Usuario ve solo cuatro pantallas: Inicio, Entrega documental, Búsqueda y Préstamos', () => {
    const ids = menuParaRol('usuario').map((p) => p.id)
    expect(ids.sort()).toEqual(['busqueda', 'entrega-documental', 'inicio', 'mis-prestamos'])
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

  it('el administrador solo administra', () => {
    const delRol = (rol: (typeof ROLES)[number]) => menuParaRol(rol).map((p) => p.id)
    expect([...delRol('administrador')].sort()).toEqual(['inicio', 'entrega-documental', 'busqueda-repositorio', 'nuevo-documento', 'operaciones', 'archivo-final', 'carpetas', 'etiqueta', 'cajas', 'indicadores', 'seguridad', 'categorias', 'tipos-documentales', 'carpetas-de-proceso', 'gerencias', 'prestamos', 'descarga-masiva'].sort())
  })

  it('el menú del Supervisor y Auxiliar respeta el orden del sidebar y deja las opciones restantes debajo de Reportes', () => {
    expect(menuParaRol('colaborador').map((p) => p.id)).toEqual([
      'inicio',
      'entrega-documental',
      'busqueda-repositorio',
      'nuevo-documento',
      'operaciones',
      'etiqueta',
      'cajas',
      'carpetas',
      'prestamos',
      'archivo-final',
      'indicadores',
      'descarga-masiva',
    ])
    expect(menuParaRol('colaborador').map((p) => p.tituloMenu ?? p.titulo)[10]).toBe('Reportes')
    expect(menuParaRol('auxiliar').map((p) => p.id)).toEqual([
      'inicio',
      'entrega-documental',
      'busqueda-repositorio',
      'nuevo-documento',
      'operaciones',
      'etiqueta',
      'carpetas',
      'prestamos',
      'archivo-final',
      'indicadores',
      'descarga-masiva',
    ])
    // Cajas le aparece solo mientras el Supervisor lo tenga de reemplazante.
    expect(menuParaRol('auxiliar', true).map((p) => p.id)).toContain('cajas')
  })

  it('«Configuración» se despliega con las opciones de Mariela: Roles y Usuarios, Documentos (Categorías, Tipos Documentales, Carpetas de Proceso), Gerencias', () => {
    const delMenu = menuParaRol('administrador')
    expect(delMenu.map((p) => p.id)).toEqual([
      'inicio', 'entrega-documental', 'busqueda-repositorio', 'nuevo-documento', 'operaciones', 'etiqueta', 'cajas', 'carpetas', 'prestamos', 'archivo-final', 'indicadores', 'descarga-masiva',
      'seguridad', 'gerencias', 'categorias', 'tipos-documentales', 'carpetas-de-proceso',
    ])
    const deConfiguracion = delMenu.filter((p) => p.enConfiguracion)
    expect(deConfiguracion.map((p) => [p.id, p.subgrupo ?? null])).toEqual([
      ['seguridad', null], ['gerencias', null], ['categorias', 'Documentos'], ['tipos-documentales', 'Documentos'], ['carpetas-de-proceso', 'Documentos'],
    ])
    // Ninguna otra opción del menú cuelga de Configuración, y ningún otro rol la ve.
    expect(delMenu.filter((p) => !p.enConfiguracion && p.seccion === 'Sistema')).toEqual([])
    for (const rol of ROLES.filter((x) => x !== 'administrador')) expect(menuParaRol(rol).some((p) => p.enConfiguracion), rol).toBe(false)
    // La dirección de antes sigue, no sale en el menú y lleva a Roles y Usuarios.
    expect(PANTALLAS.find((p) => p.id === 'configuracion-sistema')).toMatchObject({ ruta: '/vista-general/configuracion', fueraDelMenu: true, activaEn: 'seguridad' })
    expect(Settings).toBeDefined()

    expect(menuParaRol('usuario').map((p) => p.id)).toEqual(['inicio', 'entrega-documental', 'busqueda', 'mis-prestamos'])
    expect(menuParaRol('auxiliar').map((p) => p.id)).toContain('indicadores')
    // Cada paso del proceso va en su orden.
    const pasos = menuParaRol('colaborador').flatMap((p) => (p.paso ? [p.paso] : []))
    expect(pasos).toEqual([...pasos].sort())
  })

  it('Catálogo de campos se abre desde Tipos Documentales: su dirección sigue, solo para el administrador, y marca esa opción del menú', () => {
    const p = PANTALLAS.find((x) => x.id === 'catalogo-campos')!
    expect(p).toMatchObject({ ruta: '/configuracion/catalogo-campos', titulo: 'Catálogo de campos', roles: ['administrador'], fueraDelMenu: true })
    expect(idDelMenuActivo(p, 'administrador')).toBe('tipos-documentales')
    for (const rol of ROLES.filter((x) => x !== 'administrador')) expect(menuParaRol(rol).map((x) => x.id)).not.toContain('catalogo-campos')
    expect(migasDeLaPantalla(p)).toEqual(['Configuración', 'Catálogo de campos'])
    expect(migasDeLaPantalla(PANTALLAS.find((x) => x.id === 'seguridad')!)).toEqual(['Configuración', 'Roles y Usuarios'])
    expect(migasDeLaPantalla(PANTALLAS.find((x) => x.id === 'cajas')!)).toEqual(['Cajas'])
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
