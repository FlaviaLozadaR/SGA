import type { Caja, Documento, ProcesoArchivo, TablaRetencion } from '@/modelo'
import { sumarDias, sumarMeses } from './fechas'
import { normalizarTexto } from './texto'

export interface PasoDeProceso {
  documento: Documento
  desde: ProcesoArchivo
  hacia: ProcesoArchivo
  fechaLimite: string
  vencido: boolean
}

/** La unidad está sin confirmar: una unidad desconocida no genera avisos. */
function mesesPorUnidad(unidad: string): number | null {
  const normal = normalizarTexto(unidad)
  if (normal === 'meses') return 1
  if (normal === 'anos' || normal === 'anios') return 12
  return null
}

interface Entrada {
  documentos: readonly Documento[]
  /** `proceso` puede ser también Archivo Central, que aquí sí cuenta para los plazos. */
  cajas: readonly (Omit<Caja, 'proceso'> & { proceso: ProcesoArchivo })[]
  retencion: readonly TablaRetencion[]
  hoy: string
  ventanaDias: number
}

/**
 * Documentos que ya deben, o deberán dentro de la ventana, pasar de proceso.
 * Supuesto por confirmar: el tiempo se cuenta desde la fecha final del documento.
 * Un tiempo de 0 en custodia externa significa que el tipo no llega allí.
 */
export function calcularPasosDeProceso({ documentos, cajas, retencion, hoy, ventanaDias }: Entrada): PasoDeProceso[] {
  const limite = sumarDias(hoy, ventanaDias)
  const cajasPorId = new Map(cajas.map((caja) => [caja.id, caja]))
  const tiemposPorTipo = new Map(retencion.map((fila) => [fila.tipoDocumentalId, fila]))
  const pasos: PasoDeProceso[] = []

  for (const documento of documentos) {
    const caja = documento.cajaId ? cajasPorId.get(documento.cajaId) : undefined
    const tiempos = tiemposPorTipo.get(documento.tipoDocumentalId)
    const base = documento.fechaFinal ?? documento.fechaRegistro
    if (!caja || !tiempos) continue
    const factor = mesesPorUnidad(tiempos.unidad)
    if (factor === null) continue

    let hacia: ProcesoArchivo
    let meses: number
    if (caja.proceso === 'AI') {
      hacia = 'AC'
      meses = tiempos.tiempoAI * factor
    } else if (caja.proceso === 'AC' && tiempos.tiempoCE > 0) {
      hacia = 'CE'
      meses = (tiempos.tiempoAI + tiempos.tiempoAC) * factor
    } else {
      continue
    }

    const fechaLimite = sumarMeses(base, meses)
    if (fechaLimite <= limite) {
      pasos.push({ documento, desde: caja.proceso, hacia, fechaLimite, vencido: fechaLimite < hoy })
    }
  }
  return pasos.sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
}
