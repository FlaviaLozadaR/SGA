import { describe, expect, it } from 'vitest'
import { datos as base, type DatosEjemplo } from '@/datos'
import { ROLES, type Actor } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import {
  ACCESOS_NUEVOS,
  conPermiso,
  confirmacionDeEstado,
  consultarUsuarios,
  gerenciasDe,
  motivoNoSePuedeInhabilitar,
  normalizarLlave,
  permisoNuevo,
  problemaDeLaLlave,
  problemaDeLasGerenciasDelUsuario,
  problemaDeLosNombres,
  puedeAgregarLaGerencia,
  vistaDeUsuarios,
  type ColumnaUsuarios,
} from '@/modelo/reglas/usuarios'

/**
 * Los datos de ejemplo ya solo traen a la gente de la demo. Para probar las reglas de Seguridad que necesitan más personas (la
 * administradora de RRHH y alguien con el rol Usuario) se agregan aquí dos de prueba.
 */
const accesos = { archivoCentral: true, archivoIntermedio: 'ninguno' as const, custodiaExterna: true, di: true, dii: false }
const originales: DatosEjemplo = structuredClone(base)
originales.usuarios.push(
  { id: 'u-elena', llave: 'USR011', nombre: 'Elena Soria', area: 'Gerencia RRHH', roles: ['administrador'], activo: false, accesos },
  { id: 'u-lorena', llave: 'USR017', nombre: 'Lorena Pardo', area: 'Gerencia RRHH', roles: ['auxiliar'], activo: false, accesos },
  { id: 'u-andrea', llave: 'USR007', nombre: 'Andrea', area: 'Gerencia Finanzas', roles: ['usuario'], activo: false, accesos: { ...accesos, archivoIntermedio: 'doc_prestado' as const } },
)
originales.permisos.push(
  { usuarioId: 'u-elena', gerenciaId: 'g-rrhh', principal: true, entregar: true, buscar: true, verImagen: true, prestar: true },
  { usuarioId: 'u-lorena', gerenciaId: 'g-rrhh', principal: true, entregar: true, buscar: true, verImagen: true, prestar: true },
  { usuarioId: 'u-andrea', gerenciaId: 'g-fin', principal: true, entregar: true, buscar: true, verImagen: true, prestar: true },
)
const TOTAL = originales.usuarios.length

const PAOLA: Actor = { usuarioId: 'u-paola', rol: 'administrador' } // administradora de PEB
const ELENA: Actor = { usuarioId: 'u-elena', rol: 'administrador' } // administradora de RRHH
const DANIELA: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' }

const clonar = (): DatosEjemplo => JSON.parse(JSON.stringify(originales)) as DatosEjemplo
const vista = vistaDeUsuarios(originales.usuarios, originales.permisos, originales.gerencias)

const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

describe('los usuarios de ejemplo', () => {
  it('la gente de la demo no se repite: una persona por llave y por nombre, con un rol cada una', () => {
    expect(base.usuarios.map((u) => u.nombre).sort()).toEqual(['Aaron David Rivero Mendoza', 'Alejandra Darinka Claudio Belaunde', 'Edmundo Arias Roque', 'Herman Rodriguez Diniz', 'Hever Ortiz Padilla', 'Juan Carlos Antezana Gonzales', 'Juan Carlos Sandoval Justiniano', 'Mariela Escalante Dominguez', 'Roberto Calle Vargas', 'Samuel Enrique Garcia Guazace', 'Óscar'])
    expect(new Set(base.usuarios.map((u) => u.nombre)).size).toBe(base.usuarios.length)
    expect(new Set(base.usuarios.map((u) => u.llave)).size).toBe(base.usuarios.length)
    expect(new Set(originales.usuarios.map((u) => u.llave)).size).toBe(TOTAL)
    expect(new Set(vista.map((u) => u.gerenciaPrincipalId)).size).toBeGreaterThanOrEqual(3)
    expect(new Set(originales.usuarios.map((u) => u.roles[0])).size).toBe(ROLES.length)
    expect(originales.usuarios.some((u) => u.activo)).toBe(true)
    expect(originales.usuarios.some((u) => !u.activo)).toBe(true)
    expect(originales.usuarios.some((u) => u.accesos.archivoIntermedio === 'doc_prestado')).toBe(true)
  })

  it('conserva a los usuarios de la demo con su mismo id, para no romper el cambio de perfil', () => {
    for (const id of ['u-lucia', 'u-hernan', 'u-daniela', 'u-marco', 'u-ruben', 'u-oscar', 'u-paola']) {
      expect(base.usuarios.some((u) => u.id === id), id).toBe(true)
    }
  })

  it('cada usuario tiene al menos una gerencia y exactamente una principal', () => {
    for (const u of originales.usuarios) {
      const suyos = originales.permisos.filter((p) => p.usuarioId === u.id)
      expect(suyos.length, u.id).toBeGreaterThan(0)
      expect(suyos.filter((p) => p.principal), u.id).toHaveLength(1)
    }
  })

  it('la gerencia de RRHH tiene su administradora de ejemplo y las demás administradoras no son de RRHH', () => {
    expect(gerenciasDe('u-elena', originales.permisos)).toContain('g-rrhh')
    expect(gerenciasDe('u-paola', originales.permisos)).not.toContain('g-rrhh')
  })
})

