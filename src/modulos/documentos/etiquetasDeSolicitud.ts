import { claveDeCocido, type Contenedor, type Documento, type EventoHistorial, type Id } from '@/modelo'
import type { CocidoPedido } from '@/servicios'
import { cocidosDeLosDocumentos } from '../cajas/cocidos'
import { ordenarPorFamilia } from '../solicitudes/familiaDeDocumentos'

/**
 * Las etiquetas de una solicitud: sus documentos (uno por documento, cada adjunto con el suyo) y el cocido y la caja donde están,
 * que normalmente son uno solo para todos. Cada etiqueta se sabe «impresa» si la bitácora tiene su evento «Imprimió etiqueta».
 * Por omisión solo se marca lo que nunca se imprimió.
 */

export const GRUPOS_DE_ETIQUETAS = ['documentos', 'cocidos', 'cajas'] as const
export type GrupoDeEtiquetas = (typeof GRUPOS_DE_ETIQUETAS)[number]

export const NOMBRES_DE_GRUPO: Record<GrupoDeEtiquetas, string> = {
  documentos: 'Documentos',
  cocidos: 'Cocidos',
  cajas: 'Cajas',
}

export interface SeleccionDeEtiquetas {
  grupos: GrupoDeEtiquetas[]
  /** Dentro de los grupos marcados, imprimir solo lo que nunca se imprimió. */
  soloFaltan: boolean
}

export interface EtiquetasDeLaSolicitud {
  /** Con cada adjunto justo después de su principal. */
  documentos: Documento[]
  cocidos: CocidoPedido[]
  /** Ids internos de las cajas. */
  cajas: Id[]
}

/** Lo que hay que etiquetar: los documentos (menos los anulados), los cocidos que usan y las cajas donde están. */
export function etiquetasDeLosDocumentos(documentos: readonly Documento[]): EtiquetasDeLaSolicitud {
  const vigentes = documentos.filter((d) => d.estado !== 'anulado')
  const cajas = [...new Set(vigentes.map((d) => d.cajaId).filter((id): id is Id => id !== null))]
  return { documentos: ordenarPorFamilia(vigentes), cocidos: cocidosDeLosDocumentos(vigentes), cajas }
}

// ---------- Qué se imprimió ya ----------

const clave = (entidad: string, id: Id) => `${entidad}:${id}`

/** La fecha (ISO) de la última impresión de cada etiqueta, a partir de los eventos «Imprimió etiqueta». */
export function impresionesDe(eventos: readonly Pick<EventoHistorial, 'entidad' | 'entidadId' | 'accion' | 'fecha'>[]): Map<string, string> {
  const ultimas = new Map<string, string>()
  for (const evento of eventos) {
    if (evento.accion !== 'Imprimió etiqueta') continue
    const k = clave(evento.entidad, evento.entidadId)
    const previa = ultimas.get(k)
    if (!previa || evento.fecha > previa) ultimas.set(k, evento.fecha)
  }
  return ultimas
}

const fechaDelDocumento = (d: Pick<Documento, 'id'>, impresiones: ReadonlyMap<string, string>) => impresiones.get(clave('documento', d.id)) ?? null
const fechaDeLaCaja = (cajaId: Id, impresiones: ReadonlyMap<string, string>) => impresiones.get(clave('caja', cajaId)) ?? null
function fechaDelCocido(pedido: CocidoPedido, registros: readonly Contenedor[], impresiones: ReadonlyMap<string, string>): string | null {
  const k = claveDeCocido(pedido.cajaId, pedido.texto)
  const registro = registros.find((r) => claveDeCocido(r.cajaId, r.texto) === k)
  return registro ? (impresiones.get(clave('contenedor', registro.id)) ?? null) : null
}

export interface EstadoDeGrupo {
  total: number
  sinImprimir: number
  /** La última impresión (ISO) entre las que ya se imprimieron, o `null`. */
  ultima: string | null
}

const resumirFechas = (fechas: readonly (string | null)[]): EstadoDeGrupo => {
  const impresas = fechas.filter((f): f is string => f !== null)
  return { total: fechas.length, sinImprimir: fechas.length - impresas.length, ultima: impresas.sort().at(-1) ?? null }
}

