import { describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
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
} from './usuarios'

const PAOLA: Actor = { usuarioId: 'u-paola', rol: 'administrador' } // administradora de PEB
const ELENA: Actor = { usuarioId: 'u-elena', rol: 'administrador' } // administradora de RRHH
const DANIELA: Actor = { usuarioId: 'u-daniela', rol: 'produccion' }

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
  it('hay unos 30, ficticios, con llave única y repartidos en varias gerencias, roles y estados', () => {
    expect(originales.usuarios).toHaveLength(30)
    expect(new Set(originales.usuarios.map((u) => u.llave)).size).toBe(30)
    expect(new Set(vista.map((u) => u.gerenciaPrincipalId)).size).toBeGreaterThanOrEqual(6)
    expect(new Set(originales.usuarios.map((u) => u.roles[0])).size).toBe(ROLES.length)
    expect(originales.usuarios.some((u) => u.activo)).toBe(true)
    expect(originales.usuarios.some((u) => !u.activo)).toBe(true)
    expect(originales.usuarios.some((u) => u.accesos.archivoIntermedio === 'doc_prestado')).toBe(true)
  })

  it('conserva a los usuarios de la demo con su mismo id, para no romper el cambio de perfil', () => {
    for (const id of ['u-lucia', 'u-hernan', 'u-daniela', 'u-marco', 'u-ruben', 'u-silvia', 'u-andrea', 'u-oscar', 'u-paola', 'u-julio']) {
      expect(originales.usuarios.some((u) => u.id === id), id).toBe(true)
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
    expect(daniela).toMatchObject({ llave: 'USR003', rol: 'produccion', otrosRoles: ['digitalizacion'], gerenciaPrincipal: 'CORP', activo: false })
    expect(daniela.gerenciaIds).toEqual(['g-corp', 'g-ope'])
    expect(vista.find((u) => u.id === 'u-julio')!.activo).toBe(false)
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
  it('pagina de a 10 y cuenta bien el rango', () => {
    const p1 = consultarUsuarios(vista, { porPagina: 10 })
    expect([p1.filas.length, p1.total, p1.totalPaginas, p1.desde, p1.hasta]).toEqual([10, 30, 3, 1, 10])
    const p3 = consultarUsuarios(vista, { porPagina: 10, pagina: 3 })
    expect([p3.desde, p3.hasta]).toEqual([21, 30])
    expect(consultarUsuarios(vista, { porPagina: 10, pagina: 99 }).pagina).toBe(3)
  })

  it('busca por llave o por nombre, sin tildes ni mayúsculas', () => {
    expect(consultarUsuarios(vista, { texto: 'usr004' }).filas.map((u) => u.id)).toEqual(['u-marco'])
    expect(consultarUsuarios(vista, { texto: 'nunez' }).filas.map((u) => u.id)).toEqual(['u-valeria'])
    expect(consultarUsuarios(vista, { texto: 'zzzz' }).total).toBe(0)
  })

  it('filtra por gerencia: sirve cualquiera de las gerencias del usuario', () => {
    const ope = consultarUsuarios(vista, { gerenciaId: 'g-ope', porPagina: 100 }).filas.map((u) => u.id)
    expect(ope).toEqual(expect.arrayContaining(['u-daniela', 'u-marco', 'u-tomas']))
    expect(ope).not.toContain('u-andrea')
  })

  it('ordena por cada columna y, si empatan, por llave', () => {
    const llaves = (columna: ColumnaUsuarios, direccion: 'asc' | 'desc' = 'asc') =>
      consultarUsuarios(vista, { orden: { columna, direccion }, porPagina: 100 }).filas.map((u) => u.llave)
    expect(llaves('llave')[0]).toBe('USR001')
    expect(llaves('llave', 'desc')[0]).toBe('USR030')
    const porEstado = consultarUsuarios(vista, { orden: { columna: 'estado', direccion: 'asc' }, porPagina: 100 }).filas
    expect(porEstado[0]!.activo).toBe(true)
    expect(porEstado.at(-1)!.activo).toBe(false)
    const porAc = consultarUsuarios(vista, { orden: { columna: 'ac', direccion: 'asc' }, porPagina: 100 }).filas
    expect(porAc[0]!.accesos.archivoCentral).toBe(true)
    for (const columna of ['nombre', 'gerenciaPrincipal', 'rol', 'ai', 'ce', 'di', 'dii'] as const) {
      expect(consultarUsuarios(vista, { orden: { columna, direccion: 'desc' }, porPagina: 100 }).total, columna).toBe(30)
    }
  })
})

describe('el servicio de usuarios', () => {
  const lista = (sv: ReturnType<typeof serviciosDePrueba>) => listarTodo(sv.usuariosAdministrados)
  const eventosDe = async (sv: ReturnType<typeof serviciosDePrueba>, id: string) =>
    (await listarTodo(sv.historial)).filter((e) => e.entidad === 'usuario' && e.entidadId === id)

  it('solo el administrador cambia algo', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.usuariosAdministrados.crear({ llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'usuario_final', accesos: ACCESOS_NUEVOS }, DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'calidad', accesos: ACCESOS_NUEVOS }, DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-fin', true)], DANIELA), 'accion_no_permitida')
    await rechaza(sv.usuariosAdministrados.cambiarEstado('u-andrea', false, DANIELA), 'accion_no_permitida')
    expect(await lista(sv)).toHaveLength(30)
  })

  it('agrega un usuario activo con su gerencia principal y deja el evento en la bitácora', async () => {
    const dato = clonar()
    const sv = serviciosDePrueba(dato)
    const nuevo = await sv.usuariosAdministrados.crear(
      { llave: ' nueva01 ', nombre: '  Ana Pérez ', gerenciaId: 'g-fin', rol: 'calidad', accesos: { ...ACCESOS_NUEVOS, archivoCentral: true } },
      PAOLA,
    )
    expect(nuevo).toMatchObject({ id: 'u-nueva01', llave: 'NUEVA01', nombre: 'Ana Pérez', activo: true, rol: 'calidad', gerenciaPrincipal: 'FIN', gerenciaIds: ['g-fin'] })
    expect(nuevo.accesos.archivoCentral).toBe(true)
    expect(await lista(sv)).toHaveLength(31)
    // El resto del sistema lo ve: el selector de perfil y los permisos leen las mismas tablas.
    expect((await sv.obtenerCatalogos()).usuarios.find((u) => u.id === 'u-nueva01')).toMatchObject({ roles: ['calidad'], activo: true })
    expect((await sv.permisos.obtener('u-nueva01:g-fin')).principal).toBe(true)
    expect((await eventosDe(sv, 'u-nueva01')).map((e) => [e.accion, e.usuarioId])).toEqual([['Creó el usuario', 'u-paola']])
  })

  it('rechaza una llave repetida, nombres vacíos, un rol o una gerencia que no existen', async () => {
    const sv = serviciosDePrueba(clonar())
    const base = { llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'usuario_final' as const, accesos: ACCESOS_NUEVOS }
    await rechaza(sv.usuariosAdministrados.crear({ ...base, llave: 'usr004' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, llave: '' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, nombre: ' ' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, gerenciaId: 'g-no-existe' }, PAOLA), 'datos_invalidos')
    await rechaza(sv.usuariosAdministrados.crear({ ...base, rol: 'jefe' as never }, PAOLA), 'datos_invalidos')
    expect(await lista(sv)).toHaveLength(30)
  })

  it('edita el rol y los accesos; la llave, los nombres y la gerencia no cambian', async () => {
    const sv = serviciosDePrueba(clonar())
    const accesos = { archivoCentral: true, archivoIntermedio: 'doc_prestado' as const, custodiaExterna: true, di: false, dii: true }
    const cambiado = await sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'calidad', accesos }, PAOLA)
    expect(cambiado).toMatchObject({ llave: 'USR007', nombre: 'Juan Carlos', gerenciaPrincipal: 'FIN', rol: 'calidad', accesos })
    expect((await eventosDe(sv, 'u-andrea')).map((e) => e.accion)).toEqual(['Cambió el rol del usuario', 'Cambió los accesos del usuario'])
    // Sin cambios no hay eventos de más.
    await sv.usuariosAdministrados.actualizar('u-andrea', { rol: 'calidad', accesos }, PAOLA)
    expect(await eventosDe(sv, 'u-andrea')).toHaveLength(2)
  })

  it('al cambiar el rol principal se conservan los otros roles de la persona', async () => {
    const sv = serviciosDePrueba(clonar())
    const daniela = vista.find((u) => u.id === 'u-daniela')!
    const a = await sv.usuariosAdministrados.actualizar('u-daniela', { rol: 'calidad', accesos: daniela.accesos }, PAOLA)
    expect([a.rol, a.otrosRoles]).toEqual(['calidad', ['digitalizacion']])
    const b = await sv.usuariosAdministrados.actualizar('u-daniela', { rol: 'digitalizacion', accesos: daniela.accesos }, PAOLA)
    expect([b.rol, b.otrosRoles]).toEqual(['digitalizacion', []])
  })

  it('un administrador no puede quitarse a sí mismo el rol de administrador', async () => {
    const sv = serviciosDePrueba(clonar())
    await rechaza(sv.usuariosAdministrados.actualizar('u-paola', { rol: 'calidad', accesos: ACCESOS_NUEVOS }, PAOLA), 'accion_no_permitida')
    expect((await sv.usuariosAdministrados.obtener('u-paola')).rol).toBe('administrador')
  })

  it('inhabilitar solo cambia el estado y el usuario deja de poder elegirse para entrar; habilitar lo devuelve', async () => {
    const sv = serviciosDePrueba(clonar())
    const antes = await sv.usuariosAdministrados.obtener('u-andrea')
    const inactivo = await sv.usuariosAdministrados.cambiarEstado('u-andrea', false, PAOLA)
    expect(inactivo).toEqual({ ...antes, activo: false })
    expect((await sv.obtenerCatalogos()).usuarios.find((u) => u.id === 'u-andrea')!.activo).toBe(false)
    expect((await sv.usuarios.obtener('u-andrea')).roles).toEqual(['usuario_final'])
    await rechaza(sv.usuariosAdministrados.cambiarEstado('u-andrea', false, PAOLA), 'datos_invalidos')

    const activo = await sv.usuariosAdministrados.cambiarEstado('u-andrea', true, ELENA)
    expect(activo.activo).toBe(true)
    const eventos = await eventosDe(sv, 'u-andrea')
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
      sv.usuariosAdministrados.crear({ llave: 'NUEVA02', nombre: 'Rosa Lima', gerenciaId: 'g-rrhh', rol: 'usuario_final', accesos: ACCESOS_NUEVOS }, PAOLA),
      'accion_no_permitida',
    )
    expect(await lista(sv)).toHaveLength(30)

    expect((await sv.usuariosAdministrados.actualizarGerencias('u-andrea', conRrhh, ELENA)).gerenciaIds).toEqual(['g-fin', 'g-rrhh'])
    // Quitar la gerencia de RRHH, o dejar a quien ya la tenía, no necesita ser de RRHH.
    expect((await sv.usuariosAdministrados.actualizarGerencias('u-lorena', [permisoNuevo('g-rrhh', true), permisoNuevo('g-fin', false)], PAOLA)).gerenciaIds).toEqual(['g-rrhh', 'g-fin'])
    expect((await sv.usuariosAdministrados.actualizarGerencias('u-andrea', [permisoNuevo('g-fin', true)], PAOLA)).gerenciaIds).toEqual(['g-fin'])
    const nuevoRrhh = await sv.usuariosAdministrados.crear({ llave: 'NUEVA02', nombre: 'Rosa Lima', gerenciaId: 'g-rrhh', rol: 'usuario_final', accesos: ACCESOS_NUEVOS }, ELENA)
    expect(nuevoRrhh.gerenciaPrincipal).toBe('RRHH')
  })

  it('los cambios sobreviven a una recarga sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = serviciosDePrueba(clonar(), almacenamiento)
    await sv.usuariosAdministrados.cambiarEstado('u-andrea', false, PAOLA)
    await sv.usuariosAdministrados.crear({ llave: 'NUEVA01', nombre: 'Ana Pérez', gerenciaId: 'g-fin', rol: 'usuario_final', accesos: ACCESOS_NUEVOS }, PAOLA)
    const otra = serviciosDePrueba(clonar(), almacenamiento)
    expect((await otra.usuariosAdministrados.obtener('u-andrea')).activo).toBe(false)
    expect(await lista(otra)).toHaveLength(31)
    expect(JSON.parse(almacenamiento.contenido['archivo-digital.datos']!).tablas).toHaveProperty('usuarios')
  })
})
