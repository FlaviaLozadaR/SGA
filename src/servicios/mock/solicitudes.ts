import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import {
  esOperativo,
  estadoInicialPara,
  estadoTras,
  motivoNoPermitido,
  puedeAplicar,
  DESTINOS_DE_ARCHIVO,
  ETIQUETAS_DESTINO_DE_ARCHIVO,
  cajasDelDocumento,
  problemasDeLaCaja,
  problemasDelFolio,
  problemasDeLosDatos,
  puedeAsignarSolicitudes,
  siguienteRemesa,
  requiereUbicacion,
  type AccionSolicitud,
  type Actor,
  type Id,
  type RecoleccionFisica,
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

  function guardarAsignacion(solicitud: Solicitud, estado: Solicitud['estado'], responsableId: Id, actor: Actor) {
    exigirUsuario(responsableId)
    const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
    if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
      throw datosInvalidos('El responsable debe ser una persona activa del equipo.')
    }
    if (solicitud.responsableId === responsableId) return
    // Lo digital no se recoge: asignarlo en Ingreso solo la deja recibida. Lo físico sigue en Recolección hasta que se recoge.
    if (solicitud.estado === 'enviada' && !requiereUbicacion(solicitud.formato)) estado = 'recibida'
    reemplazar({ ...solicitud, estado, responsableId })
    auditar(solicitud.id, actor, {
      accion: solicitud.responsableId ? 'Reasignó la solicitud' : 'Asignó la solicitud',
      valorAnterior: solicitud.responsableId,
      valorNuevo: responsableId,
      ...(estado !== solicitud.estado ? { detalle: `La solicitud pasó a ${ETIQUETAS_ESTADO_SOLICITUD[estado]}.` } : {}),
    })
  }

  /** Valida todas antes de tocar ninguna: una acción en grupo se aplica entera o no se aplica. */
  function enGrupo(
    ids: readonly Id[],
    accion: AccionSolicitud,
    actor: Actor,
    aplicar: (solicitud: Solicitud, estadoNuevo: Solicitud['estado']) => void,
    validarPermiso: (accion: AccionSolicitud, solicitud: Solicitud, actor: Actor) => void = (a, s, quien) => exigirPermiso(a, s, quien),
  ): Promise<Solicitud[]> {
    return demora(() =>
      almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
        if (ids.length === 0) throw datosInvalidos('Elige al menos una solicitud.')
        const solicitudes = ids.map(buscar)
        for (const solicitud of solicitudes) validarPermiso(accion, solicitud, actor)
        for (const solicitud of solicitudes) {
          aplicar(solicitud, estadoTras(accion, solicitud.estado) ?? solicitud.estado)
        }
        return structuredClone(ids.map(buscar))
      }),
    )
  }

  function siguienteCodigo(anio: string): string {
    const numeros = almacen.datos.solicitudes
      .map((s) => {
        const coincidencia = /^(?:SOL-)?(\d{4})-(\d{4})$/.exec(s.codigoGenerico)
        return coincidencia?.[1] === anio ? Number(coincidencia[2]) : 0
      })
    return `${anio}-${String(Math.max(0, ...numeros) + 1).padStart(4, '0')}`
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
          if (!estado) throw accionNoPermitida('Solo el Supervisor, el administrador o quien lo reemplaza puede crear solicitudes.')
          if (!almacen.datos.gerencias.some((g) => g.id === nueva.gerenciaId)) {
            throw datosInvalidos('La gerencia indicada no existe.')
          }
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

    recibir(ids, { ubicacionTemporal, recoleccion }, actor) {
      return enGrupo(ids, 'recibir', actor, (solicitud, estado) => {
        const ubicacion = ubicacionTemporal ?? solicitud.ubicacionTemporal
        if (requiereUbicacion(solicitud.formato) && !ubicacion) {
          throw datosInvalidos(`${solicitud.codigoGenerico}: indica en qué vagón quedan los documentos físicos.`)
        }
        let anotada: RecoleccionFisica | null = null
        if (recoleccion) {
          if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(recoleccion.fechaHora) || Number.isNaN(Date.parse(recoleccion.fechaHora))) {
            throw datosInvalidos('Escribe la fecha y la hora en que se recogieron los documentos.')
          }
          exigirUsuario(recoleccion.recolectadoPorId)
          const quien = almacen.datos.usuarios.find((u) => u.id === recoleccion.recolectadoPorId)
          if (!quien?.activo || !quien.roles.some(esOperativo)) throw datosInvalidos('Elige quién recogió los documentos, entre las personas activas del equipo.')
          const observacion = recoleccion.observacion?.trim() || null
          if (observacion && observacion.length > 500) throw datosInvalidos('La observación admite hasta 500 caracteres.')
          anotada = { fechaHora: recoleccion.fechaHora.slice(0, 19), recolectadoPorId: recoleccion.recolectadoPorId, observacion }
        }
        reemplazar({ ...solicitud, estado, ubicacionTemporal: requiereUbicacion(solicitud.formato) ? ubicacion : null, ...(anotada ? { recoleccion: anotada } : {}) })
        auditar(solicitud.id, actor, {
          accion: 'Recibió la solicitud',
          valorAnterior: solicitud.estado,
          valorNuevo: estado,
          ...(anotada
            ? {
                detalle: `Recolectado el ${anotada.fechaHora.slice(8, 10)}/${anotada.fechaHora.slice(5, 7)}/${anotada.fechaHora.slice(0, 4)} ${anotada.fechaHora.slice(11, 16)} por ${almacen.datos.usuarios.find((u) => u.id === anotada.recolectadoPorId)?.nombre ?? anotada.recolectadoPorId}.${anotada.observacion ? ` Observación: ${anotada.observacion}` : ''}`,
              }
            : ubicacion
              ? { detalle: `Ubicación temporal: ${ubicacion}` }
              : {}),
        })
      })
    },

    asignar(ids, responsableId, actor) {
      return enGrupo(ids, 'asignar', actor, (solicitud, estado) => guardarAsignacion(solicitud, estado, responsableId, actor))
    },

    asignarDesdeOperaciones(ids, responsableId, actor) {
      return enGrupo(
        ids,
        'asignar',
        actor,
        (solicitud, estado) => guardarAsignacion(solicitud, estado, responsableId, actor),
        (_accion, solicitud, quien) => {
          if (!puedeAsignarSolicitudes(quien.rol, quien.esReemplazo)) {
            throw accionNoPermitida('Solo el Supervisor puede asignar o cambiar responsables.')
          }
          if (!puedeAplicar('asignar', solicitud.estado)) {
            throw accionNoPermitida(`${solicitud.codigoGenerico}: solo se puede asignar una solicitud recibida o en curso.`)
          }
        },
      )
    },

    designarReemplazos(ids, actor) {
      return demora(() =>
        almacen.transaccion(['usuarios', 'historial'], () => {
          if (actor.rol !== 'colaborador') throw accionNoPermitida('Solo el Supervisor elige a quienes lo reemplazan para asignar solicitudes.')
          const pedidos = [...new Set(ids)]
          const suyos = almacen.datos.usuarios.find((x) => x.id === actor.usuarioId)?.auxiliaresIds ?? []
          for (const id of pedidos) {
            const u = almacen.datos.usuarios.find((x) => x.id === id)
            if (!u?.activo || !u.roles.includes('auxiliar') || !suyos.includes(id)) {
              throw datosInvalidos('Solo puedes elegir a un Auxiliar activo de tu lista de auxiliares. El administrador la define al editar tu usuario.')
            }
          }
          // Solo se toca a sus Auxiliares: los de otro Supervisor quedan como están.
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

    enviarACalidad(id, supervisorId, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          exigirPermiso('enviar_a_calidad', solicitud, actor)
          const supervisor = almacen.datos.usuarios.find((u) => u.id === supervisorId)
          if (!supervisor?.activo || !supervisor.roles.includes('colaborador')) {
            throw datosInvalidos('Elige el Supervisor que va a revisar la solicitud en Control de Calidad.')
          }
          const documentos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado !== 'anulado')
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: registra al menos un documento antes de enviarla a Control de Calidad.`)
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const problemas = problemasDeLosDatos(documento, almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId), nombreCampo)
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'), ...problemasDelFolio(documento))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          reemplazar({ ...solicitud, estado: 'en_calidad', responsableId: supervisorId, responsableDeProduccionId: solicitud.responsableId })
          auditar(solicitud.id, actor, {
            accion: 'Envió la solicitud a Control de Calidad',
            valorAnterior: solicitud.estado,
            valorNuevo: 'en_calidad',
            detalle: `Revisa en Control de Calidad: ${supervisor.nombre}.`,
          })
          const ids = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'en_calidad' as const } : d))
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Pasó a Control de Calidad', valorAnterior: documento.estado, valorNuevo: 'en_calidad' })
          }
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
    },

    enviarADigitalizacion(id, responsableId, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          exigirPermiso('enviar_a_digitalizacion', solicitud, actor)
          const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
            throw datosInvalidos('Elige quién realizará la Digitalización, entre las personas activas del equipo.')
          }
          const documentos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado === 'en_calidad')
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: no hay documentos en Control de Calidad para enviar.`)
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const problemas = problemasDeLosDatos(documento, almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId), nombreCampo)
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoDocumento ?? documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          reemplazar({ ...solicitud, estado: 'en_digitalizacion', responsableId })
          auditar(solicitud.id, actor, {
            accion: 'Envió la solicitud a Digitalización',
            valorAnterior: solicitud.estado,
            valorNuevo: 'en_digitalizacion',
            detalle: `Digitaliza: ${responsable.nombre}.`,
          })
          const ids = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'por_digitalizar' as const } : d))
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Pasó a Digitalización', valorAnterior: documento.estado, valorNuevo: 'por_digitalizar' })
          }
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
    },

    enviarAlArchivo(id, responsableId, destino, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          exigirPermiso('enviar_a_archivo', solicitud, actor)
          if (!(DESTINOS_DE_ARCHIVO as readonly string[]).includes(destino)) throw datosInvalidos('Elige si va a Archivo Intermedio o a Custodia Externa.')
          const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
            throw datosInvalidos('Elige quién queda como responsable del Archivo, entre las personas activas del equipo.')
          }
          const documentos = almacen.datos.documentos.filter((d) => d.solicitudId === id && (d.estado === 'por_digitalizar' || d.estado === 'en_digitalizacion'))
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: no hay documentos en Digitalización para enviar.`)
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const problemas = problemasDeLosDatos(documento, almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId), nombreCampo)
            if (!documento.pdf) problemas.push('Carga el PDF del documento en la pestaña Imagen.')
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'), ...problemasDeLaCaja(documento, destino === 'AI' ? 'archivo_intermedio' : 'custodia_externa'))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoDocumento ?? documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          reemplazar({ ...solicitud, estado: 'completada', responsableId })
          auditar(solicitud.id, actor, {
            accion: 'Envió la solicitud al Archivo',
            valorAnterior: solicitud.estado,
            valorNuevo: 'completada',
            detalle: `Destino: ${ETIQUETAS_DESTINO_DE_ARCHIVO[destino]}. Responsable: ${responsable.nombre}.`,
          })
          const ids = new Set(documentos.map((d) => d.id))
          // Con destino Custodia Externa el documento sale despachado: ya es Archivo Final. Con Archivo Intermedio espera en las oficinas.
          const ahoraTexto = ahora().slice(0, 19)
          const remesa = destino === 'CE' ? siguienteRemesa(ahoraTexto.slice(0, 4), almacen.datos.documentos.map((d) => d.despachoExterno?.remesa)) : null
          almacen.datos.documentos = almacen.datos.documentos.map((d) => {
            if (!ids.has(d.id)) return d
            const cajas = cajasDelDocumento(d).custodia_externa
            const despachoExterno = destino === 'CE' && remesa ? { cajaExterna: cajas?.caja ?? '', contenedor: cajas?.contenedor ?? '', remesa, fecha: ahoraTexto, porId: actor.usuarioId } : null
            return { ...d, estado: 'publicado' as const, destinoDeArchivo: destino, despachoExterno }
          })
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Pasó al Archivo', valorAnterior: documento.estado, valorNuevo: 'publicado', detalle: `Destino: ${ETIQUETAS_DESTINO_DE_ARCHIVO[destino]}.` })
          }
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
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
