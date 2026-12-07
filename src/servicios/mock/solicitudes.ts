import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import {
  MOTIVOS_DE_DEMORA,
  ACCION_CORREGIR_RECOLECCION,
  esOperativo,
  motivoCajaDeOtraGerencia,
  motivoNoPuedeRegistrarEn,
  etapaDeEnvioDe,
  repartoDe,
  solicitudSegunDocumento,
  type Documento,
  type EtapaDeEnvio,
  estadoInicialPara,
  motivoCantidadIncompleta,
  estadoTras,
  motivoNoPermitido,
  puede,
  puedeAplicar,
  ETIQUETAS_DESTINO_DE_ARCHIVO,
  problemasDeLaCaja,
  problemasDelFolio,
  folioDeLosPdf,
  problemasDeLosDatos,
  puedeAsignarSolicitudes,
  requiereUbicacion,
  type AccionSolicitud,
  type Actor,
  type Id,
  type RecoleccionFisica,
  type Solicitud,
 exigePdf,
  esSupervisor,
  auxiliaresDe,
} from '@/modelo'
import type { NuevaSolicitud, RepositorioSolicitudes } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado, type EventoSinId } from './escritura'
import { anotarMovimientosEnCajas } from './movimientosDeCajas'
import { TIEMPOS_ESTANDAR_DE_EJEMPLO, TITULOS_DE_ACTIVIDAD } from '@/modelo/tiempos'
import { etapaDeLaSolicitud, etapasRecorridas, TITULOS_DE_ETAPA } from '@/modulos/administracion/etapasDelFlujo'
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

  /**
   * Los documentos que salen de una etapa en este envío. Sin `documentoIds` son todos los que están en ella. El permiso se revisa
   * con la etapa y el responsable de cada uno, que en una solicitud repartida pueden no ser los de la solicitud.
   */
  function documentosDelEnvio(solicitud: Solicitud, etapa: EtapaDeEnvio, accion: AccionSolicitud, documentoIds: readonly Id[] | undefined, actor: Actor, nombreEtapa: string): Documento[] {
    const enLaEtapa = almacen.datos.documentos.filter((d) => d.solicitudId === solicitud.id && etapaDeEnvioDe(d) === etapa)
    const pedidos = documentoIds ? new Set(documentoIds) : null
    const queVan = pedidos ? enLaEtapa.filter((d) => pedidos.has(d.id)) : enLaEtapa
    if (pedidos && (pedidos.size === 0 || queVan.length !== pedidos.size)) throw datosInvalidos(`Marca documentos de esta solicitud que estén en ${nombreEtapa}.`)
    const vistas = queVan.length > 0 ? queVan.map((d) => solicitudSegunDocumento(solicitud, d)) : [solicitud]
    for (const vista of vistas) exigirPermiso(accion, { ...vista, estado: solicitud.repartida || pedidos ? etapa : vista.estado }, actor)
    return queVan
  }

  /**
   * Después de un envío: la solicitud queda donde esté su documento más atrasado. Si quedaron en etapas distintas, está repartida:
   * los que se movieron quedan a cargo de `responsableId` y los demás, de quien los tenía.
   */
  function acomodarReparto(antes: Solicitud, movidos: ReadonlySet<Id>, responsableId: Id | null): Pick<Solicitud, 'estado' | 'repartida' | 'responsableId'> {
    const delDocumento = (d: Documento) => (d.solicitudId === antes.id && etapaDeEnvioDe(d) !== null)
    const reparto = repartoDe(almacen.datos.documentos.filter(delDocumento))!
    const quedaRepartida = reparto.repartida
    // Quién tenía cada documento antes de acomodar.
    const teniaDe = new Map(almacen.datos.documentos.filter(delDocumento).map((d) => [d.id, d.responsableDeEtapaId !== undefined ? d.responsableDeEtapaId : antes.responsableId]))
    almacen.datos.documentos = almacen.datos.documentos.map((d) => {
      if (!delDocumento(d)) return d
      if (!quedaRepartida) return d.responsableDeEtapaId === undefined ? d : { ...d, responsableDeEtapaId: undefined }
      if (movidos.has(d.id)) return { ...d, responsableDeEtapaId: responsableId }
      return d.responsableDeEtapaId === undefined ? { ...d, responsableDeEtapaId: antes.responsableId } : d
    })
    const enLaAtrasada = almacen.datos.documentos.filter((d) => delDocumento(d) && etapaDeEnvioDe(d) === reparto.estado)
    // Si lo recién movido quedó en esa etapa, manda quien lo recibe; si no, sigue quien tenía lo que quedó.
    const suResponsable = enLaAtrasada.some((d) => movidos.has(d.id)) ? responsableId : (teniaDe.get(enLaAtrasada[0]!.id) ?? null)
    return { estado: reparto.estado, repartida: quedaRepartida, responsableId: suResponsable }
  }

  /** No se pasa de etapa hasta tener registrados exactamente los documentos declarados. */
  function exigirCantidad(solicitud: Solicitud) {
    const motivo = motivoCantidadIncompleta(solicitud, almacen.datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado').length)
    if (motivo) throw accionNoPermitida(motivo)
  }

  const resumenDelEnvio = (documentos: readonly Documento[], actor: Actor) => {
    const quien = almacen.datos.usuarios.find((u) => u.id === actor.usuarioId)?.nombre ?? actor.usuarioId
    return `Sacó ${quien}: ${documentos.length} ${documentos.length === 1 ? 'documento' : 'documentos'} (${documentos.map((d) => d.codigoDocumento ?? d.codigoBarras).join(', ')}).`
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

  /** Los Supervisores que atendieron Control de Calidad; sin decirlo, quien la termina. Devuelve sus ids y sus nombres. */
  function quienesAtendieron(ids: readonly Id[] | undefined, actor: Actor): { ids: Id[]; nombres: string } {
    const pedidos = [...new Set(ids ?? [actor.usuarioId])]
    if (pedidos.length === 0) throw datosInvalidos('Marca quién atendió la solicitud en Control de Calidad.')
    const nombres = pedidos.map((id) => {
      const u = almacen.datos.usuarios.find((x) => x.id === id)
      if (!u?.activo || !u.roles.some(esSupervisor)) throw datosInvalidos('Quienes atienden Control de Calidad son Supervisores activos.')
      return u.nombre
    })
    return { ids: pedidos, nombres: nombres.join(', ') }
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
          const estado = estadoInicialPara(actor.rol, nueva.formato)
          if (!estado) throw accionNoPermitida('Este rol no puede crear solicitudes.')
          if (!almacen.datos.gerencias.some((g) => g.id === nueva.gerenciaId)) {
            throw datosInvalidos('La gerencia indicada no existe.')
          }
          if (!Number.isInteger(nueva.cantidadDocumentos) || nueva.cantidadDocumentos < 1) {
            throw datosInvalidos('La cantidad de documentos debe ser un número entero mayor que cero.')
          }
          if (!puede('pedir_documentos', actor.rol) && requiereUbicacion(nueva.formato) && !nueva.ubicacionTemporal) {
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

    tiemposEstandar() {
      return demora(() => structuredClone(almacen.datos.configuracion.tiemposEstandar ?? [...TIEMPOS_ESTANDAR_DE_EJEMPLO]))
    },

    guardarTiemposEstandar(tiempos, actor) {
      return demora(() =>
        almacen.transaccion(['configuracion', 'historial'], () => {
          if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia los tiempos estándar.')
          if (tiempos.some((t) => !Number.isInteger(t.minutos) || t.minutos <= 0)) throw datosInvalidos('Los minutos son un número entero mayor que cero.')
          const claves = tiempos.map((t) => `${t.actividad}|${t.tipoDocumentalId}`)
          if (new Set(claves).size !== claves.length) throw datosInvalidos('Hay una actividad y un tipo repetidos: deja una sola fila.')
          const nuevos = tiempos.map((t) => ({ ...t }))
          almacen.datos.configuracion = { ...almacen.datos.configuracion, tiemposEstandar: nuevos }
          return structuredClone(nuevos)
        }),
      )
    },

    fijarEstandar(id, actividad, minutos, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia el tiempo estándar.')
          const solicitud = buscar(id)
          if (minutos !== null && (!Number.isInteger(minutos) || minutos <= 0)) throw datosInvalidos('Los minutos son un número entero mayor que cero.')
          const anterior = solicitud.estandares?.[actividad] ?? null
          if (anterior === minutos) return structuredClone(solicitud)
          const estandares = { ...solicitud.estandares }
          if (minutos === null) delete estandares[actividad]
          else estandares[actividad] = minutos
          reemplazar({ ...solicitud, estandares })
          auditar(id, actor, { accion: 'Cambió el tiempo estándar', valorAnterior: anterior === null ? null : String(anterior), valorNuevo: minutos === null ? 'Calculado' : String(minutos), detalle: `${TITULOS_DE_ACTIVIDAD[actividad]}: ${minutos === null ? 'vuelve al calculado' : `${minutos} min`}.` })
          return structuredClone(buscar(id))
        }),
      )
    },

    anotarObservacion(id, observacion, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          const solicitud = buscar(id)
          if (!esOperativo(actor.rol)) throw accionNoPermitida('Solo quien procesa la solicitud anota observaciones.')
          const enCalidad = new Set(almacen.datos.documentos.some((d) => d.solicitudId === id && d.estado === 'en_calidad') ? [id] : [])
          const actual = etapaDeLaSolicitud(solicitud, enCalidad)
          if (!actual) throw accionNoPermitida(`${solicitud.codigoGenerico} no está en ninguna etapa.`)
          const recorridas = etapasRecorridas(solicitud.formato !== 'digital', actual)
          const etapa = observacion.etapa ? recorridas.find((e) => e === observacion.etapa) : actual
          if (!etapa) throw datosInvalidos('La solicitud todavía no pasó por esa etapa.')
          const motivo = observacion.motivo.trim()
          const texto = observacion.texto.trim()
          if (!(MOTIVOS_DE_DEMORA as readonly string[]).includes(motivo)) throw datosInvalidos('Elige el motivo de la observación.')
          if (motivo === 'Otro' && texto === '') throw datosInvalidos('Explica qué pasó.')
          const anteriores = solicitud.incidencias ?? []
          const nueva = { id: `${id}-obs-${anteriores.length + 1}`, etapa, motivo, texto, porId: actor.usuarioId, fecha: ahora().slice(0, 19) }
          reemplazar({ ...solicitud, incidencias: [...anteriores, nueva] })
          auditar(id, actor, { accion: 'Anotó una observación', valorAnterior: null, valorNuevo: motivo, detalle: `${TITULOS_DE_ETAPA[etapa]} · ${motivo}${texto ? `: ${texto}` : ''}` })
          return structuredClone(buscar(id))
        }),
      )
    },

    corregirFolio(id, folio, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
          const solicitud = buscar(id)
          const motivo = motivoNoPuedeRegistrarEn(solicitud, actor)
          if (motivo) throw accionNoPermitida(motivo)
          if (solicitud.formato !== 'digital') throw accionNoPermitida('En las físicas el folio se anota con cada documento.')
          const nuevo = folio?.trim() || null
          if (nuevo !== null && !/^[1-9]\d*$/.test(nuevo)) throw datosInvalidos('El folio es un número entero mayor que cero.')
          if (nuevo === (solicitud.folioCorregido ?? null)) return structuredClone(solicitud)
          const vivos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado !== 'anulado')
          const queda = nuevo ?? folioDeLosPdf(vivos) ?? String(vivos.length)
          reemplazar({ ...solicitud, folioCorregido: nuevo })
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.solicitudId === id && d.estado !== 'anulado' ? { ...d, folio: queda } : d))
          auditar(id, actor, { accion: nuevo ? 'Corrigió el folio a mano' : 'Volvió al folio automático', valorAnterior: solicitud.folioCorregido ?? null, valorNuevo: queda, detalle: `Folio: ${queda}.` })
          return structuredClone(buscar(id))
        }),
      )
    },

    corregirCantidad(id, cantidad, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          const solicitud = buscar(id)
          if (!esSupervisor(actor.rol)) throw accionNoPermitida('Solo el Supervisor corrige la cantidad de documentos.')
          if (solicitud.estado === 'cancelada' || solicitud.estado === 'completada') throw accionNoPermitida(`${solicitud.codigoGenerico}: ya no se cambia su cantidad de documentos.`)
          if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 5000) throw datosInvalidos('La cantidad de documentos es un número entero entre 1 y 5000.')
          if (cantidad === solicitud.cantidadDocumentos) return structuredClone(solicitud)
          reemplazar({ ...solicitud, cantidadDocumentos: cantidad })
          auditar(id, actor, { accion: 'Corrigió la cantidad de documentos', valorAnterior: String(solicitud.cantidadDocumentos), valorNuevo: String(cantidad) })
          return structuredClone(buscar(id))
        }),
      )
    },

    corregirRecoleccion(id, fechaHora, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          const solicitud = buscar(id)
          if (!esSupervisor(actor.rol)) throw accionNoPermitida('Solo el Supervisor corrige la fecha de recolección.')
          if (!requiereUbicacion(solicitud.formato) || solicitud.estado === 'enviada' || solicitud.estado === 'cancelada') {
            throw accionNoPermitida(`${solicitud.codigoGenerico}: no tiene una recolección que corregir.`)
          }
          if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(fechaHora) || Number.isNaN(Date.parse(fechaHora))) {
            throw datosInvalidos('Escribe la fecha y la hora en que se recogieron los documentos.')
          }
          // Las anteriores no guardaron la recolección aparte: la dice quien la recibió en el historial.
          const recibida = almacen.datos.historial.find((e) => e.entidad === 'solicitud' && e.entidadId === id && e.accion === 'Recibió la solicitud')
          const anterior = solicitud.recoleccion ?? (recibida ? { fechaHora: recibida.fecha.slice(0, 19), recolectadoPorId: recibida.usuarioId, observacion: null } : null)
          if (!anterior) throw accionNoPermitida(`${solicitud.codigoGenerico}: no tiene una recolección que corregir.`)
          const nueva = fechaHora.length === 16 ? `${fechaHora}:00` : fechaHora.slice(0, 19)
          if (nueva === anterior.fechaHora) return structuredClone(solicitud)
          reemplazar({ ...solicitud, recoleccion: { ...anterior, fechaHora: nueva } })
          auditar(id, actor, { accion: ACCION_CORREGIR_RECOLECCION, valorAnterior: anterior.fechaHora, valorNuevo: nueva })
          return structuredClone(buscar(id))
        }),
      )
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
          if (!esSupervisor(actor.rol)) throw accionNoPermitida('Solo el Supervisor elige a quienes lo reemplazan.')
          const pedidos = [...new Set(ids)]
          const suyos = auxiliaresDe(actor, almacen.datos.usuarios)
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
        exigirCantidad(actual)
        reemplazar({ ...actual, estado })
        auditar(actual.id, actor, { accion: 'Comenzó el registro', valorAnterior: actual.estado, valorNuevo: estado })
      })
      return solicitud as Solicitud
    },

    enviarACalidad(id, actor, documentoIds) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial', 'cajas'], () => {
          const antesDeMover = almacen.datos.documentos
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          const porPartes = Boolean(documentoIds) || Boolean(solicitud.repartida)
          let documentos: Documento[]
          if (porPartes) documentos = documentosDelEnvio(solicitud, 'en_proceso', 'enviar_a_calidad', documentoIds, actor, 'Producción')
          else {
            exigirPermiso('enviar_a_calidad', solicitud, actor)
            documentos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado !== 'anulado')
          }
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: registra al menos un documento antes de enviarla a Control de Calidad.`)
          exigirCantidad(solicitud)
          // En lo digital el folio es la cantidad de documentos: no se pide, se anota solo.
          if (solicitud.formato === 'digital') {
            const suyos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado !== 'anulado')
            const folio = solicitud.folioCorregido ?? folioDeLosPdf(suyos) ?? String(suyos.length)
            almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.solicitudId === id && d.estado !== 'anulado' ? { ...d, folio } : d))
            documentos = documentos.map((d) => ({ ...d, folio }))
          }
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const problemas = problemasDeLosDatos(documento, almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId), nombreCampo)
            problemas.push(...problemasDelFolio(documento))
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          const quienProdujo = solicitudSegunDocumento(solicitud, documentos[0]).responsableId
          const ids = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'en_calidad' as const } : d))
          const reparto = porPartes ? acomodarReparto(solicitud, ids, null) : { estado: 'en_calidad' as const, responsableId: null }
          // Lo que llega a Calidad todavía no está verificado.
          reemplazar({ ...solicitud, ...reparto, responsableDeProduccionId: quienProdujo, atendidaEnCalidadPorIds: [], devolucionDeCalidad: null, verificacionDeCalidad: null })
          auditar(solicitud.id, actor, {
            accion: reparto.repartida ? 'Envió documentos a Control de Calidad' : 'Envió la solicitud a Control de Calidad',
            valorAnterior: solicitud.estado,
            valorNuevo: reparto.estado,
            detalle: porPartes ? `${resumenDelEnvio(documentos, actor)} Los pueden revisar los Supervisores.` : 'La pueden revisar los Supervisores.',
          })
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Pasó a Control de Calidad', valorAnterior: documento.estado, valorNuevo: 'en_calidad' })
          }
          anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
    },

    devolverAProduccion(id, motivo, actor, atendieronIds) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial'], () => {
          const solicitud = buscar(id)
          exigirPermiso('devolver_a_produccion', solicitud.repartida && almacen.datos.documentos.some((d) => d.solicitudId === id && d.estado === 'en_calidad') ? { ...solicitud, estado: 'en_calidad' } : solicitud, actor)
          const limpio = motivo.trim()
          if (!limpio) throw datosInvalidos('Escribe qué hay que corregir.')
          if (limpio.length > 500) throw datosInvalidos('El motivo admite hasta 500 caracteres.')
          const atendieron = quienesAtendieron(atendieronIds, actor)
          const documentos = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado === 'en_calidad')
          const responsableId = solicitud.responsableDeProduccionId ?? documentos[0]?.gestorId ?? solicitud.responsableId
          reemplazar({ ...solicitud, estado: 'en_proceso', responsableId, atendidaEnCalidadPorIds: atendieron.ids, devolucionDeCalidad: { motivo: limpio, porId: actor.usuarioId, fecha: ahora().slice(0, 19) }, verificacionDeCalidad: null })
          auditar(id, actor, { accion: 'Devolvió la solicitud a Producción', valorAnterior: solicitud.estado, valorNuevo: 'en_proceso', detalle: `${limpio} — Atendió en Control de Calidad: ${atendieron.nombres}.` })
          const ids = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'observado_datos' as const } : d))
          if (solicitud.repartida) reemplazar({ ...buscar(id), ...acomodarReparto(solicitud, ids, responsableId) })
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Volvió a Producción desde Control de Calidad', valorAnterior: documento.estado, valorNuevo: 'observado_datos', detalle: limpio })
          }
          return structuredClone(buscar(id))
        }),
      )
    },

    verificarCalidad(id, conforme, actor) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'historial'], () => {
          const solicitud = buscar(id)
          if (!esSupervisor(actor.rol)) throw accionNoPermitida('Solo los Supervisores verifican en Control de Calidad.')
          const hayEnCalidad = solicitud.repartida && almacen.datos.documentos.some((d) => d.solicitudId === id && d.estado === 'en_calidad')
          if (solicitud.estado !== 'en_calidad' && !hayEnCalidad) throw accionNoPermitida(`${solicitud.codigoGenerico}: no está en Control de Calidad.`)
          if (Boolean(solicitud.verificacionDeCalidad) === conforme) return structuredClone(solicitud)
          reemplazar({ ...solicitud, verificacionDeCalidad: conforme ? { porId: actor.usuarioId, fecha: ahora().slice(0, 19) } : null })
          auditar(id, actor, {
            accion: conforme ? 'Verificó la solicitud en Control de Calidad' : 'Quitó la verificación de Control de Calidad',
            valorAnterior: conforme ? 'sin verificar' : 'verificada',
            valorNuevo: conforme ? 'verificada' : 'sin verificar',
          })
          return structuredClone(buscar(id))
        }),
      )
    },

    enviarADigitalizacion(id, responsableId, actor, atendieronIds, documentoIds) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial', 'cajas'], () => {
          const antesDeMover = almacen.datos.documentos
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          const porPartes = Boolean(documentoIds) || Boolean(solicitud.repartida)
          const delEnvio = porPartes ? documentosDelEnvio(solicitud, 'en_calidad', 'enviar_a_digitalizacion', documentoIds, actor, 'Control de Calidad') : null
          if (!porPartes) exigirPermiso('enviar_a_digitalizacion', solicitud, actor)
          const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
            throw datosInvalidos('Elige quién realizará la Digitalización, entre las personas activas del equipo.')
          }
          exigirCantidad(solicitud)
          const documentos = delEnvio ?? almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado === 'en_calidad')
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: no hay documentos en Control de Calidad para enviar.`)
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const problemas = problemasDeLosDatos(documento, almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId), nombreCampo)
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'), ...problemasDelFolio(documento))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoDocumento ?? documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          if (!solicitud.verificacionDeCalidad) throw datosInvalidos(`${solicitud.codigoGenerico}: falta la verificación de Control de Calidad.`)
          const atendieron = quienesAtendieron(atendieronIds, actor)
          const ids = new Set(documentos.map((d) => d.id))
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'por_digitalizar' as const } : d))
          const reparto = porPartes ? acomodarReparto(solicitud, ids, responsableId) : { estado: 'en_digitalizacion' as const, responsableId }
          reemplazar({ ...solicitud, ...reparto, atendidaEnCalidadPorIds: atendieron.ids })
          auditar(solicitud.id, actor, {
            accion: reparto.repartida ? 'Envió documentos a Digitalización' : 'Envió la solicitud a Digitalización',
            valorAnterior: solicitud.estado,
            valorNuevo: reparto.estado,
            detalle: `${porPartes ? `${resumenDelEnvio(documentos, actor)} ` : ''}Atendió en Control de Calidad: ${atendieron.nombres}. Digitaliza: ${responsable.nombre}.`,
          })
          for (const documento of documentos) {
            auditor('documento', documento.id, actor, { accion: 'Pasó a Digitalización', valorAnterior: documento.estado, valorNuevo: 'por_digitalizar' })
          }
          anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
    },

    enviarAlArchivo(id, responsableId, destino, actor, caja, documentoIds) {
      return demora(() =>
        almacen.transaccion(['solicitudes', 'documentos', 'historial', 'cajas'], () => {
          const antesDeMover = almacen.datos.documentos
          const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
          if (!solicitud) throw noEncontrado('No se encontró la solicitud.')
          if (solicitud.repartida) documentosDelEnvio(solicitud, 'en_digitalizacion', 'enviar_a_archivo', documentoIds, actor, 'Digitalización')
          else exigirPermiso('enviar_a_archivo', solicitud, actor)
          exigirCantidad(solicitud)
          // Siempre pasa primero por Archivo Intermedio; a Archivo Final sale después, desde allí.
          if (destino !== 'AI') throw datosInvalidos('Desde Digitalización todo pasa primero por Archivo Intermedio.')
          const responsable = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!responsable?.activo || !responsable.roles.some(esOperativo)) {
            throw datosInvalidos('Elige quién queda como responsable del Archivo, entre las personas activas del equipo.')
          }
          // Puede pasar toda la solicitud o solo algunos documentos (hay ingresos de cientos y lo que ya está listo no se retiene).
          const pendientes = almacen.datos.documentos.filter((d) => d.solicitudId === id && d.estado !== 'anulado' && d.estado !== 'publicado')
          const queDigitalizacion = pendientes.filter((d) => d.estado === 'por_digitalizar' || d.estado === 'en_digitalizacion')
          const pedidos = documentoIds ? new Set(documentoIds) : null
          const queVan = pedidos ? queDigitalizacion.filter((d) => pedidos.has(d.id)) : queDigitalizacion
          if (pedidos && (pedidos.size === 0 || queVan.length !== pedidos.size)) throw datosInvalidos('Marca documentos de esta solicitud que estén en Digitalización.')
          const idsQueVan = new Set(queVan.map((d) => d.id))
          const quedan = pedidos ? pendientes.length - queVan.length : 0
          // La caja y el contenedor del destino se eligen al enviar: valen para los documentos que pasan ahora.
          if (caja && solicitud.formato === 'fisico') {
            const motivo = motivoCajaDeOtraGerencia(almacen.datos.cajas, [caja.caja], solicitud.gerenciaId)
            if (motivo) throw datosInvalidos(motivo)
            const clave = 'archivo_intermedio'
            almacen.datos.documentos = almacen.datos.documentos.map((d) =>
              idsQueVan.has(d.id)
                ? { ...d, cajasPorEtapa: { ...d.cajasPorEtapa, [clave]: caja.caja.trim() }, contenedoresPorEtapa: { ...d.contenedoresPorEtapa, [clave]: caja.contenedor.trim() } }
                : d,
            )
          }
          const documentos = almacen.datos.documentos.filter((d) => idsQueVan.has(d.id))
          if (documentos.length === 0) throw datosInvalidos(`${solicitud.codigoGenerico}: no hay documentos en Digitalización para enviar.`)
          const nombreCampo = (campoId: Id) => almacen.datos.campos.find((c) => c.id === campoId)?.nombre ?? campoId
          for (const documento of documentos) {
            const suTipo = almacen.datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId)
            const problemas = problemasDeLosDatos(documento, suTipo, nombreCampo)
            if (!documento.pdf && exigePdf(suTipo, solicitud.formato)) problemas.push('Carga el PDF del documento en la pestaña Imagen.')
            if (solicitud.formato === 'fisico') problemas.push(...problemasDeLaCaja(documento, 'trabajo'), ...problemasDeLaCaja(documento, 'archivo_intermedio'))
            if (problemas.length > 0) throw datosInvalidos(`${documento.codigoDocumento ?? documento.codigoBarras}: ${problemas.join(' ')}`)
          }
          // Mientras queden documentos, la solicitud sigue donde está y con quien la digitaliza; con el último se cierra.
          if (quedan === 0) reemplazar({ ...solicitud, estado: 'completada', repartida: false, responsableId })
          auditar(solicitud.id, actor, {
            accion: quedan === 0 ? 'Envió la solicitud al Archivo' : 'Envió documentos al Archivo',
            valorAnterior: solicitud.estado,
            valorNuevo: quedan === 0 ? 'completada' : solicitud.estado,
            detalle: [
              resumenDelEnvio(documentos, actor),
              `Destino: ${ETIQUETAS_DESTINO_DE_ARCHIVO[destino]}. Responsable: ${responsable.nombre}.`,
              quedan > 0 && `${quedan === 1 ? 'Queda 1 documento' : `Quedan ${quedan} documentos`} en Digitalización.`,
            ]
              .filter(Boolean)
              .join(' '),
          })
          const ids = new Set(documentos.map((d) => d.id))
          // Queda en Archivo Intermedio, sin despachar.
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (ids.has(d.id) ? { ...d, estado: 'publicado' as const, destinoDeArchivo: destino, despachoExterno: null } : d))
          for (const documento of documentos) {
            const donde = caja && solicitud.formato === 'fisico' ? ` Caja ${caja.caja.trim()} · ${caja.contenedor.trim()}.` : ''
            auditor('documento', documento.id, actor, { accion: 'Pasó al Archivo', valorAnterior: documento.estado, valorNuevo: 'publicado', detalle: `Destino: ${ETIQUETAS_DESTINO_DE_ARCHIVO[destino]}.${donde}` })
          }
          if (solicitud.repartida && quedan > 0) reemplazar({ ...solicitud, ...acomodarReparto(solicitud, ids, responsableId) })
          anotarMovimientosEnCajas(almacen, auditor, antesDeMover, actor)
          return structuredClone(almacen.datos.solicitudes.find((s) => s.id === id) as Solicitud)
        }),
      )
    },

    async completarRegistro(id, actor) {
      const [solicitud] = await enGrupo([id], 'completar', actor, (actual, estado) => {
        exigirCantidad(actual)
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
