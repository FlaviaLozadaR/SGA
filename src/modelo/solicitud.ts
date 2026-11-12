import type { FechaISO, Id, NivelSeguridad, Rol } from './comunes'

/**
 * Único lugar que define los estados de la solicitud, qué transiciones se
 * permiten y quién puede hacer cada acción. Lo consultan las pantallas, para
 * deshabilitar, y los repositorios, para rechazar.
 */

export const ESTADOS_SOLICITUD = ['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion', 'completada', 'cancelada'] as const
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number]

export const FORMATOS_SOLICITUD = ['fisico', 'digital', 'mixto'] as const
export type FormatoSolicitud = (typeof FORMATOS_SOLICITUD)[number]

/** Agrupa los documentos que llegan juntos, con un código genérico. */
export interface Solicitud {
  id: Id
  /** `SOL-AAAA-NNNN`. Lo genera el sistema; nunca se escribe a mano. */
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
  /** Vagón donde esperan los documentos. */
  ubicacionTemporal: string | null
  observaciones: string | null
  motivoCancelacion: string | null
}

export const ACCIONES_SOLICITUD = [
  'recibir',
  'asignar',
  'cambiar_ubicacion',
  'cancelar',
  'comenzar_registro',
  'completar',
  'reabrir',
] as const
export type AccionSolicitud = (typeof ACCIONES_SOLICITUD)[number]

/** Para cada acción: desde qué estados se puede hacer y a qué estado lleva. */
export const TRANSICIONES_SOLICITUD: Record<AccionSolicitud, Partial<Record<EstadoSolicitud, EstadoSolicitud>>> = {
  recibir: { enviada: 'recibida' },
  // Reasignar no cambia el estado.
  asignar: { recibida: 'asignada', asignada: 'asignada', en_proceso: 'en_proceso' },
  cambiar_ubicacion: { enviada: 'enviada', recibida: 'recibida', asignada: 'asignada', en_proceso: 'en_proceso' },
  // Con el registro en marcha ya hay documentos: no se cancela la solicitud entera.
  cancelar: { enviada: 'cancelada', recibida: 'cancelada', asignada: 'cancelada' },
  comenzar_registro: { asignada: 'en_proceso', en_proceso: 'en_proceso' },
  completar: { en_proceso: 'en_digitalizacion' },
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
}

/** Estado con el que nace una solicitud, según quién la crea. `null`: ese rol no puede crearla. */
export function estadoInicialPara(rol: Rol): EstadoSolicitud | null {
  if (rol === 'usuario_final') return 'enviada'
  if (rol === 'archivo_central') return 'recibida'
  return null
}

function rolPuede(accion: AccionSolicitud, solicitud: Solicitud, actor: Actor): boolean {
  switch (accion) {
    case 'recibir':
    case 'asignar':
    case 'cambiar_ubicacion':
      return actor.rol === 'archivo_central'
    case 'cancelar':
      if (actor.rol === 'archivo_central') return true
      // Quien pidió la solicitud puede retirarla mientras Archivo no la recibió.
      return actor.rol === 'usuario_final' && solicitud.solicitanteId === actor.usuarioId && solicitud.estado === 'enviada'
    case 'comenzar_registro':
      return actor.rol === 'produccion' && solicitud.responsableId === actor.usuarioId
    case 'completar':
    case 'reabrir':
      // La persona de Producción responsable cierra el registro al terminar, y es quien puede reabrirlo.
      return actor.rol === 'produccion' && solicitud.responsableId === actor.usuarioId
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
  cancelar: 'Solo se puede cancelar antes de que empiece el registro.',
  comenzar_registro: 'Solo se puede registrar una solicitud asignada o en proceso.',
  completar: 'Solo se puede finalizar el registro de una solicitud en proceso.',
  reabrir: 'Solo se puede reabrir el registro de una solicitud que está en digitalización: si ya está completada, no se reabre.',
}

/** Quién puede abrir el detalle de una solicitud. */
export function puedeVerSolicitud(solicitud: Solicitud, actor: Actor): boolean {
  switch (actor.rol) {
    case 'archivo_central':
      return true
    case 'produccion':
      return solicitud.responsableId === actor.usuarioId
    case 'usuario_final':
      return solicitud.solicitanteId === actor.usuarioId
    default:
      return false
  }
}

/** Lo físico debe estar en algún vagón; lo solo digital no ocupa lugar. */
export const requiereUbicacion = (formato: FormatoSolicitud) => formato !== 'digital'
