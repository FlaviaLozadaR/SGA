import type { Id, ModalidadPedido, Prestamo } from '@/modelo'

/**
 * «Pedidos de documentos»: lo que alguien pide al archivo (un documento ya publicado, en digital o en físico), quién lo atiende y cuándo se
 * entrega. Reúne los préstamos que ya salieron hacia Archivo: los que siguen en la lista de quien los arma («Por enviar») no cuentan.
 */
export type EtapaDePedido = 'por_asignar' | 'en_preparacion' | 'entregado'

export const ETAPAS_DE_PEDIDO: { id: EtapaDePedido; titulo: string; ayuda: string }[] = [
  { id: 'por_asignar', titulo: 'Por asignar', ayuda: 'Pedidos que esperan a que el Supervisor elija quién los prepara.' },
  { id: 'en_preparacion', titulo: 'En preparación', ayuda: 'Pedidos que ya tienen responsable y se están preparando.' },
  { id: 'entregado', titulo: 'Entregados', ayuda: 'Pedidos que ya se entregaron a quien los pidió.' },
]

export const ETIQUETAS_DE_MODALIDAD: Record<ModalidadPedido, string> = { digital: 'Digital', fisico: 'Físico' }

/** Los préstamos anteriores a los pedidos no traían modalidad: eran de papel. */
export const modalidadDe = (p: Pick<Prestamo, 'modalidad'>): ModalidadPedido => p.modalidad ?? 'fisico'

export function etapaDePedido(p: Pick<Prestamo, 'estado' | 'responsableId'>): EtapaDePedido | null {
  if (p.estado === 'en_proceso') return p.responsableId ? 'en_preparacion' : 'por_asignar'
  if (p.estado === 'en_mi_poder') return 'entregado'
  return null
}

const porId = (a: Prestamo, b: Prestamo) => a.id.localeCompare(b.id, 'es', { numeric: true })

/** Los pedidos de una etapa; `solicitanteId` limita a los de una persona (lo que ve un Usuario). */
export function pedidosDeLaEtapa(prestamos: readonly Prestamo[], etapa: EtapaDePedido, solicitanteId?: Id): Prestamo[] {
  return prestamos.filter((p) => etapaDePedido(p) === etapa && (solicitanteId === undefined || p.solicitanteId === solicitanteId)).sort(porId)
}

export function contarPedidos(prestamos: readonly Prestamo[], solicitanteId?: Id): Record<EtapaDePedido, number> {
  return Object.fromEntries(ETAPAS_DE_PEDIDO.map((e) => [e.id, pedidosDeLaEtapa(prestamos, e.id, solicitanteId).length])) as Record<EtapaDePedido, number>
}