describe('la vista de usuarios', () => {
  it('muestra el rol principal y la gerencia principal de cada uno', () => {
    const daniela = vista.find((u) => u.id === 'u-daniela')!
    expect(daniela).toMatchObject({ llave: 'USR003', rol: 'auxiliar', otrosRoles: [], gerenciaPrincipal: 'CORP', activo: true })
    expect(daniela.gerenciaIds).toEqual(['g-corp', 'g-ope'])
    expect(vista.find((u) => u.id === 'u-elena')!.activo).toBe(false)
  })
})

describe('validaciones', () => {
  it('la llave es obligatoria, de 3 a 20 caracteres, sin símbolos raros y no se repite', () => {
    expect(problemaDeLaLlave('  ', vista)).toMatch(/Escribe la llave/)
    expect(problemaDeLaLlave('ab', vista)).toMatch(/al menos 3/)
    expect(problemaDeLaLlave('x'.repeat(21), vista)).toMatch(/hasta 20/)
    expect(problemaDeLaLlave('con espacio', vista)).toMatch(/solo puede tener/)
    expect(problemaDeLaLlave('usr004', vista)).toMatch(/Ya existe/)
    expect(problemaDeLaLlave('usr004', vista, 'u-marco')).toBeNull()
    expect(problemaDeLaLlave('NUEVA01', vista)).toBeNull()
    expect(normalizarLlave('  nueva01 ')).toBe('NUEVA01')
  })

  it('los nombres son obligatorios y cortos', () => {
    expect(problemaDeLosNombres('   ')).toMatch(/Escribe los nombres/)
    expect(problemaDeLosNombres('x'.repeat(81))).toMatch(/hasta 80/)
    expect(problemaDeLosNombres('Ana Pérez')).toBeNull()
  })

  it('las gerencias del usuario: al menos una, sin repetir y solo una principal', () => {
    expect(problemaDeLasGerenciasDelUsuario([])).toMatch(/al menos una/)
    expect(problemaDeLasGerenciasDelUsuario([permisoNuevo('g-fin', false)])).toMatch(/Marca una gerencia como principal/)
    expect(problemaDeLasGerenciasDelUsuario([permisoNuevo('g-fin', true), permisoNuevo('g-ope', true)])).toMatch(/Solo una/)
    expect(problemaDeLasGerenciasDelUsuario([permisoNuevo('g-fin', true), permisoNuevo('g-fin', false)])).toMatch(/dos veces/)
    expect(problemaDeLasGerenciasDelUsuario([permisoNuevo('g-fin', true), permisoNuevo('g-ope', false)])).toBeNull()
  })

  it('marcar «Principal» en una gerencia la desmarca en las demás; los otros permisos no se tocan', () => {
    const filas = [permisoNuevo('g-fin', true), permisoNuevo('g-ope', false)]
    const cambiadas = conPermiso(filas, 'g-ope', 'principal', true)
    expect(cambiadas.map((f) => f.principal)).toEqual([false, true])
    const prestar = conPermiso(filas, 'g-ope', 'prestar', true)
    expect(prestar.map((f) => [f.principal, f.prestar])).toEqual([[true, false], [false, true]])
  })

  it('solo un administrador de RRHH agrega la gerencia de RRHH', () => {
    expect(puedeAgregarLaGerencia('g-rrhh', ['g-peb'])).toBe(false)
    expect(puedeAgregarLaGerencia('g-rrhh', ['g-rrhh'])).toBe(true)
    expect(puedeAgregarLaGerencia('g-fin', ['g-peb'])).toBe(true)
  })

  it('nadie se inhabilita a sí mismo', () => {
    expect(motivoNoSePuedeInhabilitar({ id: 'u-paola' }, 'u-paola')).toMatch(/propio usuario/)
    expect(motivoNoSePuedeInhabilitar({ id: 'u-paola' }, 'u-elena')).toBeNull()
  })

  it('el texto de confirmación dice si se activa o se desactiva', () => {
    expect(confirmacionDeEstado(true, { llave: 'USR009' })).toBe("¿Está seguro que desea desactivar al usuario 'USR009'?")
    expect(confirmacionDeEstado(false, { llave: 'USR010' })).toBe("¿Está seguro que desea activar al usuario 'USR010'?")
  })
})

