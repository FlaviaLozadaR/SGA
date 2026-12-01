import type { Caja, Documento, Solicitud } from '@/modelo'
import { cajaActualDe } from './contenidoDeCaja'

/** Un documento de Archivo Intermedio con el lugar donde está. */
export interface Ubicado {
  documento: Documento
  caja: Caja | null
  cocido: string
}

/** Todos los documentos físicos que siguen aquí (de cualquier etapa) con su lugar: sirve para saber si una caja o un cosido está completo. */
export function ubicarDocumentos(documentos: readonly Documento[], cajas: readonly Caja[], solicitudes: readonly Solicitud[]): Ubicado[] {
  const digitales = new Set(solicitudes.filter((s) => s.formato === 'digital').map((s) => s.id))
  return documentos
    .filter((d) => d.estado !== 'anulado' && !d.despachoExterno && !digitales.has(d.solicitudId))
    .map((documento) => {
      const actual = cajaActualDe(documento, cajas)
      return { documento, caja: actual?.caja ?? null, cocido: actual?.contenedor ?? '' }
    })
}

/** Lo marcado, cuando quien muestra las vistas lo guarda para que no se pierda al cambiar de una a otra. */
export interface Seleccion {
  marcados: ReadonlySet<string>
  alMarcar: (marcados: ReadonlySet<string>) => void
}

export interface Envio {
  /** Cajas marcadas por completo: viajan ellas mismas. */
  cajas: { caja: Caja; documentos: number }[]
  /**
   * Lo marcado de cajas que se quedan, junto por cosido (el cosido entero o solo algunos documentos): necesita una caja de Archivo Final
   * que lo reciba. `total` es cuántos tiene ese cosido.
   */
  cocidos: { caja: Caja; cocido: string; ids: string[]; total: number }[]
  /** Por qué lo marcado no se puede enviar; `null` si se puede. */
  motivo: string | null
}

/**
 * A Archivo Final puede salir una caja, un cosido o documentos sueltos. `todos` son todos los documentos vivos con su lugar
 * (de cualquier etapa): una caja con algo que todavía está en proceso no sale entera.
 */
export function analizarEnvio(marcados: ReadonlySet<string>, todos: readonly Ubicado[]): Envio {
  const vacio: Envio = { cajas: [], cocidos: [], motivo: null }
  const elegidos = todos.filter((u) => marcados.has(u.documento.id))
  if (elegidos.length === 0) return { ...vacio, motivo: 'Marca lo que quieres enviar.' }
  if (elegidos.some((u) => !u.caja)) return { ...vacio, motivo: 'Lo que está «Sin caja» primero se mueve a una caja.' }

  const envio: Envio = { cajas: [], cocidos: [], motivo: null }
  for (const caja of new Map(elegidos.map((u) => [u.caja!.id, u.caja!])).values()) {
    const suyos = todos.filter((u) => u.caja?.id === caja.id)
    if (suyos.every((u) => marcados.has(u.documento.id))) {
      envio.cajas.push({ caja, documentos: suyos.length })
      continue
    }
    for (const cocido of new Set(elegidos.filter((u) => u.caja!.id === caja.id).map((u) => u.cocido))) {
      if (cocido === '') return { ...vacio, motivo: 'Lo que está «Sin cosido» primero se pone en un cosido.' }
      const delCocido = suyos.filter((u) => u.cocido === cocido)
      envio.cocidos.push({ caja, cocido, ids: delCocido.filter((u) => marcados.has(u.documento.id)).map((u) => u.documento.id), total: delCocido.length })
    }
  }
  if (new Set(envio.cocidos.map((c) => c.caja.gerenciaId)).size > 1) return { ...vacio, motivo: 'Lo que sale de cajas que se quedan se envía de una gerencia a la vez.' }
  return envio
}