export function resumirEtiquetas(
  etiquetas: EtiquetasDeLaSolicitud,
  registros: readonly Contenedor[],
  impresiones: ReadonlyMap<string, string>,
): Record<GrupoDeEtiquetas, EstadoDeGrupo> {
  return {
    documentos: resumirFechas(etiquetas.documentos.map((d) => fechaDelDocumento(d, impresiones))),
    cocidos: resumirFechas(etiquetas.cocidos.map((c) => fechaDelCocido(c, registros, impresiones))),
    cajas: resumirFechas(etiquetas.cajas.map((c) => fechaDeLaCaja(c, impresiones))),
  }
}

/** Lo que se marca de entrada: los grupos con algo sin imprimir, y solo eso. Si todo está impreso, no se marca nada. */
export function seleccionPorOmision(resumen: Record<GrupoDeEtiquetas, EstadoDeGrupo>): SeleccionDeEtiquetas {
  return { grupos: GRUPOS_DE_ETIQUETAS.filter((g) => resumen[g].sinImprimir > 0), soloFaltan: true }
}

/** Todo marcado y todo incluido, también lo que ya se imprimió. */
export const seleccionDeTodo = (): SeleccionDeEtiquetas => ({ grupos: [...GRUPOS_DE_ETIQUETAS], soloFaltan: false })

/** Lo que de verdad se imprime con esa selección. */
export function etiquetasAImprimir(
  etiquetas: EtiquetasDeLaSolicitud,
  seleccion: SeleccionDeEtiquetas,
  registros: readonly Contenedor[],
  impresiones: ReadonlyMap<string, string>,
): EtiquetasDeLaSolicitud {
  const incluye = (g: GrupoDeEtiquetas) => seleccion.grupos.includes(g)
  const faltaDocumento = (d: Documento) => !seleccion.soloFaltan || fechaDelDocumento(d, impresiones) === null
  const faltaCocido = (c: CocidoPedido) => !seleccion.soloFaltan || fechaDelCocido(c, registros, impresiones) === null
  const faltaCaja = (id: Id) => !seleccion.soloFaltan || fechaDeLaCaja(id, impresiones) === null
  return {
    documentos: incluye('documentos') ? etiquetas.documentos.filter(faltaDocumento) : [],
    cocidos: incluye('cocidos') ? etiquetas.cocidos.filter(faltaCocido) : [],
    cajas: incluye('cajas') ? etiquetas.cajas.filter(faltaCaja) : [],
  }
}

export const totalDeEtiquetas = (e: EtiquetasDeLaSolicitud): number => e.documentos.length + e.cocidos.length + e.cajas.length

// ---------- En la dirección de la pantalla Etiqueta ----------

/** «incluir=documentos,cocidos» y «faltan=1». */
export function filtrosDeSeleccion(seleccion: SeleccionDeEtiquetas): Record<string, string> {
  return { incluir: seleccion.grupos.join(','), faltan: seleccion.soloFaltan ? '1' : '0' }
}

/** Lee la selección de la dirección; `null` si no trae ninguna (entonces manda la selección por omisión). */
export function leerSeleccion(parametros: URLSearchParams): SeleccionDeEtiquetas | null {
  const incluir = parametros.get('incluir')
  if (incluir === null) return null
  const grupos = incluir.split(',').filter((g): g is GrupoDeEtiquetas => (GRUPOS_DE_ETIQUETAS as readonly string[]).includes(g))
  return { grupos, soloFaltan: parametros.get('faltan') !== '0' }
}

/** Cuando el documento tiene adjuntos (o es uno): el documento principal con todos sus adjuntos, para imprimirlos juntos. */
export function familiaDelDocumento<T extends Pick<Documento, 'id' | 'documentoPadreId' | 'codigoBarras'>>(documento: T, todos: readonly T[]): T[] {
  const principalId = documento.documentoPadreId ?? documento.id
  return ordenarPorFamilia(todos.filter((d) => d.id === principalId || d.documentoPadreId === principalId))
}