describe('la tabla: búsqueda, filtro, orden y páginas', () => {
  it('pagina y cuenta bien el rango', () => {
    const p1 = consultarUsuarios(vista, { porPagina: 4 })
    expect([p1.filas.length, p1.total, p1.totalPaginas, p1.desde, p1.hasta]).toEqual([4, TOTAL, Math.ceil(TOTAL / 4), 1, 4])
    const ultima = Math.ceil(TOTAL / 4)
    const pUltima = consultarUsuarios(vista, { porPagina: 4, pagina: ultima })
    expect([pUltima.desde, pUltima.hasta]).toEqual([(ultima - 1) * 4 + 1, TOTAL])
    expect(consultarUsuarios(vista, { porPagina: 4, pagina: 99 }).pagina).toBe(ultima)
  })

  it('busca por llave o por nombre, sin tildes ni mayúsculas', () => {
    expect(consultarUsuarios(vista, { texto: 'usr004' }).filas.map((u) => u.id)).toEqual(['u-marco'])
    expect(consultarUsuarios(vista, { texto: 'ÓSCAR' }).filas.map((u) => u.id)).toEqual(['u-oscar'])
    expect(consultarUsuarios(vista, { texto: 'oscar' }).filas.map((u) => u.id)).toEqual(['u-oscar'])
    expect(consultarUsuarios(vista, { texto: 'zzzz' }).total).toBe(0)
  })

  it('filtra por gerencia: sirve cualquiera de las gerencias del usuario', () => {
    const ope = consultarUsuarios(vista, { gerenciaId: 'g-ope', porPagina: 100 }).filas.map((u) => u.id)
    expect(ope).toEqual(expect.arrayContaining(['u-daniela', 'u-marco']))
    expect(ope).not.toContain('u-andrea')
  })

  it('ordena por cada columna y, si empatan, por llave', () => {
    const llaves = (columna: ColumnaUsuarios, direccion: 'asc' | 'desc' = 'asc') =>
      consultarUsuarios(vista, { orden: { columna, direccion }, porPagina: 100 }).filas.map((u) => u.llave)
    expect(llaves('llave')[0]).toBe('USR001')
    expect(llaves('llave', 'desc')[0]).toBe('USR017')
    const porEstado = consultarUsuarios(vista, { orden: { columna: 'estado', direccion: 'asc' }, porPagina: 100 }).filas
    expect(porEstado[0]!.activo).toBe(true)
    expect(porEstado.at(-1)!.activo).toBe(false)
    const porAc = consultarUsuarios(vista, { orden: { columna: 'ac', direccion: 'asc' }, porPagina: 100 }).filas
    expect(porAc[0]!.accesos.archivoCentral).toBe(true)
    for (const columna of ['nombre', 'gerenciaPrincipal', 'rol', 'ai', 'ce', 'di', 'dii'] as const) {
      expect(consultarUsuarios(vista, { orden: { columna, direccion: 'desc' }, porPagina: 100 }).total, columna).toBe(TOTAL)
    }
  })
})

