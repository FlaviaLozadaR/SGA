import type { Documento, Solicitud, TablaRetencion, TipoAdministrado, TipoDocumental } from '@/modelo'

const SIN_TIEMPOS = { tiempoAI: 0, tiempoAC: 0, tiempoCE: 0, unidad: 'meses' }

/**
 * Los tipos documentales como los ve el administrador. «Campos» y «Docs» no se guardan: se calculan de los campos del
 * tipo y de los documentos que lo usan, así que cambian solos cuando cambian los datos.
 */
export function vistaDeTipos(
  tipos: readonly TipoDocumental[],
  retencion: readonly TablaRetencion[],
  documentos: readonly Pick<Documento, 'tipoDocumentalId'>[],
  solicitudes: readonly Pick<Solicitud, 'tipoDocumentalIds'>[],
  unidadPorOmision = SIN_TIEMPOS.unidad,
): TipoAdministrado[] {
  return tipos.map((tipo) => {
    const tiempos = retencion.find((r) => r.tipoDocumentalId === tipo.id)
    return {
      id: tipo.id,
      nombre: tipo.nombre,
      gerenciaIds: [...tipo.gerenciaIds],
      campos: tipo.campos.map((c) => ({ ...c })),
      camposBase: tipo.camposBase.map((c) => ({ ...c })),
      tiempoAI: tiempos?.tiempoAI ?? 0,
      tiempoAC: tiempos?.tiempoAC ?? 0,
      tiempoCE: tiempos?.tiempoCE ?? 0,
      unidad: tiempos?.unidad ?? unidadPorOmision,
      cantidadCampos: tipo.campos.length + tipo.camposBase.length,
      documentos: documentos.filter((d) => d.tipoDocumentalId === tipo.id).length,
      solicitudes: solicitudes.filter((s) => s.tipoDocumentalIds.includes(tipo.id)).length,
    }
  })
}
