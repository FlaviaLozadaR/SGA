import type { Documento } from './flujo'
import { esArchivoIntermedio } from './documento'
import type { FechaISO, Id, Rol } from './comunes'

/**
 * Préstamo: alguien pide prestado un documento físico que está en Archivo Intermedio. El pedido no mueve la solicitud ni el
 * documento en el flujo: el documento sigue en su caja y queda marcado como «prestado» hasta que vuelve. Mientras tanto no se
 * despacha a Archivo Final. Plazos y aprobación del jefe están por confirmar: no hay reglas fijas.
 */
export const ESTADOS_PRESTAMO = ['por_atender', 'preparando', 'entregado', 'devuelto', 'cancelado'] as const
export type EstadoPrestamo = (typeof ESTADOS_PRESTAMO)[number]

export const ETIQUETAS_ESTADO_PRESTAMO: Record<EstadoPrestamo, string> = {
  por_atender: 'Por atender',
  preparando: 'Preparando',
  entregado: 'Entregado',
  devuelto: 'Devuelto',
  cancelado: 'Cancelado',
}

/** Estados en que el pedido sigue abierto: sus documentos están (o van a estar) fuera de su caja. */
export const ESTADOS_PRESTAMO_ABIERTOS: readonly EstadoPrestamo[] = ['por_atender', 'preparando', 'entregado']

/** Cómo va cada documento del pedido mientras Archivo lo reúne. */
export type EstadoItemDePrestamo = 'pendiente' | 'listo' | 'no_disponible'

export const ETIQUETAS_ESTADO_ITEM_PRESTAMO: Record<EstadoItemDePrestamo, string> = {
  pendiente: 'Por buscar',
  listo: 'Completo',
  no_disponible: 'Incompleto',
}

export interface ItemDePrestamo {
  documentoId: Id
  estado: EstadoItemDePrestamo
  /** Por qué no se pudo prestar («falta la hoja 4»); solo con `no_disponible`. */
  motivo: string | null
}

export interface Prestamo {
  id: Id
  /** `PRE-0007`: lo asigna el sistema. */
  codigo: string
  solicitanteId: Id
  /** Para qué lo necesita; opcional. */
  motivo: string
  /** Fecha y hora del pedido. */
  fechaPedido: FechaISO
  estado: EstadoPrestamo
  items: ItemDePrestamo[]
  /** Quién del equipo de archivo lo tomó. */
  atendidoPorId: Id | null
  /** Adónde fue prestado (oficina, gerencia, piso) y quién lo recibió; al entregar. */
  destino: string | null
  recibidoPor: string | null
  fechaEntrega: FechaISO | null
  fechaDevolucion: FechaISO | null
}

export const FORMATO_CODIGO_PRESTAMO = /^PRE-\d{4,}$/

export function siguienteCodigoDePrestamo(existentes: readonly string[]): string {
  const mayor = existentes.reduce((m, c) => Math.max(m, Number(/^PRE-(\d+)$/.exec(c)?.[1] ?? 0)), 0)
  return `PRE-${String(mayor + 1).padStart(4, '0')}`
}

/** Atienden los pedidos, entregan y reciben la devolución: el equipo de archivo. */
export const puedeAtenderPrestamos = (rol: Rol): boolean => rol === 'colaborador' || rol === 'auxiliar' || rol === 'administrador'

export const prestamoEstaAbierto = (prestamo: Pick<Prestamo, 'estado'>): boolean => ESTADOS_PRESTAMO_ABIERTOS.includes(prestamo.estado)

/**
 * El pedido abierto que tiene este documento, si lo hay. Un documento que Archivo marcó como no disponible ya no cuenta:
 * volvió a su caja o nunca salió.
 */
export function prestamoActivoDe(documentoId: Id, prestamos: readonly Prestamo[]): Prestamo | undefined {
  return prestamos.find((p) => prestamoEstaAbierto(p) && p.items.some((i) => i.documentoId === documentoId && i.estado !== 'no_disponible'))
}

/**
 * Sin el permiso «Ver imagen», la persona puede ver y descargar lo que pidió prestado mientras lo tiene: desde que Archivo se
 * lo entrega hasta que se registra la devolución.
 */
export function documentosEntregadosA(usuarioId: Id, prestamos: readonly Prestamo[]): Set<Id> {
  const suyos = prestamos.filter((p) => p.solicitanteId === usuarioId && p.estado === 'entregado')
  return new Set(suyos.flatMap((p) => p.items.filter((i) => i.estado !== 'no_disponible').map((i) => i.documentoId)))
}

/**
 * Un físico se puede pedir si está en Archivo Intermedio y no está en otro pedido abierto. Un digital (se pide «acceso»: verlo y
 * descargarlo) si ya está archivado; como no hay un solo original, lo que otros hayan pedido no estorba.
 */
export function motivoNoSePuedePedir(documento: Pick<Documento, 'estado' | 'despachoExterno' | 'formato' | 'id'>, prestamos: readonly Prestamo[], solicitanteId?: Id): string | null {
  if (documento.estado === 'anulado') return 'El documento está anulado.'
  if (documento.formato === 'digital') {
    if (documento.estado !== 'publicado') return 'Todavía no está archivado.'
    const suyo = prestamoActivoDe(documento.id, prestamos.filter((p) => p.solicitanteId === solicitanteId))
    return suyo ? `Ya está en tu pedido ${suyo.codigo}.` : null
  }
  if (documento.despachoExterno) return 'Ya está en Archivo Final.'
  if (!esArchivoIntermedio(documento)) return 'Todavía no llegó al Archivo Intermedio.'
  const activo = prestamoActivoDe(documento.id, prestamos)
  if (activo) return `Ya está en el pedido ${activo.codigo} (${ETIQUETAS_ESTADO_PRESTAMO[activo.estado].toLowerCase()}).`
  return null
}

/**
 * Lo que se muestra del recorrido de un pedido, en orden. Los cambios de responsable no se acumulan: solo se ve quien
 * lo tiene ahora. El historial guardado no se toca.
 */
export function recorridoDelPedido<E extends { id: string; fecha: string; accion: string; detalle?: string }>(eventos: readonly E[], atiende: string | null): E[] {
  const ordenados = eventos
    // La revisión de cada documento (anotada en datos guardados antes) no es un paso del pedido.
    .filter((e) => !/^(Reunió el documento|Marcó el documento|Volvió a poner el documento)/.test(e.accion))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
  const esAsignacion = (e: E) => e.accion === 'Asignó el préstamo' || e.accion === 'Dejó el préstamo sin asignar'
  const empezo = ordenados.some((e) => e.accion === 'Empezó a preparar el préstamo')
  const ultima = ordenados.filter(esAsignacion).pop()
  return ordenados
    .filter((e) => !esAsignacion(e) || (!empezo && e === ultima && e.accion === 'Asignó el préstamo'))
    .map((e) => (e.accion === 'Empezó a preparar el préstamo' && atiende ? { ...e, detalle: `Atiende ${atiende}.` } : e))
}
