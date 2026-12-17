import type { Documento, Solicitud, TablaRetencion, TipoAdministrado, TipoDocumental } from '@/modelo'
import { filasDeOperaciones } from './filasDeOperaciones'

const SIN_TIEMPOS = { tiempoAI: 0, tiempoAC: 0, tiempoCE: 0, unidad: 'meses' }

/**
 * Los tipos documentales como los ve el administrador. «Campos» y «Docs» no se guardan: se calculan de los campos del
 * tipo y de los documentos que lo usan, así que cambian solos cuando cambian los datos.
 */
export function vistaDeTipos(
  tipos: readonly TipoDocumental[],
  retencion: readonly TablaRetencion[],
  documentos: readonly Documento[],
  solicitudes: readonly Solicitud[],
  unidadPorOmision = SIN_TIEMPOS.unidad,
): TipoAdministrado[] {
  // La etapa de cada documento se decide igual que en Operaciones.
  const filas = filasDeOperaciones(solicitudes, documentos, [])
  return tipos.map((tipo) => {
    const suyas = filas.filter((f) => f.documento?.tipoDocumentalId === tipo.id)
    const en = (etapa: string) => suyas.filter((f) => f.etapa === etapa).length
    const tiempos = retencion.find((r) => r.tipoDocumentalId === tipo.id)
    return {
      id: tipo.id,
      nombre: tipo.nombre,
      disposicionFinal: tipo.disposicionFinal ?? 'Conservación Permanente',
      descripcion: tipo.descripcion ?? '',
      requiereDigitalizacion: tipo.requiereDigitalizacion !== false,
      enEtapa: { ingreso: en('ingreso'), produccion: en('procesamiento'), calidad: en('calidad'), digitalizacion: en('digitalizacion') },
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