describe('el servicio de usuarios', () => {
  const lista = (sv: ReturnType<typeof serviciosDePrueba>) => listarTodo(sv.usuariosAdministrados)
  const eventosDe = async (sv: ReturnType<typeof serviciosDePrueba>, id: string) =>
    (await listarTodo(sv.historial)).filter((e) => e.entidad === 'usuario' && e.entidadId === id)

  it('solo el administrador cambia algo', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.usuariosAdministrados.crear({ llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'colaborador', accesos: ACCESOS_NUEVOS }, DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'colaborador', accesos: ACCESOS_NUEVOS }, DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-fin', true)], DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.cambiarEstado('u-andrea', false, DANIELA), 'accion_no_permitida')
    expect(await lista(sv)).toHaveLength(TOTAL)
  })

  it('agrega un usuario activo con su gerencia principal y deja el evento en la bitácora', async () => {
    const dato = clonar()
    const sv = serviciosDePrueba(dato)
    const nuevo = await sv.usuariosAdministrados.crear(
      { llave: ' nueva01 ', nombre: '  Ana Pérez ', gerenciaId: 'g-fin', rol: 'colaborador', accesos: { ...ACCESOS_NUEVOS, archivoCentral: true } },
      PAOLA,
    )
    expect(nuevo).toMatchObject({ id: 'u-nueva01', llave: 'NUEVA01', nombre: 'Ana Pérez', activo: true, rol: 'colaborador', gerenciaPrincipal: 'FIN', gerenciaIds: ['g-fin'] })
    expect(nuevo.accesos.archivoCentral).toBe(true)
    expect(await lista(sv)).toHaveLength(TOTAL + 1)
    // El resto del sistema lo ve: el selector de perfil y los permisos leen las mismas tablas.
    expect((await sv.obtenerCatalogos()).usuarios.find((u) => u.id === 'u-nueva01')).toMatchObject({ roles: ['colaborador'], activo: true })
    expect((await sv.permisos.obtener('u-nueva01:g-fin')).principal).toBe(true)
    expect((await eventosDe(sv, 'u-nueva01')).map((e) => [e.accion, e.usuarioId])).toEqual([['Creó el usuario', 'u-paola']])
  })

  it('rechaza una llave repetida, nombres vacíos, un rol o una gerencia que no existen', async () => {
    const sv = serviciosDePrueba(clonar())
    const base = { llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'colaborador' as const, accesos: ACCESOS_NUEVOS }
    await rechaza(sv.usuariosAdministrados.crear({ ...base, llave: 'usr004' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, llave: '' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, nombre: ' ' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, gerenciaId: 'g-no-existe' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, rol: 'jefe' as never }, PAOLA), 'datos_invalidos')
    expect(await lista(sv)).toHaveLength(TOTAL)
  })

  it('edita el rol y los accesos; la llave, los nombres y la gerencia no cambian', async () => {
    const sv = serviciosDePrueba(clonar())
    const accesos = { archivoCentral: true, archivoIntermedio: 'doc_prestado' as const, custodiaExterna: true, di: false, dii: true }
    const cambiado = await sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'administrador', accesos }, PAOLA)
    expect(cambiado).toMatchObject({ llave: 'USR007', nombre: 'Andrea', gerenciaPrincipal: 'FIN', rol: 'administrador', accesos })
    expect((await eventosDe(sv, 'u-andrea')).map((e) => e.accion)).toEqual(['Cambió el rol del usuario', 'Cambió los accesos del usuario'])
    // Sin cambios no hay eventos de más.
    await sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'administrador', accesos }, PAOLA)
    expect(await eventosDe(sv, 'u-andrea')).toHaveLength(2)
  })

  it('el rol se cambia entre Supervisor y Administrador, y la persona queda con uno solo', async () => {
    const sv = serviciosDePrueba(clonar())
    const daniela = vista.find((u) => u.id === 'u-daniela')!
    const a = await sv.usuariosAdministrados.actualizar('u-daniela', { rol: 'administrador', accesos: daniela.accesos }, PAOLA)
    expect([a.rol, a.otrosRoles]).toEqual(['administrador', []])
    const b = await sv.usuariosAdministrados.actualizar('u-daniela', { rol: 'colaborador', accesos: daniela.accesos }, PAOLA)
    expect([b.rol, b.otrosRoles]).toEqual(['colaborador', []])
  })

  it('un administrador no puede quitarse a sí mismo el rol de administrador', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.usuariosAdministrados.actualizar('u-paola', { rol: 'colaborador', accesos: ACCESOS_NUEVOS }, PAOLA), 'accion_no_permitida')
    expect((await sv.usuariosAdministrados.obtener('u-paola')).rol).toBe('administrador')
  })

  it('inhabilitar solo cambia el estado y el usuario deja de poder elegirse para entrar; habilitar lo devuelve', async () => {
    const sv = serviciosDePrueba(clonar())
    const antes = await sv.usuariosAdministrados.obtener('u-ruben')
    const inactivo = await sv.usuariosAdministrados.cambiarEstado('u-ruben', false, PAOLA)
    expect(inactivo).toEqual({ ...antes, activo: false })
    expect((await sv.obtenerCatalogos()).usuarios.find((u) => u.id === 'u-ruben')!.activo).toBe(false)
    expect((await sv.usuarios.obtener('u-ruben')).roles).toEqual(['colaborador'])
    await rechaza(sv.usuariosAdministrados.cambiarEstado('u-ruben', false, PAOLA), 'datos_invalidos')

    const activo = await sv.usuariosAdministrados.cambiarEstado('u-ruben', true, ELENA)
    expect(activo.activo).toBe(true)
    // Los datos ya traían algún evento anterior de esta persona: solo importan los dos de ahora.
    const eventos = (await eventosDe(sv, 'u-ruben')).slice(-2)
    expect(eventos.map((e) => [e.accion, e.valorAnterior, e.valorNuevo, e.usuarioId])).toEqual([
      ['Inhabilitó al usuario', 'Activo', 'Inactivo', 'u-paola'],
      ['Habilitó al usuario', 'Inactivo', 'Activo', 'u-elena'],
    ])
  })

  it('no deja inhabilitar el propio usuario', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.usuariosAdministrados.cambiarEstado('u-paola', false, PAOLA), 'accion_no_permitida')
    expect((await sv.usuariosAdministrados.obtener('u-paola')).activo).toBe(true)
  })

  it('cambia las gerencias y los permisos, con exactamente una principal', async () => {
    const sv = serviciosDePrueba(clonar())
    const filas = [
      { ...permisoNuevo('g-fin', false), prestar: true },
      { ...permisoNuevo('g-cont', true), entregar: true },
    ]
    const cambiado = await sv.usuariosAdministrados.actualizarGerencias('u-andrea', filas, PAOLA)
    expect(cambiado).toMatchObject({ gerenciaPrincipal: 'CONT', gerenciaIds: ['g-fin', 'g-cont'] })
    expect(await sv.permisos.obtener('u-andrea:g-cont')).toMatchObject({ principal: true, entregar: true, usuarioId: 'u-andrea' })
    expect((await sv.permisos.obtener('u-andrea:g-fin')).prestar).toBe(true)
    // Los permisos de otros usuarios no se tocan.
    expect((await sv.permisos.obtener('u-oscar:g-mant')).principal).toBe(true)
    expect((await eventosDe(sv, 'u-andrea')).map((e) => e.accion)).toEqual(['Cambió las gerencias del usuario'])

    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', [], PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-fin', true), permisoNuevo('g-cont', true)], PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-no-existe', true)], PAOLA), 'datos_invalidos')
    expect((await sv.usuariosAdministrados.obtener('u-andrea')).gerenciaIds).toEqual(['g-fin', 'g-cont'])
  })

  it('la gerencia de RRHH: solo la agrega un administrador de RRHH', async () => {
    const sv = serviciosDePrueba(clonar())
    const conRrhh = [permisoNuevo('g-fin', true), permisoNuevo('g-rrhh', false)]
    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', conRrhh, PAOLA), 'accion_no_permitida')
    expect((await sv.usuariosAdministrados.obtener('u-andrea')).gerenciaIds).toEqual(['g-fin'])
    await rechaza(
      sv.usuariosAdministrados.crear({ llave: 'NUEVA02', nombre: 'Rosa Lima', gerenciaId: 'g-rrhh', rol: 'colaborador', accesos: ACCESOS_NUEVOS }, PAOLA),
      'accion_no_permitida',
    )
    expect(await lista(sv)).toHaveLength(TOTAL)

    expect((await sv.usuariosAdministrados.actualizarGerencias('u-andrea', conRrhh, ELENA)).gerenciaIds).toEqual(['g-fin', 'g-rrhh'])
    // Quitar la gerencia de RRHH, o dejar a quien ya la tenía, no necesita ser de RRHH.
    expect((await sv.usuariosAdministrados.actualizarGerencias('u-lorena', [permisoNuevo('g-rrhh', true), permisoNuevo('g-fin', false)], PAOLA)).gerenciaIds).toEqual(['g-rrhh', 'g-fin'])
    expect((await sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-fin', true)], PAOLA)).gerenciaIds).toEqual(['g-fin'])
    const nuevoRrhh = await sv.usuariosAdministrados.crear({ llave: 'NUEVA02', nombre: 'Rosa Lima', gerenciaId: 'g-rrhh', rol: 'colaborador', accesos: ACCESOS_NUEVOS }, ELENA)
    expect(nuevoRrhh.gerenciaPrincipal).toBe('RRHH')
  })

  it('los cambios sobreviven a una recarga sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = serviciosDePrueba(clonar(), almacenamiento)
    await sv.usuariosAdministrados.cambiarEstado('u-ruben', false, PAOLA)
    await sv.usuariosAdministrados.crear({ llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'colaborador', accesos: ACCESOS_NUEVOS }, PAOLA)
    const otra = serviciosDePrueba(clonar(), almacenamiento)
    expect((await otra.usuariosAdministrados.obtener('u-ruben')).activo).toBe(false)
    expect(await lista(otra)).toHaveLength(TOTAL + 1)
    expect(JSON.parse(almacenamiento.contenido['archivo-digital.datos']!).tablas).toHaveProperty('usuarios')
  })

  describe('editar todo desde la ventana', () => {
    const base = { llave: 'USR004', nombre: 'Samuel Enrique Garcia Guazace', gerenciaPrincipalId: 'g-ope', rol: 'auxiliar' as const, activo: true }

    it('cambia llave, nombres, gerencia principal, rol y estado de una vez, y deja un evento por cada cosa', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = await sv.usuariosAdministrados.obtener('u-marco')
      const cambiado = await sv.usuariosAdministrados.editar(
        'u-marco',
        { llave: ' nueva04 ', nombre: '  Samuel Rojas ', gerenciaPrincipalId: 'g-fin', rol: 'colaborador', activo: false },
        PAOLA,
      )
      expect(cambiado).toMatchObject({ llave: 'NUEVA04', nombre: 'Samuel Rojas', rol: 'colaborador', activo: false, gerenciaPrincipal: 'FIN' })
      expect(cambiado.gerenciaIds).toContain('g-fin')
      expect(cambiado.accesos).toEqual(antes.accesos)
      // El resto del sistema lo ve: el selector de perfil lee la tabla de usuarios.
      expect((await sv.obtenerCatalogos()).usuarios.find((u) => u.id === 'u-marco')).toMatchObject({ llave: 'NUEVA04', nombre: 'Samuel Rojas', roles: ['colaborador'], activo: false })
      const acciones = (await eventosDe(sv, 'u-marco')).map((e) => e.accion)
      expect(acciones).toEqual(expect.arrayContaining(['Cambió la llave del usuario', 'Cambió los nombres del usuario', 'Cambió el rol del usuario', 'Cambió las gerencias del usuario', 'Inhabilitó al usuario']))
    })

    it('sin cambios no deja eventos de más', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = (await eventosDe(sv, 'u-marco')).length
      await sv.usuariosAdministrados.editar('u-marco', base, PAOLA)
      expect(await eventosDe(sv, 'u-marco')).toHaveLength(antes)
    })

    it('todo o nada: si algo no vale, no se cambia nada', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = await sv.usuariosAdministrados.obtener('u-marco')
      // Una llave que ya tiene otra persona, aunque lo demás sea válido.
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, llave: 'USR001', nombre: 'Otro nombre' }, PAOLA), 'datos_invalidos')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, nombre: '   ' }, PAOLA), 'datos_invalidos')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, gerenciaPrincipalId: 'g-no-existe' }, PAOLA), 'datos_invalidos')
      expect(await sv.usuariosAdministrados.obtener('u-marco')).toEqual(antes)
    })

    it('quedarse con la misma llave no cuenta como repetida', async () => {
      const sv = serviciosDePrueba(clonar())
      await expect(sv.usuariosAdministrados.editar('u-marco', { ...base, nombre: 'Samuel R.' }, PAOLA)).resolves.toMatchObject({ llave: 'USR004', nombre: 'Samuel R.' })
    })

    it('solo el administrador edita, nadie se quita su rol ni se inhabilita a sí mismo, y RRHH solo la agrega quien es de RRHH', async () => {
      const sv = serviciosDePrueba(clonar())
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, nombre: 'X' }, DANIELA), 'accion_no_permitida')
      const paola = await sv.usuariosAdministrados.obtener('u-paola')
      const suyos = { llave: paola.llave, nombre: paola.nombre, gerenciaPrincipalId: paola.gerenciaPrincipalId!, rol: paola.rol, activo: paola.activo }
      await rechaza(sv.usuariosAdministrados.editar('u-paola', { ...suyos, rol: 'colaborador' }, PAOLA), 'accion_no_permitida')
      await rechaza(sv.usuariosAdministrados.editar('u-paola', { ...suyos, activo: false }, PAOLA), 'accion_no_permitida')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, gerenciaPrincipalId: 'g-rrhh' }, PAOLA), 'accion_no_permitida')
      await expect(sv.usuariosAdministrados.editar('u-marco', { ...base, gerenciaPrincipalId: 'g-rrhh' }, ELENA)).resolves.toMatchObject({ gerenciaPrincipal: 'RRHH' })
    })

    it('al cambiar la gerencia principal, las demás gerencias de la persona se conservan, con una sola principal', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = await sv.usuariosAdministrados.obtener('u-daniela')
      const otra = antes.gerenciaIds.find((g) => g !== antes.gerenciaPrincipalId)!
      const despues = await sv.usuariosAdministrados.editar('u-daniela', { llave: antes.llave, nombre: antes.nombre, gerenciaPrincipalId: otra, rol: antes.rol, activo: antes.activo }, PAOLA)
      expect(despues.gerenciaPrincipalId).toBe(otra)
      expect([...despues.gerenciaIds].sort()).toEqual([...antes.gerenciaIds].sort())
      expect((await listarTodo(sv.permisos)).filter((p) => p.usuarioId === 'u-daniela' && p.principal)).toHaveLength(1)
    })

    it('con las gerencias y sus permisos en el mismo paso: se reemplazan todas, con una sola principal, y queda un evento', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = await sv.usuariosAdministrados.obtener('u-marco')
      const filas = [permisoNuevo('g-fin', true), { ...permisoNuevo('g-cont', false), prestar: true, verImagen: true }]
      const despues = await sv.usuariosAdministrados.editar('u-marco', { ...base, gerenciaPrincipalId: 'g-fin', gerencias: filas }, PAOLA)
      expect(despues.gerenciaPrincipalId).toBe('g-fin')
      expect([...despues.gerenciaIds].sort()).toEqual(['g-cont', 'g-fin'])
      expect((await sv.permisos.obtener('u-marco:g-cont')).prestar).toBe(true)
      expect((await eventosDe(sv, 'u-marco')).filter((e) => e.accion === 'Cambió las gerencias del usuario')).toHaveLength(1)
      expect(antes.gerenciaIds).not.toEqual(despues.gerenciaIds)
      // Mandar las mismas gerencias otra vez no cambia nada ni deja eventos.
      const eventos = (await eventosDe(sv, 'u-marco')).length
      await sv.usuariosAdministrados.editar('u-marco', { ...base, gerenciaPrincipalId: 'g-fin', gerencias: filas }, PAOLA)
      expect(await eventosDe(sv, 'u-marco')).toHaveLength(eventos)
    })

    it('las gerencias deben ser válidas: al menos una, una sola principal, y RRHH solo la agrega quien es de RRHH; si falla, no cambia nada', async () => {
      const sv = serviciosDePrueba(clonar())
      const antes = await sv.usuariosAdministrados.obtener('u-marco')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, nombre: 'Cambiado', gerencias: [] }, PAOLA), 'datos_invalidos')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, gerencias: [permisoNuevo('g-fin', true), permisoNuevo('g-ope', true)] }, PAOLA), 'datos_invalidos')
      await rechaza(sv.usuariosAdministrados.editar('u-marco', { ...base, gerencias: [permisoNuevo('g-fin', true), permisoNuevo('g-rrhh', false)] }, PAOLA), 'accion_no_permitida')
      expect(await sv.usuariosAdministrados.obtener('u-marco')).toEqual(antes)
    })
  })
})
