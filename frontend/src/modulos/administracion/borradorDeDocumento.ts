import type { CajaYContenedor, ClaveDeAnotacion, Id } from '@/modelo'

/**
 * Lo que se está escribiendo en «Nuevo documento» y todavía no se guardó. Queda en esta pestaña del navegador (nada sale del
 * computador) para que no se pierda al actualizar la página.
 */
export interface BorradorDeDocumento {
  /** La dirección en la que se escribió (`?solicitud=…`): solo se recupera en la misma. */
  direccion: string
  solicitudId: Id
  /** Vacío: un documento nuevo. */
  documentoId: Id | ''
  tipoId: Id
  tipoDeLaPersona: boolean
  valores: Record<string, string>
  cajas: Partial<Record<ClaveDeAnotacion, CajaYContenedor>>
  folio: string
  folioDigital: string | null
}

type Almacenamiento = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const claveDe = (usuarioId: Id) => `archivo-digital:borrador-documento:${usuarioId}`
// Sin almacenamiento disponible (o lleno) simplemente no hay borrador.
const delNavegador = (): Almacenamiento | null => (typeof sessionStorage === 'undefined' ? null : sessionStorage)

export function guardarBorrador(usuarioId: Id, borrador: BorradorDeDocumento, donde = delNavegador()): void {
  try {
    donde?.setItem(claveDe(usuarioId), JSON.stringify(borrador))
  } catch {
    return
  }
}

export function leerBorrador(usuarioId: Id, direccion: string, donde = delNavegador()): BorradorDeDocumento | null {
  try {
    const borrador = JSON.parse(donde?.getItem(claveDe(usuarioId)) ?? 'null') as BorradorDeDocumento | null
    return borrador && borrador.direccion === direccion ? borrador : null
  } catch {
    return null
  }
}

export function descartarBorrador(usuarioId: Id, donde = delNavegador()): void {
  try {
    donde?.removeItem(claveDe(usuarioId))
  } catch {
    return
  }
}
