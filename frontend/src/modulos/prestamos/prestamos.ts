import { formatearFecha } from '@/lib/fechas'
import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_ESTADO_PRESTAMO, type Documento, type EstadoPrestamo, type Prestamo, type Usuario } from '@/modelo'

export const COLOR_ESTADO_PRESTAMO: Record<EstadoPrestamo, string> = {
  por_atender: 'bg-amber-100 text-amber-800',
  preparando: 'bg-sky-100 text-sky-800',
  entregado: 'bg-emerald-100 text-emerald-800',
  devuelto: 'bg-neutral-100 text-neutral-700',
  cancelado: 'bg-neutral-100 text-neutral-500',
}

export interface FiltrosDePrestamos {
  estado: EstadoPrestamo | ''
  texto: string
}

/** Por estado y por texto: código del pedido, quien lo pidió, destino, motivo o el código o título de un documento del pedido. */
export function filtrarPrestamos(prestamos: readonly Prestamo[], filtros: FiltrosDePrestamos, documentos: readonly Documento[], usuarios: readonly Pick<Usuario, 'id' | 'nombre'>[]): Prestamo[] {
  const palabras = normalizarTexto(filtros.texto).split(/\s+/).filter(Boolean)
  return prestamos.filter((p) => {
    if (filtros.estado && p.estado !== filtros.estado) return false
    if (palabras.length === 0) return true
    const suyos = p.items.map((i) => documentos.find((d) => d.id === i.documentoId)).filter((d): d is Documento => Boolean(d))
    const indice = normalizarTexto(
      [p.codigo, usuarios.find((u) => u.id === p.solicitanteId)?.nombre, usuarios.find((u) => u.id === p.atendidoPorId)?.nombre, formatearFecha(p.fechaPedido), formatearFecha(p.fechaLimite), p.destino, p.recibidoPor, p.motivo, ETIQUETAS_ESTADO_PRESTAMO[p.estado], ...suyos.flatMap((d) => [d.codigoDocumento, d.codigoBarras, d.titulo, d.tema])]
        .filter(Boolean)
        .join(' '),
    )
    return palabras.every((w) => indice.includes(w))
  })
}
