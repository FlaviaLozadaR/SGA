import { idsConSubareas } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { ESTADOS_CAJA, type Caja, type EstadoCaja, type Gerencia, type Id } from '@/modelo'

/**
 * Los filtros de «Cajas y contenedores» viven en la URL: así el Inicio puede abrir la lista ya filtrada («Cajas que
 * trabajo») y un enlace conserva lo que se está viendo.
 */
export interface CriteriosCajas {
  texto: string
  /** Vacío para todos. Puede traer varios si vienen de un acceso directo del Inicio. */
  estados: EstadoCaja[]
  tipo: Caja['tipo'] | ''
  /** Una gerencia (con sus subáreas), o vacío para todas. */
  gerenciaId: Id
  /** Una persona, o vacío para todos. */
  responsable: Id
}

export function leerCriteriosCajas(parametros: URLSearchParams): CriteriosCajas {
  const estados = (parametros.get('estado') ?? '')
    .split(',')
    .filter((estado): estado is EstadoCaja => (ESTADOS_CAJA as readonly string[]).includes(estado))
  const tipo = parametros.get('tipo')
  return {
    texto: parametros.get('q') ?? '',
    estados,
    tipo: tipo === 'temporal' || tipo === 'definitiva' ? tipo : '',
    gerenciaId: parametros.get('gerencia') ?? '',
    responsable: parametros.get('responsable') ?? '',
  }
}

export const hayCriteriosDeCajas = (c: CriteriosCajas): boolean =>
  Boolean(c.texto.trim() || c.estados.length > 0 || c.tipo || c.gerenciaId || c.responsable)

/** Se busca en el código, la ubicación, la gerencia y la descripción, sin tildes ni mayúsculas. */
export function filtrarCajas(cajas: readonly Caja[], criterios: CriteriosCajas, gerencias: readonly Gerencia[]): Caja[] {
  const conSubareas = criterios.gerenciaId ? idsConSubareas(criterios.gerenciaId, gerencias) : null
  const nombreGerencia = new Map(gerencias.map((g) => [g.id, g.nombre]))
  const texto = normalizarTexto(criterios.texto)
  return cajas.filter((caja) => {
    if (criterios.estados.length > 0 && !criterios.estados.includes(caja.estado)) return false
    if (criterios.tipo && caja.tipo !== criterios.tipo) return false
    if (conSubareas && !conSubareas.has(caja.gerenciaId)) return false
    if (criterios.responsable && caja.responsableId !== criterios.responsable) return false
    if (!texto) return true
    return normalizarTexto([caja.numero, caja.ubicacion, nombreGerencia.get(caja.gerenciaId) ?? '', caja.descripcion].join(' ')).includes(texto)
  })
}
