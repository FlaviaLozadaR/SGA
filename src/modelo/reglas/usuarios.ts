import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_ROL, type AccesosDeUsuario, type Gerencia, type Id, type Permiso, type Usuario, type UsuarioAdministrado } from '@/modelo'

/**
 * Reglas de la administración de usuarios (Configuración › Seguridad), en un solo lugar: las consultan la pantalla (para avisar
 * antes) y el repositorio (para rechazar). Decisiones del prototipo, sin confirmar con el cliente.
 */

export const MAXIMO_NOMBRES = 80
export const MAXIMO_LLAVE = 20

/**
 * La gerencia de recursos humanos de ejemplo. Solo un administrador que también pertenezca a ella puede agregarla a un
 * usuario. Es un dato de ejemplo editable: cuando el cliente confirme la regla real, se cambia aquí.
 */
export const GERENCIAS_SOLO_DE_RRHH: readonly Id[] = ['g-rrhh']

export const AVISO_GERENCIA_RRHH =
  'Los administradores que no sean de la gerencia de RH no podrán agregar esa gerencia. Solo los administradores de RH podrán agregar su gerencia a los usuarios.'

/** Los cinco permisos que se dan por gerencia, en el orden de la ventana «Selección de Gerencias». */
export const PERMISOS_POR_GERENCIA = [
  { clave: 'principal', titulo: 'Principal', descripcion: 'Gerencia principal del usuario (solo una).' },
  { clave: 'entregar', titulo: 'Entregar Doc.', descripcion: 'Puede entregar documentos de esa gerencia.' },
  { clave: 'buscar', titulo: 'Buscar Doc.', descripcion: 'Puede buscar documentos de esa gerencia.' },
  { clave: 'verImagen', titulo: 'Ver Imagen', descripcion: 'Puede ver la imagen digitalizada de esos documentos.' },
  { clave: 'prestar', titulo: 'Prestar Doc.', descripcion: 'Puede prestar documentos de esa gerencia.' },
] as const satisfies readonly { clave: Exclude<keyof Permiso, 'usuarioId' | 'gerenciaId'>; titulo: string; descripcion: string }[]
export type ClavePermiso = (typeof PERMISOS_POR_GERENCIA)[number]['clave']
/** Los que se marcan en pantalla. «Entregar» y «Prestar» no controlan nada: entregar lo puede cualquiera y prestar depende del rol. */
export const PERMISOS_VISIBLES = PERMISOS_POR_GERENCIA.filter((p) => p.clave !== 'entregar' && p.clave !== 'prestar')

/** Una fila de la ventana «Selección de Gerencias». */
export type FilaDePermiso = Pick<Permiso, 'gerenciaId' | ClavePermiso>

export const permisoNuevo = (gerenciaId: Id, principal: boolean): FilaDePermiso => ({
  gerenciaId,
  principal,
  entregar: false,
  buscar: true,
  verImagen: true,
  prestar: false,
})

// ---------- Llave y nombres ----------

export const normalizarLlave = (llave: string) => llave.trim().toUpperCase()

export function problemaDeLaLlave(llave: string, usuarios: readonly Pick<UsuarioAdministrado, 'id' | 'llave'>[], excluirId?: Id): string | null {
  const limpia = normalizarLlave(llave)
  if (limpia === '') return 'Escribe la llave del usuario.'
  if (limpia.length < 3) return 'La llave necesita al menos 3 caracteres.'
  if (limpia.length > MAXIMO_LLAVE) return `La llave admite hasta ${MAXIMO_LLAVE} caracteres.`
  if (!/^[A-Z0-9._-]+$/.test(limpia)) return 'La llave solo puede tener letras sin tilde, números, punto, guion y guion bajo.'
  const repetida = usuarios.some((u) => u.id !== excluirId && normalizarLlave(u.llave) === limpia)
  return repetida ? `Ya existe un usuario con la llave «${limpia}».` : null
}

export function problemaDeLosNombres(nombres: string): string | null {
  const limpios = nombres.trim()
  if (limpios === '') return 'Escribe los nombres del usuario.'
  if (limpios.length > MAXIMO_NOMBRES) return `Los nombres admiten hasta ${MAXIMO_NOMBRES} letras.`
  return null
}

// ---------- Gerencias y permisos ----------

/** Las gerencias a las que pertenece una persona (aquellas en las que tiene algún permiso). */
export const gerenciasDe = (usuarioId: Id, permisos: readonly Pick<Permiso, 'usuarioId' | 'gerenciaId'>[]): Id[] =>
  permisos.filter((p) => p.usuarioId === usuarioId).map((p) => p.gerenciaId)

/** Una gerencia restringida solo la agrega un administrador que también pertenezca a ella. */
export const puedeAgregarLaGerencia = (gerenciaId: Id, gerenciasDelAdministrador: readonly Id[]): boolean =>
  !GERENCIAS_SOLO_DE_RRHH.includes(gerenciaId) || gerenciasDelAdministrador.includes(gerenciaId)

