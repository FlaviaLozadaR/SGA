import type { ActividadMedida } from './tiempos'
import type { FechaHoraISO, FechaISO, Id, NivelSeguridad, Rol } from './comunes'
import { esSolicitante, puede, esSupervisor, puedeAsignarSolicitudes, puedeCrearSolicitud, puedeRecibirSolicitudes } from './permisos'

/**
 * Único lugar que define los estados de la solicitud, qué transiciones se
 * permiten y quién puede hacer cada acción. Lo consultan las pantallas, para
 * deshabilitar, y los repositorios, para rechazar.
 */

export const ESTADOS_SOLICITUD = ['enviada', 'recibida', 'asignada', 'en_proceso', 'en_calidad', 'en_digitalizacion', 'completada', 'cancelada'] as const
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number]

export const FORMATOS_SOLICITUD = ['fisico', 'digital'] as const
export type FormatoSolicitud = (typeof FORMATOS_SOLICITUD)[number]

export const PRIORIDADES_SOLICITUD = ['estandar', 'prioritaria'] as const
export type PrioridadSolicitud = (typeof PRIORIDADES_SOLICITUD)[number]

/** Agrupa los documentos que llegan juntos, con un código genérico. */
/** Lo que se anota al recoger los documentos físicos: cuándo, quién los recogió y, si hace falta, una observación. */
export interface RecoleccionFisica {
  fechaHora: FechaHoraISO
  recolectadoPorId: Id
  observacion: string | null
}

/** Acción que queda en el historial al corregir la recolección. No es un avance del flujo: no reinicia el tiempo de la etapa. */
export const ACCION_CORREGIR_RECOLECCION = 'Corrigió la fecha de recolección'

/** Qué se lee cuando una solicitud no tiene responsable: en Control de Calidad es lo normal, la ven los Supervisores. */
export const textoSinResponsable = (solicitud: { estado: EstadoSolicitud }): string => (solicitud.estado === 'en_calidad' ? 'Supervisores (sin responsable único)' : 'Pendiente de asignar')

/** Por qué se demoró una etapa. Lista de ejemplo, editable; «Otro» exige explicar. */
export const MOTIVOS_DE_DEMORA = [
  'Documento deteriorado',
  'Caja mal etiquetada',
  'Faltan páginas',
  'Información incompleta',
  'Sistema caído',
  'Otro',
] as const

/** Una incidencia anotada en una etapa. Solo se agregan. */
export interface ObservacionDeEtapa {
  id: Id
  /** La etapa en la que estaba la solicitud al anotarla. */
  etapa: string
  motivo: string
  texto: string
  porId: Id
  fecha: FechaHoraISO
}

export interface Solicitud {
  id: Id
  /** `AAAA-NNNN`. Lo genera el sistema; nunca se escribe a mano. */
  codigoGenerico: string
  fechaRecepcion: FechaISO
  gerenciaId: Id
  solicitante: string
  /** Usuario del sistema que la pidió; `null` si quien la pidió no tiene usuario. */
  solicitanteId: Id | null
  tipoDocumentalIds: Id[]
  /** Documentos que llegaron o se esperan; pueden ser más que los ya registrados. */
  cantidadDocumentos: number
  formato: FormatoSolicitud
  /** Nivel de seguridad predominante. */
  nivelSeguridad: NivelSeguridad
  responsableId: Id | null
  estado: EstadoSolicitud
  /** Sus documentos están en etapas distintas porque se enviaron solo algunos (ver `modelo/reparto`). */
  repartida?: boolean
  /** Vagón donde esperan los documentos. */
  ubicacionTemporal: string | null
  observaciones: string | null
  /** Qué tan rápido se debe atender: estándar (24 h) o prioritaria (el mismo día). Las anteriores no la traen: eran estándar. */
  prioridad?: PrioridadSolicitud
  /** Nombres de los archivos que quien entrega sube cuando el documento es digital. */
  archivosEntregados?: string[]
  motivoCancelacion: string | null
  /** Solo en las físicas, una vez recogidas. */
  recoleccion?: RecoleccionFisica | null
  /** Quien trabajó la solicitud en Producción: queda preseleccionado al enviarla a Digitalización. */
  responsableDeProduccionId?: Id | null
  /** Si Control de Calidad la devolvió a Producción: por qué, quién y cuándo. Se borra al volver a enviarla. */
  devolucionDeCalidad?: { motivo: string; porId: Id; fecha: string } | null
  /** El Supervisor que dio la solicitud por conforme en Control de Calidad: se pide para que pueda salir de ahí. */
  verificacionDeCalidad?: { porId: Id; fecha: string } | null
  /** Los Supervisores que la atendieron en Control de Calidad: se anota al terminar (allí no hay un responsable). */
  atendidaEnCalidadPorIds?: Id[]
  /** Solo en las digitales: el folio escrito a mano, por si la cuenta automática de documentos no es la correcta. */
  folioCorregido?: string | null
  /** Observaciones del procesamiento: lo que demoró cada etapa. */
  incidencias?: ObservacionDeEtapa[]
  /** Minutos estándar fijados para esta solicitud, por etapa; lo que no está se calcula por sus documentos. */
  estandares?: Partial<Record<ActividadMedida, number>>
  /** Cuándo quedaron todos sus documentos en cajas cerradas (o en Archivo Final); `null` si dejó de estarlo. */
  organizada?: { porId: Id; fecha: FechaHoraISO } | null
}

