import { slug } from '@/datos/catalogo'
import { ETIQUETAS_ROL, ROLES, type Actor, type Id, type Permiso, type Usuario, type UsuarioAdministrado } from '@/modelo'
import {
  gerenciasDe,
  motivoNoPuedeAgregarLaGerencia,
  motivoNoSePuedeInhabilitar,
  normalizarLlave,
  permisoNuevo,
  problemaDeLaLlave,
  problemaDeLasGerenciasDelUsuario,
  problemaDeLosNombres,
  puedeAgregarLaGerencia,
  resumenDeAccesos,
  vistaDeUsuarios,
} from '@/modulos/administracion/usuarios'
import { conGerenciasAdicionales, gerenciasAdicionales } from '@/modulos/administracion/visualizacion'
import type { DatosDeUsuarioEditado, DatosDeUsuarioNuevo, PermisoDeGerencia, RepositorioUsuariosAdministrados } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const SOLO_ADMINISTRADOR = 'Solo el administrador cambia los usuarios.'
const TABLAS = ['usuarios', 'permisos', 'historial'] as const

/**
 * Usuarios de Configuración › Seguridad. Escribe en las mismas tablas que lee el resto del sistema (`usuarios` y `permisos`):
 * por eso un usuario inhabilitado deja de aparecer en el selector de perfil de la demo. Nunca se borra a nadie.
 */
