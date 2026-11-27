import type { Documento, EventoHistorial, Id } from '@/modelo'

/**
 * El historial de una solicitud en pocas líneas: sus cambios de etapa y lo importante, las modificaciones de documentos una por
 * una (con quién las hizo) y lo repetido de los documentos junto en una sola línea. No cambia la bitácora: solo cómo se lee.
 */
export interface LineaDeHistorial {
  id: string
  /** Cuándo; en una línea que junta varios eventos, cuándo fue el primero. */
  fecha: string
  /** El último, si la línea junta varios y no fueron a la misma hora. */
  hasta?: string
  titulo: string
  usuarioId: Id
  detalle?: string
  /** Alguien modificó un documento ya guardado: se destaca. */
  esModificacion: boolean
}

const EDICIONES = ['Actualizó el borrador', 'Corrigió el documento']
/** Los movimientos entre cajas se ven todos, sin juntar. */
const MOVIMIENTOS = ['Movido de caja', 'Sacado de su caja', 'Despachó a Archivo Externo']
/** Lo que ya cuenta el cambio de etapa de la solicitud, y lo que no hace falta ver aquí. */
const SE_OMITEN = ['Imprimió etiqueta', 'Siguió a su documento principal', 'Pasó a Control de Calidad', 'Pasó a Digitalización', 'Pasó al Archivo', 'Volvió a Producción desde Control de Calidad']

const NOMBRES_DE_SOLICITUD: Record<string, string> = { 'Comenzó el registro': 'Terminó el ingreso: pasó a Producción' }

const VARIOS: Record<string, (n: number) => string> = {
  'Creó el borrador': (n) => `Registró ${n} documentos`,
  'Registró el documento': (n) => `Registró ${n} documentos`,
  'Envió a digitalización': (n) => `Envió ${n} documentos a Digitalización`,
  'Subió el archivo a su caja': (n) => `Subió el archivo de ${n} documentos`,
  'Envió a calidad': (n) => `Envió ${n} documentos a Calidad`,
  'Aprobó el lote: publicado': (n) => `Aprobó y publicó ${n} documentos`,
  'Despachó a Archivo Externo': (n) => `Envió ${n} documentos a Archivo Externo`,
  'Cargó el PDF': (n) => `Cargó el PDF de ${n} documentos`,
}

/** El folio es de la solicitud y se anota al pasar de etapa: cambiar solo eso no es modificar el documento. */
const soloElFolio = (evento: EventoHistorial) => /^Cambió 1 campo: Folio$/.test(evento.detalle ?? '')

export function resumirHistorial(
  eventosSolicitud: readonly EventoHistorial[],
  eventosDocumento: readonly EventoHistorial[],
  documentos: readonly Pick<Documento, 'id' | 'codigoDocumento' | 'codigoBarras'>[],
  tipoDe: (documentoId: Id) => string,
): LineaDeHistorial[] {
  const codigoDe = new Map(documentos.map((d) => [d.id, d.codigoDocumento ?? d.codigoBarras]))
  const lineas: LineaDeHistorial[] = eventosSolicitud.map((e) => ({
    id: e.id,
    fecha: e.fecha,
    titulo: NOMBRES_DE_SOLICITUD[e.accion] ?? e.accion,
    usuarioId: e.usuarioId,
    ...(e.detalle ? { detalle: e.detalle } : {}),
    esModificacion: false,
  }))

  const grupos = new Map<string, EventoHistorial[]>()
  for (const evento of eventosDocumento) {
    if (SE_OMITEN.includes(evento.accion)) continue
    if (MOVIMIENTOS.includes(evento.accion)) {
      lineas.push({
        id: evento.id,
        fecha: evento.fecha,
        titulo: `${evento.accion} (${codigoDe.get(evento.entidadId) ?? evento.entidadId})`,
        usuarioId: evento.usuarioId,
        detalle: [`${evento.valorAnterior ?? 'Sin caja'} → ${evento.valorNuevo ?? 'Sin caja'}`, evento.detalle].filter(Boolean).join(' · '),
        esModificacion: false,
      })
      continue
    }
    if (EDICIONES.includes(evento.accion)) {
      if (soloElFolio(evento)) continue
      lineas.push({
        id: evento.id,
        fecha: evento.fecha,
        titulo: `Documento modificado (${codigoDe.get(evento.entidadId) ?? evento.entidadId})`,
        usuarioId: evento.usuarioId,
        detalle: [tipoDe(evento.entidadId), evento.detalle].filter(Boolean).join(' · '),
        esModificacion: true,
      })
      continue
    }
    // La misma acción, de la misma persona, el mismo día: una sola línea.
    const clave = `${evento.accion}|${evento.usuarioId}|${evento.fecha.slice(0, 10)}`
    grupos.set(clave, [...(grupos.get(clave) ?? []), evento])
  }

  for (const eventos of grupos.values()) {
    const ordenados = [...eventos].sort((a, b) => a.fecha.localeCompare(b.fecha))
    const primero = ordenados[0]!
    const ultimo = ordenados.at(-1)!
    const cuantos = new Set(ordenados.map((e) => e.entidadId)).size
    const detalles = new Set(ordenados.map((e) => e.detalle ?? ''))
    const detalle = cuantos === 1 ? [tipoDe(primero.entidadId), primero.detalle].filter(Boolean).join(' · ') : detalles.size === 1 ? primero.detalle : undefined
    lineas.push({
      id: primero.id,
      fecha: primero.fecha,
      ...(ultimo.fecha !== primero.fecha ? { hasta: ultimo.fecha } : {}),
      titulo: cuantos === 1 ? `${primero.accion} (${codigoDe.get(primero.entidadId) ?? primero.entidadId})` : (VARIOS[primero.accion]?.(cuantos) ?? `${primero.accion} · ${cuantos} documentos`),
      usuarioId: primero.usuarioId,
      ...(detalle ? { detalle } : {}),
      esModificacion: false,
    })
  }
  return lineas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
}
