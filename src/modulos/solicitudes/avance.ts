import type { Documento, EstadoDocumento, Solicitud } from '@/modelo'

export type EstadoPaso = 'hecho' | 'actual' | 'pendiente'

export interface PasoAvance {
  nombre: string
  estado: EstadoPaso
  detalle: string | null
}

export interface Avance {
  pasos: PasoAvance[]
  /** La solicitud se canceló: los pasos quedan como estaban. */
  detenida: boolean
}

const NOMBRES = ['Recepción', 'Registro', 'Digitalización', 'Calidad', 'Publicado'] as const

/** En qué paso (índice) está un documento, según el flujo propuesto. */
const PASO_DE_DOCUMENTO: Record<EstadoDocumento, number> = {
  borrador: 1,
  observado_datos: 1,
  por_digitalizar: 2,
  en_digitalizacion: 2,
  observado_imagen: 2,
  en_calidad: 3,
  publicado: 4,
  anulado: 4,
}

/** Los pasos avanzan al ritmo del documento más atrasado de la solicitud. */
function pasoActual(solicitud: Solicitud, documentos: readonly Documento[]): number {
  switch (solicitud.estado) {
    case 'enviada':
    case 'recibida':
      return 0
    case 'asignada':
      return 1
    case 'en_calidad':
      return 2
    case 'en_digitalizacion':
      return 2
    case 'completada':
      return NOMBRES.length
    case 'cancelada':
      return solicitud.responsableId ? 1 : 0
    case 'en_proceso':
      if (documentos.length < solicitud.cantidadDocumentos) return 1
      return Math.min(...documentos.map((documento) => PASO_DE_DOCUMENTO[documento.estado]))
  }
}

/**
 * Los adjuntos acompañan a un documento: no cuentan como documentos de la entrega, así que ni
 * suman al avance ni lo atrasan.
 */
export function documentosDeLaEntrega(documentos: readonly Documento[]): Documento[] {
  return documentos.filter((documento) => documento.documentoPadreId === null)
}

export function calcularAvance(solicitud: Solicitud, todos: readonly Documento[]): Avance {
  const documentos = documentosDeLaEntrega(todos)
  const actual = pasoActual(solicitud, documentos)
  const total = solicitud.cantidadDocumentos
  const vigentes = documentos.filter((documento) => documento.estado !== 'anulado')
  const contar = (...estados: EstadoDocumento[]) => vigentes.filter((d) => estados.includes(d.estado)).length
  const publicados = contar('publicado')

  const detalles: (string | null)[] = [
    solicitud.estado === 'enviada' ? 'Espera ser recibida' : null,
    `${vigentes.length - contar('borrador')} de ${total}`,
    `${contar('en_calidad', 'observado_datos', 'publicado')} de ${total}`,
    `${publicados} de ${total}`,
    `${publicados} de ${total}`,
  ]

  return {
    detenida: solicitud.estado === 'cancelada',
    pasos: NOMBRES.map((nombre, indice) => ({
      nombre,
      estado: indice < actual ? 'hecho' : indice === actual ? 'actual' : 'pendiente',
      detalle: detalles[indice] ?? null,
    })),
  }
}