export function crearRepositorioUsuariosAdministrados(almacen: Almacen, ahora: () => string): RepositorioUsuariosAdministrados {
  const auditor = crearAuditor(almacen, ahora)
  const vista = () => vistaDeUsuarios(almacen.datos.usuarios, almacen.datos.permisos, almacen.datos.gerencias)
  const base = crearRepositorio(vista, 'el usuario')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida(SOLO_ADMINISTRADOR)
  }
  const usuarioDe = (id: Id): UsuarioAdministrado => {
    const usuario = vista().find((u) => u.id === id)
    if (!usuario) throw noEncontrado('El usuario no existe.')
    return usuario
  }
  const crudoDe = (id: Id): Usuario => almacen.datos.usuarios.find((u) => u.id === id) as Usuario
  const guardarUsuario = (usuario: Usuario) => {
    almacen.datos.usuarios = almacen.datos.usuarios.map((u) => (u.id === usuario.id ? usuario : u))
  }
  const codigos = (ids: readonly Id[]) => ids.map((g) => almacen.datos.gerencias.find((x) => x.id === g)?.codigo ?? g).join(', ')
  const gerenciaDe = (id: Id) => {
    const gerencia = almacen.datos.gerencias.find((g) => g.id === id)
    if (!gerencia) throw datosInvalidos('Elige una gerencia de la lista.')
    return gerencia
  }
  const exigirRol = (rol: string) => {
    if (!(ROLES as readonly string[]).includes(rol)) throw datosInvalidos('Elige un rol de la lista.')
  }
  /** Solo un administrador de la propia gerencia (por ejemplo RH) agrega esa gerencia a un usuario. */
  const exigirPermisoParaAgregar = (gerenciaId: Id, actor: Actor) => {
    if (!puedeAgregarLaGerencia(gerenciaId, gerenciasDe(actor.usuarioId, almacen.datos.permisos))) {
      throw accionNoPermitida(motivoNoPuedeAgregarLaGerencia(gerenciaDe(gerenciaId)))
    }
  }

  return {
    ...base,

    crear(datos: DatosDeUsuarioNuevo, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const problemaLlave = problemaDeLaLlave(datos.llave, vista())
          if (problemaLlave) throw datosInvalidos(problemaLlave)
          const problemaNombres = problemaDeLosNombres(datos.nombre)
          if (problemaNombres) throw datosInvalidos(problemaNombres)
          exigirRol(datos.rol)
          const gerencia = gerenciaDe(datos.gerenciaId)
          exigirPermisoParaAgregar(gerencia.id, actor)

          const llave = normalizarLlave(datos.llave)
          const existentes = new Set(almacen.datos.usuarios.map((u) => u.id))
          const raiz = `u-${slug(llave) || 'nuevo'}`
          let id = raiz
          for (let n = 2; existentes.has(id); n += 1) id = `${raiz}-${n}`

          const usuario: Usuario = {
            id,
            llave,
            nombre: datos.nombre.trim(),
            area: gerencia.nombre,
            roles: [datos.rol],
            activo: true,
            accesos: { ...datos.accesos },
          }
          almacen.datos.usuarios = [...almacen.datos.usuarios, usuario]
          almacen.datos.permisos = [...almacen.datos.permisos, { usuarioId: id, ...permisoNuevo(gerencia.id, true) }]
          auditor('usuario', id, actor, {
            accion: 'Creó el usuario',
            valorAnterior: null,
            valorNuevo: `${llave} · ${ETIQUETAS_ROL[datos.rol]} · ${gerencia.codigo}`,
          })
          return usuarioDe(id)
        }),
      )
    },

    actualizar(id, cambios, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = usuarioDe(id)
          exigirRol(cambios.rol)
          if (id === actor.usuarioId && cambios.rol !== antes.rol && antes.rol === 'administrador') {
            throw accionNoPermitida('No puedes quitarte tu propio rol de administrador.')
          }
          const crudo = crudoDe(id)
          // El rol principal es el primero; los demás roles de la persona (si tiene) se conservan.
          const roles = [cambios.rol, ...crudo.roles.slice(1).filter((r) => r !== cambios.rol)]
          guardarUsuario({ ...crudo, roles, accesos: { ...cambios.accesos } })
          if (antes.rol !== cambios.rol) {
            auditor('usuario', id, actor, { accion: 'Cambió el rol del usuario', valorAnterior: ETIQUETAS_ROL[antes.rol], valorNuevo: ETIQUETAS_ROL[cambios.rol] })
          }
          if (resumenDeAccesos(antes.accesos) !== resumenDeAccesos(cambios.accesos)) {
            auditor('usuario', id, actor, {
              accion: 'Cambió los accesos del usuario',
              valorAnterior: resumenDeAccesos(antes.accesos),
              valorNuevo: resumenDeAccesos(cambios.accesos),
            })
          }
          return usuarioDe(id)
        }),
      )
    },

    editar(id, datos: DatosDeUsuarioEditado, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = usuarioDe(id)
          const crudo = crudoDe(id)
          const llave = normalizarLlave(datos.llave)
          const nombre = datos.nombre.trim()
          const cambiaLlave = llave !== antes.llave
          const cambiaNombre = nombre !== antes.nombre
          const cambiaRol = datos.rol !== antes.rol
          const filasNuevas = datos.gerencias ?? null
          const principalNueva = filasNuevas ? filasNuevas.find((f) => f.principal)?.gerenciaId : datos.gerenciaPrincipalId
          const claveDe = (f: PermisoDeGerencia) => [f.gerenciaId, f.principal, f.entregar, f.buscar, f.verImagen, f.prestar].join('|')
          const filasActuales = almacen.datos.permisos.filter((p) => p.usuarioId === id)
          const cambiaGerencia = filasNuevas
            ? [...filasNuevas].map(claveDe).sort().join(',') !== [...filasActuales].map(claveDe).sort().join(',')
            : datos.gerenciaPrincipalId !== antes.gerenciaPrincipalId
          const cambiaEstado = datos.activo !== antes.activo
          // Solo un Supervisor tiene Auxiliares; si deja de serlo, se vacía su lista.
          const auxiliaresAntes = crudo.auxiliaresIds ?? []
          const auxiliares = datos.rol === 'colaborador' ? [...new Set(datos.auxiliaresIds ?? auxiliaresAntes)] : []
          const cambiaAuxiliares = [...auxiliares].sort().join(',') !== [...auxiliaresAntes].sort().join(',')

          // Se revisa todo antes de tocar nada: o se aplica todo o no se aplica nada.
          if (cambiaLlave) {
            const problema = problemaDeLaLlave(datos.llave, vista(), id)
            if (problema) throw datosInvalidos(problema)
          }
          const problemaNombres = problemaDeLosNombres(datos.nombre)
          if (problemaNombres) throw datosInvalidos(problemaNombres)
          exigirRol(datos.rol)
          if (cambiaRol && id === actor.usuarioId && antes.rol === 'administrador') throw accionNoPermitida('No puedes quitarte tu propio rol de administrador.')
          for (const aid of auxiliares) {
            const aux = almacen.datos.usuarios.find((x) => x.id === aid)
            if (!aux || !aux.roles.includes('auxiliar') || aid === id) throw datosInvalidos('Los auxiliares del Supervisor deben ser usuarios con rol Auxiliar.')
            if (!auxiliaresAntes.includes(aid) && !aux.activo) throw datosInvalidos(`${aux.nombre} está inhabilitado y no puede ser auxiliar.`)
          }
          if (filasNuevas) {
            const problema = problemaDeLasGerenciasDelUsuario(filasNuevas)
            if (problema) throw datosInvalidos(problema)
            for (const fila of filasNuevas) {
              gerenciaDe(fila.gerenciaId)
              if (!antes.gerenciaIds.includes(fila.gerenciaId)) exigirPermisoParaAgregar(fila.gerenciaId, actor)
            }
          }
          const gerencia = gerenciaDe(principalNueva ?? datos.gerenciaPrincipalId)
          if (!filasNuevas && cambiaGerencia && !antes.gerenciaIds.includes(gerencia.id)) exigirPermisoParaAgregar(gerencia.id, actor)
          if (cambiaEstado && !datos.activo) {
            const motivo = motivoNoSePuedeInhabilitar(antes, actor.usuarioId)
            if (motivo) throw accionNoPermitida(motivo)
          }

          const roles = [datos.rol, ...crudo.roles.slice(1).filter((r) => r !== datos.rol)]
          guardarUsuario({ ...crudo, llave, nombre, roles, activo: datos.activo, auxiliaresIds: auxiliares, ...(cambiaGerencia ? { area: gerencia.nombre } : {}) })
          // Quien ya no está en la lista de ningún Supervisor (o está inhabilitado) deja de reemplazar.
          const autorizados = new Set(almacen.datos.usuarios.filter((c) => c.activo && c.roles.includes('colaborador')).flatMap((c) => c.auxiliaresIds ?? []))
          almacen.datos.usuarios = almacen.datos.usuarios.map((u) =>
            u.reemplazoDeAsignacion === true && !(u.activo && u.roles.includes('auxiliar') && autorizados.has(u.id)) ? { ...u, reemplazoDeAsignacion: false } : u,
          )
          if (cambiaGerencia) {
            const suyas: Permiso[] = filasNuevas
              ? filasNuevas.map((f) => ({ ...f, usuarioId: id }))
              : (() => {
                  const actuales = almacen.datos.permisos.filter((p) => p.usuarioId === id).map((p) => ({ ...p, principal: p.gerenciaId === gerencia.id }))
                  if (!actuales.some((p) => p.gerenciaId === gerencia.id)) actuales.push({ usuarioId: id, ...permisoNuevo(gerencia.id, true) })
                  return actuales
                })()
            almacen.datos.permisos = [...almacen.datos.permisos.filter((p) => p.usuarioId !== id), ...suyas]
          }
          if (cambiaLlave) auditor('usuario', id, actor, { accion: 'Cambió la llave del usuario', valorAnterior: antes.llave, valorNuevo: llave })
          if (cambiaNombre) auditor('usuario', id, actor, { accion: 'Cambió los nombres del usuario', valorAnterior: antes.nombre, valorNuevo: nombre })
          if (cambiaRol) auditor('usuario', id, actor, { accion: 'Cambió el rol del usuario', valorAnterior: ETIQUETAS_ROL[antes.rol], valorNuevo: ETIQUETAS_ROL[datos.rol] })
          if (cambiaGerencia) {
            const despues = usuarioDe(id)
            auditor('usuario', id, actor, {
              accion: 'Cambió las gerencias del usuario',
              valorAnterior: `${codigos(antes.gerenciaIds)} (principal ${antes.gerenciaPrincipal || 'ninguna'})`,
              valorNuevo: `${codigos(despues.gerenciaIds)} (principal ${despues.gerenciaPrincipal})`,
            })
          }
          if (cambiaAuxiliares) {
            const nombres = (ids: readonly Id[]) => ids.map((x) => almacen.datos.usuarios.find((u) => u.id === x)?.nombre ?? x).join(', ') || 'Ninguno'
            auditor('usuario', id, actor, { accion: 'Cambió los auxiliares del Supervisor', valorAnterior: nombres(auxiliaresAntes), valorNuevo: nombres(auxiliares) })
          }
          if (cambiaEstado) {
            auditor('usuario', id, actor, {
              accion: datos.activo ? 'Habilitó al usuario' : 'Inhabilitó al usuario',
              valorAnterior: datos.activo ? 'Inactivo' : 'Activo',
              valorNuevo: datos.activo ? 'Activo' : 'Inactivo',
            })
          }
          return usuarioDe(id)
        }),
      )
    },

    actualizarGerencias(id, filas: readonly PermisoDeGerencia[], actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = usuarioDe(id)
          const problema = problemaDeLasGerenciasDelUsuario(filas)
          if (problema) throw datosInvalidos(problema)
          for (const fila of filas) gerenciaDe(fila.gerenciaId)
          // La regla solo aplica a las gerencias que el usuario no tenía: quitar o dejar una no necesita permiso especial.
          for (const fila of filas) if (!antes.gerenciaIds.includes(fila.gerenciaId)) exigirPermisoParaAgregar(fila.gerenciaId, actor)

          const suyas: Permiso[] = filas.map((f) => ({ ...f, usuarioId: id }))
          almacen.datos.permisos = [...almacen.datos.permisos.filter((p) => p.usuarioId !== id), ...suyas]
          const despues = usuarioDe(id)
          auditor('usuario', id, actor, {
            accion: 'Cambió las gerencias del usuario',
            valorAnterior: `${codigos(antes.gerenciaIds)} (principal ${antes.gerenciaPrincipal || 'ninguna'})`,
            valorNuevo: `${codigos(despues.gerenciaIds)} (principal ${despues.gerenciaPrincipal})`,
          })
          return despues
        }),
      )
    },

    cambiarVisualizacion(id, adicionales: readonly Id[], actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = usuarioDe(id)
          const actuales = almacen.datos.permisos.filter((p) => p.usuarioId === id)
          const previas = gerenciasAdicionales(actuales)
          // La principal ya está incluida: no cuenta como adicional.
          const nuevas = [...new Set(adicionales)].filter((g) => g !== antes.gerenciaPrincipalId)
          for (const gerenciaId of nuevas) {
            gerenciaDe(gerenciaId)
            if (!previas.includes(gerenciaId)) exigirPermisoParaAgregar(gerenciaId, actor)
          }
          if ([...previas].sort().join(',') === [...nuevas].sort().join(',')) return antes
          const suyas: Permiso[] = conGerenciasAdicionales(actuales, nuevas).map((f) => ({ ...f, usuarioId: id }))
          almacen.datos.permisos = [...almacen.datos.permisos.filter((p) => p.usuarioId !== id), ...suyas]
          auditor('usuario', id, actor, {
            accion: 'Cambió los permisos de visualización',
            valorAnterior: codigos(previas) || 'Ninguna gerencia adicional',
            valorNuevo: codigos(nuevas) || 'Ninguna gerencia adicional',
          })
          return usuarioDe(id)
        }),
      )
    },

    cambiarEstado(id, activo, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = usuarioDe(id)
          if (antes.activo === activo) throw datosInvalidos(activo ? 'El usuario ya está activo.' : 'El usuario ya está inactivo.')
          if (!activo) {
            const motivo = motivoNoSePuedeInhabilitar(antes, actor.usuarioId)
            if (motivo) throw accionNoPermitida(motivo)
          }
          guardarUsuario({ ...crudoDe(id), activo })
          auditor('usuario', id, actor, {
            accion: activo ? 'Habilitó al usuario' : 'Inhabilitó al usuario',
            valorAnterior: activo ? 'Inactivo' : 'Activo',
            valorNuevo: activo ? 'Activo' : 'Inactivo',
          })
          return usuarioDe(id)
        }),
      )
    },
  }
}