export const ACCIONES_SOLICITUD = [
  'recibir',
  'asignar',
  'cambiar_ubicacion',
  'cancelar',
  'comenzar_registro',
  'completar',
  'reabrir',
  'enviar_a_calidad',
  'enviar_a_digitalizacion',
  'devolver_a_produccion',
  'enviar_a_archivo',
] as const
export type AccionSolicitud = (typeof ACCIONES_SOLICITUD)[number]

/** Para cada acción: desde qué estados se puede hacer y a qué estado lleva. */
export const TRANSICIONES_SOLICITUD: Record<AccionSolicitud, Partial<Record<EstadoSolicitud, EstadoSolicitud>>> = {
  recibir: { enviada: 'recibida' },
  // Asignar a quien recoge (o, en lo digital, a quien lo trabaja) no cambia la etapa: la física sigue en Recolección hasta que se recoge.
  asignar: { enviada: 'enviada', recibida: 'asignada', asignada: 'asignada', en_proceso: 'en_proceso' },
  cambiar_ubicacion: { enviada: 'enviada', recibida: 'recibida', asignada: 'asignada', en_proceso: 'en_proceso' },
  // Con el registro en marcha se puede cancelar solo si todos sus documentos siguen en borrador (lo exige el servicio); sus borradores se anulan.
  cancelar: { enviada: 'cancelada', recibida: 'cancelada', asignada: 'cancelada', en_proceso: 'cancelada' },
  // Al guardar el primer documento en Ingreso, la solicitud pasa sola a Producción.
  comenzar_registro: { recibida: 'en_proceso', asignada: 'en_proceso', en_proceso: 'en_proceso' },
  completar: { en_proceso: 'en_digitalizacion' },
  // Producción → Control de Calidad: la pasa quien la trabajó, y la revisa el Supervisor que se elija.
  enviar_a_calidad: { en_proceso: 'en_calidad' },
  // Control de Calidad → Digitalización: la pasa el Supervisor que la revisó.
  enviar_a_digitalizacion: { en_calidad: 'en_digitalizacion' },
  // Control de Calidad → Producción: con demasiados errores, un Supervisor devuelve la solicitud completa.
  devolver_a_produccion: { en_calidad: 'en_proceso' },
  // Digitalización → Archivo: la pasa quien digitalizó (el responsable) o el Supervisor.
  enviar_a_archivo: { en_digitalizacion: 'completada' },
  // Faltó subir algo: el registro vuelve a abrirse mientras la solicitud no esté terminada (completada).
  reabrir: { en_digitalizacion: 'en_proceso' },
}

export function puedeAplicar(accion: AccionSolicitud, estado: EstadoSolicitud): boolean {
  return TRANSICIONES_SOLICITUD[accion][estado] !== undefined
}

/** Estado resultante, o `null` si la acción no se permite desde ese estado. */
export function estadoTras(accion: AccionSolicitud, estado: EstadoSolicitud): EstadoSolicitud | null {
  return TRANSICIONES_SOLICITUD[accion][estado] ?? null
}

/** Quién hace la acción. Con la API real saldrá de la sesión, no del cliente. */
export interface Actor {
  usuarioId: Id
  rol: Rol
  /** Un Auxiliar que el Supervisor designó de reemplazo: puede asignar solicitudes mientras dure. */
  esReemplazo?: boolean
}

/**
 * Estado con el que nace una solicitud. `null`: ese rol no puede crearla. Lo físico pasa siempre por Recolección, lo cree quien lo
 * cree; lo digital que carga el equipo de archivo ya está recibido.
 */
export function estadoInicialPara(rol: Rol, formato?: Solicitud['formato']): EstadoSolicitud | null {
  if (puede('pedir_documentos', rol)) return 'enviada'
  if (!puedeCrearSolicitud(rol)) return null
  return formato === 'fisico' ? 'enviada' : 'recibida'
}

/** `null` si todavía se puede agregar un documento; si no, por qué. Cuántos son lo decide el Supervisor. */
export function motivoSinCupo(solicitud: Pick<Solicitud, 'codigoGenerico' | 'cantidadDocumentos'>, registrados: number): string | null {
  const declarados = solicitud.cantidadDocumentos
  if (declarados <= 0 || registrados < declarados) return null
  return `${solicitud.codigoGenerico} ya tiene ${declarados === 1 ? 'registrado el documento' : `registrados los ${declarados} documentos`} de la entrega: no se pueden agregar más. Si son más, el Supervisor corrige la cantidad.`
}

