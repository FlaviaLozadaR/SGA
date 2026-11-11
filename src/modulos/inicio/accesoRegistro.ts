import type { Documento, Solicitud } from '@/modelo'
import type { Destino } from '@/navegacion/destinos'
import { documentosDeLaEntrega } from '../solicitudes/avance'

/** Solicitudes que Producción puede registrar: las que tiene asignadas o ya en proceso. */
export const ESTADOS_SOLICITUD_POR_REGISTRAR = ['asignada', 'en_proceso'] as const

/**
 * A dónde lleva el acceso directo «Crear registro» para una solicitud: a su primer borrador pendiente
 * (`/registro?solicitud=…&documento=…`) o, si no hay borradores, a un documento nuevo de esa solicitud.
 * Es el mismo criterio con el que la pantalla de registro elige por dónde seguir.
 */
export function destinoDeCrearRegistro(solicitud: Pick<Solicitud, 'id' | 'codigoGenerico'>, documentos: readonly Documento[]): Destino {
  const borrador = documentosDeLaEntrega(documentos.filter((d) => d.solicitudId === solicitud.id))
    .filter((d) => d.estado === 'borrador')
    .sort((a, b) => a.id.localeCompare(b.id))[0]
  return {
    pantallaId: 'registro',
    filtros: borrador ? { solicitud: solicitud.codigoGenerico, documento: borrador.id } : { solicitud: solicitud.codigoGenerico },
  }
}
