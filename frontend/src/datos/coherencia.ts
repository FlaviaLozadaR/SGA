import type { Documento, Solicitud } from '@/modelo'

/**
 * La etapa es de la solicitud: todos sus documentos tienen que estar en ella. Algunos datos de ejemplo (y lo guardado con
 * versiones anteriores) mezclan etapas; aquí se acomodan. Lo publicado y lo anulado no se toca.
 */
export function conEtapasCoherentes(solicitudes: readonly Solicitud[], documentos: readonly Documento[]): { solicitudes: Solicitud[]; documentos: Documento[] } {
  const estados = new Map<string, Documento['estado']>()
  const nuevasSolicitudes = solicitudes.map((solicitud): Solicitud => {
    if (solicitud.estado !== 'en_proceso' && solicitud.estado !== 'en_calidad' && solicitud.estado !== 'en_digitalizacion') return solicitud
    const vivos = documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado' && d.estado !== 'publicado')
    if (vivos.length === 0) return solicitud
    const enDigitalizacion = (d: Documento) => d.estado === 'por_digitalizar' || d.estado === 'en_digitalizacion'

    if (vivos.some((d) => d.estado === 'en_calidad')) {
      for (const d of vivos) estados.set(d.id, 'en_calidad')
      if (solicitud.estado === 'en_calidad') return solicitud
      return { ...solicitud, estado: 'en_calidad', responsableId: null, responsableDeProduccionId: solicitud.responsableId }
    }
    if (vivos.every(enDigitalizacion)) return solicitud.estado === 'en_digitalizacion' ? solicitud : { ...solicitud, estado: 'en_digitalizacion' }
    // Queda algo en Producción: todo está en Producción.
    for (const d of vivos) if (enDigitalizacion(d)) estados.set(d.id, 'borrador')
    return solicitud.estado === 'en_proceso' ? solicitud : { ...solicitud, estado: 'en_proceso' }
  })
  return {
    solicitudes: nuevasSolicitudes,
    documentos: documentos.map((d) => {
      const estado = estados.get(d.id)
      return estado && estado !== d.estado ? { ...d, estado } : d
    }),
  }
}
