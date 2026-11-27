import { claveDeCocido, contenedorEnCaja, type Caja, type Contenedor, type Documento } from '@/modelo'
import { listarCocidos } from './cocidos'

/** Lo que hay hoy en una caja, deducido de lo anotado en los documentos. */
export interface ContenidoDeCaja {
  total: number
  /** Cada contenedor con sus documentos; los creados salen aunque estén vacíos, y `texto: ''` son los que no tienen contenedor. */
  contenedores: { texto: string; documentos: Documento[] }[]
}

export function contenidoDeCaja(caja: Caja, documentos: readonly Documento[], registros: readonly Contenedor[]): ContenidoDeCaja {
  const contenedores = new Map(listarCocidos([caja], [], registros).map((c) => [c.clave, { texto: c.texto, documentos: [] as Documento[] }]))
  let total = 0
  for (const documento of documentos) {
    if (documento.estado === 'anulado') continue
    const contenedor = contenedorEnCaja(caja, documento)
    if (contenedor === null) continue
    total += 1
    const clave = contenedor === '' ? '' : claveDeCocido(caja.id, contenedor)
    const grupo = contenedores.get(clave) ?? { texto: contenedor, documentos: [] }
    grupo.documentos.push(documento)
    contenedores.set(clave, grupo)
  }
  return { total, contenedores: [...contenedores.values()].sort((a, b) => a.texto.localeCompare(b.texto, 'es', { numeric: true })) }
}

/** La caja donde está hoy un documento y su contenedor; `null` si no está en ninguna de las creadas. */
export function cajaActualDe(documento: Documento, cajas: readonly Caja[]): { caja: Caja; contenedor: string } | null {
  for (const caja of cajas) {
    const contenedor = contenedorEnCaja(caja, documento)
    if (contenedor !== null) return { caja, contenedor }
  }
  return null
}
