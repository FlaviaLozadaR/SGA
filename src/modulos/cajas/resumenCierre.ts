import { normalizarTexto } from '@/lib/texto'
import type { Caja, Documento } from '@/modelo'

export const SIN_CONTENEDOR = '(sin contenedor)'

export interface FilaResumenCierre {
  documentoId: string
  codigoBarras: string
  titulo: string
  /** Caja y contenedor donde está ahora. */
  de: { caja: string; contenedor: string }
  /** Caja y contenedor donde quedará. */
  a: { caja: string; contenedor: string }
  /** El contenedor de destino no es el actual (la caja siempre cambia: de temporal a definitiva). */
  cambiaContenedor: boolean
}

/** Lo que se muestra y se compara: sin espacios de más, y «(sin contenedor)» si está vacío. */
const contenedorVisible = (contenedor: string | null | undefined) => contenedor?.trim() || SIN_CONTENEDOR

/**
 * Una fila por documento con de dónde viene y a dónde va. `movimientos` trae el contenedor elegido para cada
 * documento; si no hay uno elegido, conserva el que tiene. Esto último es lo mismo que guarda el asistente al
 * confirmar, así que la tabla muestra exactamente lo que se va a hacer.
 */
export function filasResumenCierre(
  documentos: readonly Pick<Documento, 'id' | 'codigoBarras' | 'titulo' | 'contenedor'>[],
  movimientos: ReadonlyMap<string, string>,
  cajaOrigen: Pick<Caja, 'numero'>,
  cajaDestino: Pick<Caja, 'numero'>,
): FilaResumenCierre[] {
  return documentos.map((d) => {
    const contenedorActual = contenedorVisible(d.contenedor)
    const contenedorDestino = contenedorVisible(movimientos.get(d.id) ?? d.contenedor)
    return {
      documentoId: d.id,
      codigoBarras: d.codigoBarras,
      titulo: d.titulo,
      de: { caja: cajaOrigen.numero, contenedor: contenedorActual },
      a: { caja: cajaDestino.numero, contenedor: contenedorDestino },
      cambiaContenedor: normalizarTexto(contenedorActual) !== normalizarTexto(contenedorDestino),
    }
  })
}
