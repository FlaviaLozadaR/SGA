import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import {
  esOperativo,
  estadoInicialPara,
  estadoTras,
  motivoNoPermitido,
  requiereUbicacion,
  type AccionSolicitud,
  type Actor,
  type Id,
  type Solicitud,
} from '@/modelo'
import type { NuevaSolicitud, RepositorioSolicitudes } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado, type EventoSinId } from './escritura'
import { crearRepositorio, demora } from './repositorio'

/**
 * Único lugar que escribe solicitudes. Cada escritura valida el permiso y el
 * estado, deja su evento de auditoría y se guarda a todo o nada.
 */
export function crearRepositorioSolicitudes(almacen: Almacen, ahora: () => string): RepositorioSolicitudes {
  const base = crearRepositorio(() => almacen.datos.solicitudes, 'la solicitud')
  const auditor = crearAuditor(almacen, ahora)

  function buscar(id: Id): Solicitud {
    const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
    if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
    return solicitud
  }

  function exigirPermiso(accion: AccionSolicitud, solicitud: Solicitud, actor: Actor) {
    // El permiso de reemplazo se lee de los datos, no de lo que mande quien llama.
    const esReemplazo = almacen.datos.usuarios.find((u) => u.id === actor.usuarioId)?.reemplazoDeAsignacion === true
    const motivo = motivoNoPermitido(accion, solicitud, { ...actor, esReemplazo })
    if (motivo) throw accionNoPermitida(`${solicitud.codigoGenerico}: ${motivo}`)
  }

  function exigirUsuario(id: Id): void {
    if (!almacen.datos.usuarios.some((u) => u.id === id)) throw datosInvalidos('El usuario indicado no existe.')
  }

  const auditar = (entidadId: Id, actor: Actor, evento: EventoSinId) => auditor('solicitud', entidadId, actor, evento)

  function reemplazar(actualizada: Solicitud) {
    almacen.datos.solicitudes = almacen.datos.solicitudes.map((s) => (s.id === actualizada.id ? actualizada : s))
  }

  /** Valida todas antes de tocar ninguna: una acción en grupo se aplica entera o no se aplica. */
  function enGrupo(
    ids: readonly Id[],
    accion: AccionSolicitud,
    actor: Actor,
    aplicar: (solicitud: Solicitud, estadoNuevo: Solicitud['estado']) => void,
  ): Promise<Solicitud[]> {
    return demora(() =>
      almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
        if (ids.length === 0) throw datosInvalidos('Elige al menos una solicitud.')
        const solicitudes = ids.map(buscar)
        for (const solicitud of solicitudes) exigirPermiso(accion, solicitud, actor)
        for (const solicitud of solicitudes) {
          aplicar(solicitud, estadoTras(accion, solicitud.estado) ?? solicitud.estado)
        }
        return structuredClone(ids.map(buscar))
      }),
    )
  }

  function siguienteCodigo(anio: string): string {
    const prefijo = `SOL-${anio}-`
    const numeros = almacen.datos.solicitudes
      .filter((s) => s.codigoGenerico.startsWith(prefijo))
      .map((s) => Number(s.codigoGenerico.slice(prefijo.length)) || 0)
    return `${prefijo}${String(Math.max(0, ...numeros) + 1).padStart(4, '0')}`
  }

  function siguienteId(): Id {
    const numeros = almacen.datos.solicitudes.map((s) => Number(s.id.slice(2)) || 0)
    return `s-${Math.max(0, ...numeros) + 1}`
  }

  return {
    ...base,

    crear(nueva: NuevaSolicitud, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          // El permiso de reemplazo se lee de los datos, no de lo que mande quien llama.
          const esReemplazo = almacen.datos.usuarios.find((u) => u.id === actor.usuarioId)?.reemplazoDeAsignacion === true
          const estado = estadoInicialPara(actor.rol, esReemplazo)
          if (!estado) throw accionNoPermitida('Solo el Colaborador, el administrador o quien lo reemplaza puede crear solicitudes.')
          if (!almacen.datos.gerencias.some((g) => g.id === nueva.gerenciaId)) {
            throw datosInvalidos('La gerencia indicada no existe.')
          }
          if (nueva.tipoDocumentalIds.length === 0) throw datosInvalidos('Elige al menos un tipo documental.')
          if (!Number.isInteger(nueva.cantidadDocumentos) || nueva.cantidadDocumentos < 1) {
            throw datosInvalidos('La cantidad de documentos debe ser un número entero mayor que cero.')
          }
          if (estado === 'recibida' && requiereUbicacion(nueva.formato) && !nueva.ubicacionTemporal) {
            throw datosInvalidos('Indica en qué vagón quedan los documentos físicos.')
          }

          const solicitud: Solicitud = {
            ...nueva,
            id: siguienteId(),
            codigoGenerico: siguienteCodigo(nueva.fechaRecepcion.slice(0, 4)),
            responsableId: null,
            estado,
            motivoCancelacion: null,
          }
          almacen.datos.solicitudes = [solicitud, ...almacen.datos.solicitudes]
          auditar(solicitud.id, actor, { accion: 'Creó la solicitud', valorAnterior: null, valorNuevo: estado })
          return structuredClone(solicitud)
        }),
      )
    },

    recibir(ids, { ubicacionTemporal }, actor) {
      return enGrupo(ids, 'recibir', actor, (solicitud, estado) => {
        const ubicacion = ubicacionTemporal ?? solicitud.ubicacionTemporal
        if (requiereUbicacion(solicitud.formato) && !ubicacion) {
          throw datosInvalidos(`${solicitud.codigoGenerico}: indica en qué vagón quedan los documentos físicos.`)
        }
        reemplazar({ ...solicitud, estado, ubicacionTemporal: requiereUbicacion(solicitud.formato) ? ubicacion : null })
        auditar(solicitud.id, actor, {
          accion: 'Recibió la solicitud',
          valorAnterior: solicitud.estado,
          valorNuevo: estado,
          ...(ubicacion ? { detalle: `Ubicación temporal: ${ubicacion}` } : {}),
        })
      })
    },

    asignar(ids, responsableId, actor) {
      return enGrupo(ids, 'asignar', actor, (solicitud, estado) => {
        exigirUsuario(responsableId)
        const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
        if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
          throw datosInvalidos('El responsable debe ser una persona activa del equipo.')
        }
        if (solicitud.responsableId === responsableId) return
        reemplazar({ ...solicitud, estado, responsableId })
        auditar(solicitud.id, actor, {
          accion: solicitud.responsableId ? 'Reasignó la solicitud' : 'Asignó la solicitud',
          valorAnterior: solicitud.responsableId,
          valorNuevo: responsableId,
          ...(estado !== solicitud.estado ? { detalle: `La solicitud pasó a ${ETIQUETAS_ESTADO_SOLICITUD[estado]}.` } : {}),
        })
      })
    },

    designarReemplazos(ids, actor) {
      return demora(() =>
        almacen.transaccion(['usuarios', 'historial'], () => {
          if (actor.rol !== 'colaborador') throw accionNoPermitida('Solo el Colaborador elige a quienes lo reemplazan para asignar solicitudes.')
          const pedidos = [...new Set(ids)]
          const suyos = almacen.datos.usuarios.find((x) => x.id === actor.usuarioId)?.auxiliaresIds ?? []
          for (const id of pedidos) {
            const u = almacen.datos.usuarios.find((x) => x.id === id)
            if (!u?.activo || !u.roles.includes('auxiliar') || !suyos.includes(id)) {
              throw datosInvalidos('Solo puedes elegir a un Auxiliar activo de tu lista de auxiliares. El administrador la define al editar tu usuario.')
            }
          }
          // Solo se toca a sus Auxiliares: los de otro Colaborador quedan como están.
          const antes = new Set(almacen.datos.usuarios.filter((u) => suyos.includes(u.id) && u.reemplazoDeAsignacion === true).map((u) => u.id))
          almacen.datos.usuarios = almacen.datos.usuarios.map((u) => (suyos.includes(u.id) ? { ...u, reemplazoDeAsignacion: pedidos.includes(u.id) } : u))
          for (const id of pedidos) {
            if (!antes.has(id)) auditor('usuario', id, actor, { accion: 'Designó su reemplazo para asignar solicitudes', valorAnterior: 'No', valorNuevo: 'Sí' })
          }
          for (const id of antes) {
            if (!pedidos.includes(id)) auditor('usuario', id, actor, { accion: 'Quitó su reemplazo para asignar solicitudes', valorAnterior: 'Sí', valorNuevo: 'No' })
          }
          return almacen.datos.usuarios.filter((u) => pedidos.includes(u.id)).map((u) => structuredClone(u))
        }),
      )
    },

    cambiarUbicacion(ids, ubicacionTemporal, actor) {
      return enGrupo(ids, 'cambiar_ubicacion', actor, (solicitud) => {
        if (!ubicacionTemporal.trim()) throw datosInvalidos('Indica la nueva ubicación temporal.')
        if (solicitud.ubicacionTemporal === ubicacionTemporal) return
        reemplazar({ ...solicitud, ubicacionTemporal })
        auditar(solicitud.id, actor, {
          accion: 'Cambió la ubicación temporal',
          valorAnterior: solicitud.ubicacionTemporal,
          valorNuevo: ubicacionTemporal,
        })
      })
    },

    async cancelar(id, motivo, actor) {
      const [cancelada] = await enGrupo([id], 'cancelar', actor, (solicitud, estado) => {
        const limpio = motivo.trim()
        if (!limpio) throw datosInvalidos('Escribe el motivo de la cancelación.')
        // Con el registro en marcha solo se cancela si todo lo registrado sigue en borrador; esos borradores se anulan con ella.
        const vigentes = almacen.datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado')
        if (vigentes.some((d) => d.estado !== 'borrador')) {
          throw accionNoPermitida('No se puede cancelar: ya hay documentos registrados en esta solicitud. Solo se cancela si todos siguen como borrador.')
        }
        for (const borrador of vigentes) {
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.id === borrador.id ? { ...d, estado: 'anulado' } : d))
          auditor('documento', borrador.id, actor, { accion: 'Anuló el borrador porque se canceló la solicitud', valorAnterior: 'borrador', valorNuevo: 'anulado' })
        }
        reemplazar({ ...solicitud, estado, motivoCancelacion: limpio })
        auditar(solicitud.id, actor, {
          accion: 'Canceló la solicitud',
          valorAnterior: solicitud.estado,
          valorNuevo: estado,
          detalle: `Motivo: ${limpio}`,
        })
      })
      return cancelada as Solicitud
    },

    async comenzarRegistro(id, actor) {
      const [solicitud] = await enGrupo([id], 'comenzar_registro', actor, (actual, estado) => {
        if (estado === actual.estado) return
        reemplazar({ ...actual, estado })
        auditar(actual.id, actor, { accion: 'Comenzó el registro', valorAnterior: actual.estado, valorNuevo: estado })
      })
      return solicitud as Solicitud
    },

    async completarRegistro(id, actor) {
      const [solicitud] = await enGrupo([id], 'completar', actor, (actual, estado) => {
        reemplazar({ ...actual, estado })
        auditar(actual.id, actor, { accion: 'Finalizó el registro', valorAnterior: actual.estado, valorNuevo: estado })
      })
      return solicitud as Solicitud
    },

    async reabrirRegistro(id, actor) {
      const [solicitud] = await enGrupo([id], 'reabrir', actor, (actual, estado) => {
        reemplazar({ ...actual, estado })
        auditar(actual.id, actor, { accion: 'Reabrió el registro', valorAnterior: actual.estado, valorNuevo: estado })
      })
      return solicitud as Solicitud
    },
  }
}
