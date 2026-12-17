import {
  claveDeCocido,
  estadoInicialDeContenedor,
  leerContenedor,
  type Caja,
  type Contenedor,
  type Documento,
  type EstadoContenedor,
  type Id,
} from '@/modelo'

/**
 * Los cosidos tal como se ven en «Cajas y contenedores»: los que ya tienen registro y código, y los que existen en los datos
 * (porque algún documento está guardado en ellos) pero todavía no tienen código. Estos últimos reciben el suyo la primera vez
 * que se imprime su etiqueta.
 */
export interface CocidoVista {
  /** Identifica el cosido en la lista: la caja y el texto, sin distinguir mayúsculas ni ceros de relleno. */
  clave: string
  cajaId: Id
  numeroCaja: string
  /** «Cosido 03». */
  texto: string
  /** El código de barras, o `null` si todavía no se asignó. */
  codigo: string | null
  estado: EstadoContenedor
  documentos: number
  /** Id del registro, o `null` si todavía no existe. */
  registroId: Id | null
}

/**
 * Los cosidos que usan unos documentos, sin repetir y en el orden en que aparecen. Es lo que se imprime junto a los documentos
 * en «Imprimir etiquetas de la solicitud». Los anulados no cuentan.
 */
export function cocidosDeLosDocumentos(documentos: readonly Pick<Documento, 'cajaId' | 'contenedor' | 'estado'>[]): { cajaId: Id; texto: string }[] {
  const vistos = new Set<string>()
  const cocidos: { cajaId: Id; texto: string }[] = []
  for (const d of documentos) {
    if (!d.cajaId || !d.contenedor || d.estado === 'anulado') continue
    const clave = claveDeCocido(d.cajaId, d.contenedor)
    if (vistos.has(clave)) continue
    vistos.add(clave)
    cocidos.push({ cajaId: d.cajaId, texto: d.contenedor })
  }
  return cocidos
}

export function listarCocidos(cajas: readonly Caja[], documentos: readonly Documento[], registros: readonly Contenedor[]): CocidoVista[] {
  const cajaPorId = new Map(cajas.map((c) => [c.id, c]))
  const vistas = new Map<string, CocidoVista>()

  for (const registro of registros) {
    const caja = cajaPorId.get(registro.cajaId)
    if (!caja) continue
    const clave = claveDeCocido(registro.cajaId, registro.texto)
    vistas.set(clave, {
      clave,
      cajaId: registro.cajaId,
      numeroCaja: caja.numero,
      texto: registro.texto,
      codigo: registro.codigo,
      estado: registro.estado,
      documentos: 0,
      registroId: registro.id,
    })
  }

  for (const documento of documentos) {
    if (!documento.cajaId || !documento.contenedor || documento.estado === 'anulado') continue
    const caja = cajaPorId.get(documento.cajaId)
    if (!caja) continue
    const clave = claveDeCocido(documento.cajaId, documento.contenedor)
    const existente = vistas.get(clave) ?? {
      clave,
      cajaId: documento.cajaId,
      numeroCaja: caja.numero,
      texto: documento.contenedor.replace(/\s+/g, ' ').trim(),
      codigo: null,
      estado: estadoInicialDeContenedor(caja),
      documentos: 0,
      registroId: null,
    }
    vistas.set(clave, { ...existente, documentos: existente.documentos + 1 })
  }

  return [...vistas.values()].sort((a, b) => a.numeroCaja.localeCompare(b.numeroCaja) || a.texto.localeCompare(b.texto, 'es', { numeric: true }))
}

/** Lo que se muestra donde va el código: el código mismo o, si todavía no tiene, cuándo lo recibe. */
export const textoDelCodigo = (cocido: Pick<CocidoVista, 'codigo'>): string => cocido.codigo ?? 'Se asigna al imprimir su etiqueta'

/** Cuántos de los cosidos ya tienen código. */
export const conCodigo = (cocidos: readonly Pick<CocidoVista, 'codigo'>[]): number => cocidos.filter((c) => c.codigo !== null).length

/** Se busca en el código, el cosido y el número de caja, sin tildes ni mayúsculas. */
export function textoDeBusquedaDelCocido(cocido: CocidoVista): string {
  const { tipo } = leerContenedor(cocido.texto)
  return [cocido.codigo ?? '', cocido.texto, tipo, cocido.numeroCaja].join(' ')
}
