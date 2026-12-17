import type { Actor, EntidadAuditada, EventoHistorial, Id } from '@/modelo'
import { ErrorServicio } from '../errores'
import type { Almacen } from './almacen'

/** Lo que comparten los repositorios que escriben: errores claros y la bitácora. */

export const accionNoPermitida = (mensaje: string) => new ErrorServicio('accion_no_permitida', mensaje)
export const datosInvalidos = (mensaje: string) => new ErrorServicio('datos_invalidos', mensaje)
export const noEncontrado = (mensaje: string) => new ErrorServicio('no_encontrado', mensaje)

export type EventoSinId = Omit<EventoHistorial, 'id' | 'entidad' | 'entidadId' | 'usuarioId' | 'fecha'>

export type Auditor = (entidad: EntidadAuditada, entidadId: Id, actor: Actor, evento: EventoSinId) => void

/**
 * La bitácora solo agrega; nunca se edita. El id sigue el orden de llegada, sin empates aunque
 * coincida la hora. Debe llamarse dentro de una transacción del almacén.
 */
export function crearAuditor(almacen: Almacen, ahora: () => string): Auditor {
  return (entidad, entidadId, actor, evento) => {
    const historial = almacen.datos.historial
    const ultimo = historial.reduce((maximo, e) => Math.max(maximo, Number(e.id.slice(2)) || 0), 0)
    almacen.datos.historial = [
      ...historial,
      {
        id: `h-${String(ultimo + 1).padStart(5, '0')}`,
        entidad,
        entidadId,
        usuarioId: actor.usuarioId,
        fecha: ahora(),
        ...evento,
      },
    ]
  }
}
