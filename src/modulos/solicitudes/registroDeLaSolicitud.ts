import { motivoNoPuedeRegistrarEn, type Actor, type Documento, type Solicitud } from '@/modelo'

/** Cuántos documentos de la solicitud siguen en borrador (adjuntos incluidos; los anulados no cuentan). */
export const contarBorradores = (documentos: readonly Pick<Documento, 'estado'>[]): number =>
  documentos.filter((d) => d.estado === 'borrador').length

/**
 * El aviso antes de finalizar el registro cuando quedan borradores: no pasarán a Digitalización y, una vez finalizado,
 * ya no se pueden editar.
 */
export const mensajeDeBorradores = (cantidad: number): string =>
  cantidad === 1
    ? 'Hay 1 documento en borrador que no pasará a Digitalización y no se podrá editar después. ¿Finalizar de todos modos?'
    : `Hay ${cantidad} documentos en borrador que no pasarán a Digitalización y no se podrán editar después. ¿Finalizar de todos modos?`

export interface EstadoDelBoton {
  habilitado: boolean
  /** Por qué no se puede, en una frase corta; `null` si se puede. */
  motivo: string | null
}

/**
 * «Registrar en lote» solo está disponible mientras la solicitud admite documentos (asignada o en proceso) y quien la
 * mira es su responsable. Después de finalizar el registro (en digitalización o más adelante) queda deshabilitado.
 */
export function botonRegistrarEnLote(solicitud: Pick<Solicitud, 'estado' | 'responsableId' | 'codigoGenerico'>, actor: Actor): EstadoDelBoton {
  const motivo = motivoNoPuedeRegistrarEn(solicitud as Solicitud, actor)
  if (motivo === null) return { habilitado: true, motivo: null }
  switch (solicitud.estado) {
    case 'en_digitalizacion':
    case 'completada':
      return { habilitado: false, motivo: 'El registro ya terminó: la solicitud no admite documentos nuevos.' }
    case 'cancelada':
      return { habilitado: false, motivo: 'La solicitud está cancelada.' }
    case 'enviada':
    case 'recibida':
      return { habilitado: false, motivo: 'La solicitud todavía no está asignada a Producción.' }
    default:
      return { habilitado: false, motivo }
  }
}
