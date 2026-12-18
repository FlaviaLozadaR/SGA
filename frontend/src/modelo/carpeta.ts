import type { FechaISO, Id, Rol } from './comunes'

/**
 * Carpeta de proceso: agrupa por asunto (un contrato, una obra, una auditoría) los documentos que llegaron en distintas
 * solicitudes y están en distintas cajas, físicos o digitales. Es solo una agrupación: no mueve ni cambia el documento.
 * Un documento está en una sola carpeta (`Documento.carpetaId`). Al eliminar la carpeta, sus documentos quedan sin carpeta (no se borran).
 */
export const ESTADOS_CARPETA = ['activa', 'en_auditoria', 'cerrada'] as const
export type EstadoCarpeta = (typeof ESTADOS_CARPETA)[number]

export const ETIQUETAS_ESTADO_CARPETA: Record<EstadoCarpeta, string> = {
  activa: 'Activa',
  en_auditoria: 'En auditoría',
  cerrada: 'Cerrada',
}

/**
 * Un tipo de carpeta (plantilla): su nombre y el prefijo con que se escriben sus números de proceso (`PC-2026-035`). Los tipos son de
 * ejemplo (lectura mía) y el administrador los edita en Configuración › Documentos › Carpetas de Proceso.
 */
export interface TipoDeCarpeta {
  id: Id
  nombre: string
  /** Letras y guion, por ejemplo `PC-`. */
  prefijo: string
  descripcion: string
  /** Los `id` de los tipos documentales que pueden formar parte de este tipo de carpeta (agrupador). */
  tiposPermitidos: Id[]
}

export const FORMATO_PREFIJO_DE_CARPETA = /^[A-Z]{1,4}-$/

export const nombreDelTipoDeCarpeta = (id: string, tipos: readonly Pick<TipoDeCarpeta, 'id' | 'nombre'>[]): string => tipos.find((t) => t.id === id)?.nombre ?? id

export interface Carpeta {
  id: Id
  /** `EXP-000145`: lo asigna el sistema. */
  codigo: string
  /** El `id` de su tipo de carpeta. */
  tipo: Id
  /** Número de proceso o referencia, por ejemplo `PC-2026-035`. */
  numeroProceso: string
  nombre: string
  descripcion: string
  estado: EstadoCarpeta
  fechaCreacion: FechaISO
  creadaPorId: Id
}

export const FORMATO_CODIGO_CARPETA = /^EXP-\d{6}$/

/** El código que sigue al mayor ya usado. */
export function siguienteCodigoDeCarpeta(existentes: readonly string[]): string {
  const mayor = existentes.reduce((m, c) => Math.max(m, Number(/^EXP-(\d{6})$/.exec(c)?.[1] ?? 0)), 0)
  return `EXP-${String(mayor + 1).padStart(6, '0')}`
}

/** Crean, editan, llenan y eliminan carpetas: el equipo de archivo. Usuario y Gestor no entran a la pantalla. */
export const puedeGestionarCarpetas = (rol: Rol): boolean => rol === 'colaborador' || rol === 'auxiliar' || rol === 'administrador'

/** A una carpeta cerrada ya no se le agregan ni quitan documentos. */
export const carpetaAdmiteCambios = (carpeta: Pick<Carpeta, 'estado'>): boolean => carpeta.estado === 'activa' || carpeta.estado === 'en_auditoria'
