import type { Documento } from './flujo'
import type { EstadoSolicitud, Solicitud } from './solicitud'

/**
 * Envíos por documento: de una solicitud pueden pasar a la siguiente etapa solo algunos. Mientras sus documentos estén en etapas
 * distintas, la solicitud está «repartida»: conserva su código, y cada documento se rige por la etapa en la que está él y por
 * quien quedó a cargo de ese envío. Una solicitud sin repartir se comporta como siempre.
 */
export type EtapaDeEnvio = 'en_proceso' | 'en_calidad' | 'en_digitalizacion' | 'completada'

const ORDEN: readonly EtapaDeEnvio[] = ['en_proceso', 'en_calidad', 'en_digitalizacion', 'completada']

/** En qué etapa (dicho como estado de solicitud) está un documento; `null` si está anulado. */
export function etapaDeEnvioDe(documento: Pick<Documento, 'estado'>): EtapaDeEnvio | null {
  switch (documento.estado) {
    case 'borrador':
    case 'observado_datos':
      return 'en_proceso'
    case 'en_calidad':
      return 'en_calidad'
    case 'por_digitalizar':
    case 'en_digitalizacion':
    case 'observado_imagen':
      return 'en_digitalizacion'
    case 'publicado':
      return 'completada'
    default:
      return null
  }
}

/** La solicitud va donde esté su documento más atrasado. `repartida` si no están todos en la misma etapa (lo ya archivado no cuenta aparte). */
export function repartoDe(documentos: readonly Pick<Documento, 'estado'>[]): { estado: EtapaDeEnvio; repartida: boolean } | null {
  const etapas = new Set(documentos.flatMap((d) => etapaDeEnvioDe(d) ?? []))
  const estado = ORDEN.find((e) => etapas.has(e))
  if (!estado) return null
  return { estado, repartida: [...etapas].filter((e) => e !== 'completada').length > 1 }
}

/** La solicitud tal como vale para un documento: en una repartida, con la etapa y el responsable de ese documento. */
export function solicitudSegunDocumento<S extends Solicitud>(solicitud: S, documento: Pick<Documento, 'estado' | 'responsableDeEtapaId'> | null | undefined): S {
  if (!solicitud.repartida || !documento) return solicitud
  const estado: EstadoSolicitud | null = etapaDeEnvioDe(documento)
  if (!estado) return solicitud
  const responsableId = documento.responsableDeEtapaId !== undefined ? documento.responsableDeEtapaId : solicitud.responsableId
  return { ...solicitud, estado, responsableId }
}