/**
 * Para pasar de etapa tienen que estar registrados exactamente los documentos declarados. `null` si ya lo están (o si la solicitud
 * no declara cantidad); si no, por qué no puede avanzar.
 */
export function motivoCantidadIncompleta(solicitud: Pick<Solicitud, 'codigoGenerico' | 'cantidadDocumentos'>, registrados: number): string | null {
  const declarados = solicitud.cantidadDocumentos
  if (declarados <= 0 || registrados === declarados) return null
  return `${solicitud.codigoGenerico} tiene ${registrados} de ${declarados} documentos: para pasar de etapa deben ser exactamente ${declarados}. Si la cantidad está mal, la corrige el Supervisor.`
}

function rolPuede(accion: AccionSolicitud, solicitud: Solicitud, actor: Actor): boolean {
  switch (accion) {
    case 'asignar':
      return puedeAsignarSolicitudes(actor.rol, actor.esReemplazo)
    case 'cancelar':
      if (puede('recibir_solicitud', actor.rol)) return true
      // Quien pidió la solicitud puede retirarla mientras nadie la recibió.
      return esSolicitante(actor.rol) && solicitud.solicitanteId === actor.usuarioId && solicitud.estado === 'enviada'
    case 'recibir':
    case 'cambiar_ubicacion':
      return puedeRecibirSolicitudes(actor.rol)
    case 'comenzar_registro':
    case 'completar':
    case 'reabrir':
      // Cualquier Supervisor puede registrar, cerrar o reabrir el registro, sea o no el responsable asignado.
      return puede('registrar_documentos', actor.rol)
    case 'enviar_a_digitalizacion':
    case 'devolver_a_produccion':
      return esSupervisor(actor.rol)
    case 'enviar_a_archivo':
      return esSupervisor(actor.rol) || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)
    case 'enviar_a_calidad':
      // La pasa a Calidad quien la trabajó (el responsable) o el Supervisor.
      return esSupervisor(actor.rol) || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)
  }
}

/** ¿Este actor puede hacer esta acción sobre esta solicitud, en su estado actual? */
export function puedeEjecutar(accion: AccionSolicitud, solicitud: Solicitud, actor: Actor): boolean {
  return puedeAplicar(accion, solicitud.estado) && rolPuede(accion, solicitud, actor)
}

/** Explica en lenguaje claro por qué no se puede. `null` si sí se puede. */
export function motivoNoPermitido(accion: AccionSolicitud, solicitud: Solicitud, actor: Actor): string | null {
  if (puedeEjecutar(accion, solicitud, actor)) return null
  if (!rolPuede(accion, solicitud, actor)) return 'Tu rol no permite hacer esta acción en esta solicitud.'
  return MOTIVOS_POR_ACCION[accion]
}

const MOTIVOS_POR_ACCION: Record<AccionSolicitud, string> = {
  recibir: 'Solo se puede recibir una solicitud enviada.',
  asignar: 'Solo se puede asignar una solicitud recibida o en curso.',
  cambiar_ubicacion: 'No se cambia la ubicación de una solicitud en digitalización, completada o cancelada.',
  cancelar: 'Solo se puede cancelar antes de que termine el registro.',
  comenzar_registro: 'Solo se puede registrar una solicitud que ya ingresó (recibida, asignada o en proceso).',
  completar: 'Solo se puede finalizar el registro de una solicitud en proceso.',
  reabrir: 'Solo se puede reabrir el registro de una solicitud que está en digitalización: si ya está completada, no se reabre.',
  enviar_a_calidad: 'Solo se puede enviar a Control de Calidad una solicitud que está en Producción.',
  enviar_a_digitalizacion: 'Solo se puede enviar a Digitalización una solicitud que está en Control de Calidad.',
  devolver_a_produccion: 'Solo se puede devolver una solicitud que está en Control de Calidad.',
  enviar_a_archivo: 'Solo se puede enviar al Archivo una solicitud que está en Digitalización.',
}

/** Quién puede abrir el detalle de una solicitud. */
export function puedeVerSolicitud(solicitud: Solicitud, actor: Actor): boolean {
  if (actor.rol === 'usuario') return solicitud.solicitanteId === actor.usuarioId
  // El Gestor ve las entregas de su Gerencia: la pantalla ya le muestra solo esas.
  if (actor.rol === 'gestor') return true
  // El Administrador la puede ver (y crear sus documentos), pero no recibirla, asignarla ni cerrar su registro.
  return puede('registrar_documentos', actor.rol) || puede('crear_documentos', actor.rol)
}

/** Lo físico debe estar en algún vagón; lo solo digital no ocupa lugar. */
export const requiereUbicacion = (formato: FormatoSolicitud) => formato !== 'digital'