export const motivoNoPuedeAgregarLaGerencia = (gerencia: Pick<Gerencia, 'codigo' | 'nombre'>): string =>
  `Solo un administrador de la gerencia ${gerencia.codigo} puede agregar esa gerencia a un usuario.`

/** Qué le falta a la lista de gerencias de un usuario, o `null` si está bien. */
export function problemaDeLasGerenciasDelUsuario(filas: readonly FilaDePermiso[]): string | null {
  if (filas.length === 0) return 'El usuario necesita al menos una gerencia.'
  if (new Set(filas.map((f) => f.gerenciaId)).size !== filas.length) return 'Una gerencia no puede estar dos veces.'
  const principales = filas.filter((f) => f.principal).length
  if (principales === 0) return 'Marca una gerencia como principal.'
  if (principales > 1) return 'Solo una gerencia puede ser la principal.'
  return null
}

/** Marca (o desmarca) un permiso. «Principal» es exclusiva: al marcarla en una gerencia se desmarca en las demás. */
export function conPermiso(filas: readonly FilaDePermiso[], gerenciaId: Id, clave: ClavePermiso, valor: boolean): FilaDePermiso[] {
  return filas.map((f) => {
    if (f.gerenciaId === gerenciaId) return { ...f, [clave]: valor }
    return clave === 'principal' && valor ? { ...f, principal: false } : f
  })
}

// ---------- Accesos y estado ----------

export const ACCESOS_NUEVOS: AccesosDeUsuario = { archivoCentral: false, archivoIntermedio: 'ninguno', custodiaExterna: false, di: false, dii: false }

export const ETIQUETA_ARCHIVO_INTERMEDIO: Record<AccesosDeUsuario['archivoIntermedio'], string> = { ninguno: '-', doc_prestado: 'DOC. PRESTADO' }

export const resumenDeAccesos = (a: AccesosDeUsuario): string =>
  `AC ${a.archivoCentral ? 'sí' : 'no'} · AI ${ETIQUETA_ARCHIVO_INTERMEDIO[a.archivoIntermedio]} · CE ${a.custodiaExterna ? 'sí' : 'no'} · DI ${a.di ? 'sí' : 'no'} · DII ${a.dii ? 'sí' : 'no'}`

export const etiquetaDeEstado = (activo: boolean) => (activo ? 'Activo' : 'Inactivo')

export const confirmacionDeEstado = (activo: boolean, usuario: Pick<UsuarioAdministrado, 'llave'>): string =>
  activo ? `¿Está seguro que desea desactivar al usuario '${usuario.llave}'?` : `¿Está seguro que desea activar al usuario '${usuario.llave}'?`

/** Por qué no se puede inhabilitar a este usuario, o `null` si se puede. Nadie se inhabilita a sí mismo: se quedaría sin acceso. */
export function motivoNoSePuedeInhabilitar(usuario: Pick<UsuarioAdministrado, 'id'>, actorId: Id): string | null {
  return usuario.id === actorId ? 'No puedes inhabilitar tu propio usuario.' : null
}

// ---------- La vista de la tabla ----------

/** Une cada usuario con su rol principal y su gerencia principal. */
export function vistaDeUsuarios(usuarios: readonly Usuario[], permisos: readonly Permiso[], gerencias: readonly Gerencia[]): UsuarioAdministrado[] {
  return usuarios.map((u) => {
    const suyos = permisos.filter((p) => p.usuarioId === u.id)
    const principal = suyos.find((p) => p.principal) ?? null
    return {
      id: u.id,
      llave: u.llave,
      nombre: u.nombre,
      activo: u.activo,
      rol: u.roles[0] ?? 'colaborador',
      otrosRoles: u.roles.slice(1),
      gerenciaPrincipalId: principal?.gerenciaId ?? null,
      gerenciaPrincipal: principal ? (gerencias.find((g) => g.id === principal.gerenciaId)?.codigo ?? principal.gerenciaId) : '',
      gerenciaIds: suyos.map((p) => p.gerenciaId),
      accesos: { ...u.accesos },
      auxiliaresIds: [...(u.auxiliaresIds ?? [])],
      puedeReemplazar: usuarios.some((c) => c.roles.includes('colaborador') && (c.auxiliaresIds ?? []).includes(u.id)),
      reemplazaAhora: u.reemplazoDeAsignacion === true,
    }
  })
}

// ---------- La tabla: búsqueda, filtro, orden y páginas ----------

export const COLUMNAS_ORDENABLES_USUARIOS = ['llave', 'nombre', 'gerenciaPrincipal', 'estado', 'rol', 'ac', 'ai', 'ce', 'di', 'dii'] as const
export type ColumnaUsuarios = (typeof COLUMNAS_ORDENABLES_USUARIOS)[number]

