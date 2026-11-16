import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { ESTADOS_SOLICITUD, type EstadoSolicitud, type Gerencia, type Id, type Solicitud } from '@/modelo'

export const SIN_RESPONSABLE = 'sin_asignar'

/**
 * Los filtros viven en la URL: así el Inicio puede abrir la lista ya filtrada y
 * un enlace conserva lo que se está viendo.
 */
export interface CriteriosSolicitud {
  texto: string
  gerenciaId: Id | null
  estados: EstadoSolicitud[]
  /** Un usuario, `SIN_RESPONSABLE` o `null` para todos. */
  responsable: string | null
  desde: string
  hasta: string
  /** Solo las solicitudes que tienen documentos en borrador. Se elige en el filtro «Estado». */
  conBorradores?: boolean
}

export function leerCriterios(parametros: URLSearchParams): CriteriosSolicitud {
  const estados = (parametros.get('estado') ?? '')
    .split(',')
    .filter((estado): estado is EstadoSolicitud => (ESTADOS_SOLICITUD as readonly string[]).includes(estado))
  return {
    texto: parametros.get('q') ?? '',
    gerenciaId: parametros.get('gerencia'),
    estados,
    responsable: parametros.get('responsable'),
    desde: parametros.get('desde') ?? '',
    hasta: parametros.get('hasta') ?? '',
    conBorradores: parametros.get('borradores') === '1',
  }
}

export function hayCriterios(criterios: CriteriosSolicitud): boolean {
  return Boolean(
    criterios.texto ||
      criterios.gerenciaId ||
      criterios.estados.length > 0 ||
      criterios.responsable ||
      criterios.desde ||
      criterios.hasta ||
      criterios.conBorradores,
  )
}

/**
 * Con la API real, este filtro pasará al servidor. Aquí se aplica sobre la lista
 * que entrega el repositorio.
 */
export function filtrarSolicitudes(
  solicitudes: readonly Solicitud[],
  criterios: CriteriosSolicitud,
  gerencias: readonly Gerencia[],
  nombreUsuario: (id: Id) => string = () => '',
  /** Las solicitudes que tienen documentos en borrador, para el filtro «Con borradores». */
  conBorradores: ReadonlySet<Id> = new Set(),
): Solicitud[] {
  const conSubareas = criterios.gerenciaId ? idsConSubareas(criterios.gerenciaId, gerencias) : null
  const texto = normalizarTexto(criterios.texto)

  return solicitudes.filter((solicitud) => {
    if (conSubareas && !conSubareas.has(solicitud.gerenciaId)) return false
    if (criterios.conBorradores && !conBorradores.has(solicitud.id)) return false
    if (criterios.estados.length > 0 && !criterios.estados.includes(solicitud.estado)) return false
    if (criterios.responsable === SIN_RESPONSABLE && solicitud.responsableId !== null) return false
    if (criterios.responsable && criterios.responsable !== SIN_RESPONSABLE && solicitud.responsableId !== criterios.responsable) {
      return false
    }
    if (criterios.desde && solicitud.fechaRecepcion < criterios.desde) return false
    if (criterios.hasta && solicitud.fechaRecepcion > criterios.hasta) return false
    if (!texto) return true
    return normalizarTexto(
      [
        solicitud.codigoGenerico,
        solicitud.solicitante,
        solicitud.ubicacionTemporal ?? '',
        solicitud.observaciones ?? '',
        rutaGerencia(solicitud.gerenciaId, gerencias),
        solicitud.responsableId ? nombreUsuario(solicitud.responsableId) : '',
      ].join(' '),
    ).includes(texto)
  })
}

/** Cuántas se verían al elegir cada estado, con los demás filtros aplicados. */
export function contarPorEstado(
  solicitudes: readonly Solicitud[],
  criterios: CriteriosSolicitud,
  gerencias: readonly Gerencia[],
  nombreUsuario?: (id: Id) => string,
): Record<EstadoSolicitud, number> {
  const conteo = Object.fromEntries(ESTADOS_SOLICITUD.map((estado) => [estado, 0])) as Record<EstadoSolicitud, number>
  for (const solicitud of filtrarSolicitudes(solicitudes, { ...criterios, estados: [] }, gerencias, nombreUsuario)) {
    conteo[solicitud.estado] += 1
  }
  return conteo
}

/** La lista corta del acceso «Crear registro» del Inicio: busca por código, solicitante, gerencia y demás datos de la solicitud. */
export function filtrarSolicitudesPorRegistrar(solicitudes: readonly Solicitud[], texto: string, gerencias: readonly Gerencia[]): Solicitud[] {
  const criterios: CriteriosSolicitud = { texto, gerenciaId: null, estados: [], responsable: null, desde: '', hasta: '' }
  return filtrarSolicitudes(solicitudes, criterios, gerencias)
}
