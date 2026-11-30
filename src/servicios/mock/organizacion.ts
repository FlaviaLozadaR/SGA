import { contenedorEnCaja, type Actor, type Id, type Solicitud } from '@/modelo'
import type { Almacen } from './almacen'
import type { Auditor } from './escritura'

/** Los documentos físicos de una solicitud ya cerrada que todavía no están en una caja cerrada ni en Archivo Externo. */
export function faltanPorOrganizar(almacen: Almacen, solicitud: Solicitud): number {
  return almacen.datos.documentos.filter(
    (d) => d.solicitudId === solicitud.id && d.estado !== 'anulado' && !d.despachoExterno && !almacen.datos.cajas.some((c) => c.cierre && contenedorEnCaja(c, d) !== null),
  ).length
}

/**
 * Una solicitud queda organizada cuando, ya cerrada en Digitalización, todos sus documentos están en cajas cerradas (o en
 * Archivo Externo). Si una caja se reabre, deja de estarlo. Se llama dentro de la transacción que cambió algo.
 */
export function actualizarOrganizadas(almacen: Almacen, auditor: Auditor, solicitudIds: Iterable<Id>, actor: Actor): void {
  for (const id of new Set(solicitudIds)) {
    const solicitud = almacen.datos.solicitudes.find((s) => s.id === id)
    if (!solicitud || solicitud.formato === 'digital') continue
    const organizada = solicitud.estado === 'completada' && almacen.datos.documentos.some((d) => d.solicitudId === id && d.estado !== 'anulado') && faltanPorOrganizar(almacen, solicitud) === 0
    if (organizada === Boolean(solicitud.organizada)) continue
    auditor('solicitud', id, actor, { accion: organizada ? 'Quedó organizada' : 'Dejó de estar organizada', valorAnterior: null, valorNuevo: organizada ? 'Todos sus documentos en cajas cerradas' : null })
    const marca = organizada ? { porId: actor.usuarioId, fecha: almacen.datos.historial.at(-1)!.fecha } : null
    almacen.datos.solicitudes = almacen.datos.solicitudes.map((s) => (s.id === id ? { ...s, organizada: marca } : s))
  }
}