/** Los grupos de rol de arriba de la lista: todos, el equipo de archivo (Administrador, Supervisor y Auxiliar) y cada rol. */
export const GRUPOS_DE_ROL = [
  { id: 'todos', etiqueta: 'Todos', roles: null },
  { id: 'equipo', etiqueta: 'Equipo Archivo', roles: ['administrador', 'colaborador', 'auxiliar'] },
  { id: 'administrador', etiqueta: 'Administrador', roles: ['administrador'] },
  { id: 'colaborador', etiqueta: 'Supervisor', roles: ['colaborador'] },
  { id: 'auxiliar', etiqueta: 'Auxiliar', roles: ['auxiliar'] },
  { id: 'gestor', etiqueta: 'Gestor', roles: ['gestor'] },
  { id: 'usuario', etiqueta: 'Usuario', roles: ['usuario'] },
] as const
export type GrupoDeRol = (typeof GRUPOS_DE_ROL)[number]['id']

/** ¿La persona tiene alguno de los roles del grupo (el principal o uno adicional)? */
export function estaEnElGrupoDeRol(usuario: Pick<UsuarioAdministrado, 'rol' | 'otrosRoles'>, grupo: GrupoDeRol): boolean {
  const roles = GRUPOS_DE_ROL.find((g) => g.id === grupo)?.roles
  return roles === null || roles === undefined ? true : [usuario.rol, ...usuario.otrosRoles].some((r) => (roles as readonly string[]).includes(r))
}

/** Cuántas personas hay en cada grupo de rol. Una persona con dos roles cuenta en cada uno, y una sola vez en el equipo. */
export function contarPorGrupoDeRol(usuarios: readonly UsuarioAdministrado[]): Record<GrupoDeRol, number> {
  return Object.fromEntries(GRUPOS_DE_ROL.map((g) => [g.id, usuarios.filter((u) => estaEnElGrupoDeRol(u, g.id)).length])) as Record<GrupoDeRol, number>
}

export interface ConsultaDeUsuarios {
  /** Solo las personas de este grupo de rol; sin él, todas. */
  grupoDeRol?: GrupoDeRol
  /** Se busca en la llave y en los nombres, sin tildes ni mayúsculas. */
  texto?: string
  /** Una gerencia (cualquiera de las del usuario), o vacío para todas. */
  gerenciaId?: Id
  orden?: { columna: ColumnaUsuarios; direccion: 'asc' | 'desc' }
  /** Desde 1. */
  pagina?: number
  porPagina?: number
}

export interface ResultadoDeUsuarios {
  filas: UsuarioAdministrado[]
  total: number
  pagina: number
  totalPaginas: number
  desde: number
  hasta: number
}

function valorDeOrden(u: UsuarioAdministrado, columna: ColumnaUsuarios): string | number {
  switch (columna) {
    case 'llave':
      return normalizarTexto(u.llave)
    case 'nombre':
      return normalizarTexto(u.nombre)
    case 'gerenciaPrincipal':
      return normalizarTexto(u.gerenciaPrincipal)
    case 'estado':
      return u.activo ? 0 : 1
    case 'rol':
      return normalizarTexto(ETIQUETAS_ROL[u.rol])
    case 'ac':
      return u.accesos.archivoCentral ? 0 : 1
    case 'ai':
      return u.accesos.archivoIntermedio === 'doc_prestado' ? 0 : 1
    case 'ce':
      return u.accesos.custodiaExterna ? 0 : 1
    case 'di':
      return u.accesos.di ? 0 : 1
    case 'dii':
      return u.accesos.dii ? 0 : 1
  }
}

export function consultarUsuarios(usuarios: readonly UsuarioAdministrado[], consulta: ConsultaDeUsuarios = {}, opcionesPorPagina = 10): ResultadoDeUsuarios {
  const texto = normalizarTexto(consulta.texto ?? '')
  const filtrados = usuarios.filter(
    (u) =>
      (!consulta.grupoDeRol || estaEnElGrupoDeRol(u, consulta.grupoDeRol)) &&
      (!consulta.gerenciaId || u.gerenciaIds.includes(consulta.gerenciaId)) &&
      (texto === '' || normalizarTexto(u.llave).includes(texto) || normalizarTexto(u.nombre).includes(texto)),
  )
  const { columna, direccion } = consulta.orden ?? { columna: 'llave' as const, direccion: 'asc' as const }
  const signo = direccion === 'asc' ? 1 : -1
  const ordenados = [...filtrados].sort((a, b) => {
    const [x, y] = [valorDeOrden(a, columna), valorDeOrden(b, columna)]
    if (x !== y) return (x < y ? -1 : 1) * signo
    // Si empatan, siempre por llave: el orden no salta entre una consulta y otra.
    return normalizarTexto(a.llave).localeCompare(normalizarTexto(b.llave))
  })

  const porPagina = Math.max(1, consulta.porPagina ?? opcionesPorPagina)
  const totalPaginas = Math.max(1, Math.ceil(ordenados.length / porPagina))
  const pagina = Math.min(Math.max(1, consulta.pagina ?? 1), totalPaginas)
  const inicio = (pagina - 1) * porPagina
  const filas = ordenados.slice(inicio, inicio + porPagina)
  return { filas, total: ordenados.length, pagina, totalPaginas, desde: filas.length === 0 ? 0 : inicio + 1, hasta: inicio + filas.length }
}
