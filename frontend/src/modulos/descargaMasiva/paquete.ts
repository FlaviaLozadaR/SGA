import type { Documento } from '@/modelo'
import { obtenerPdfDeEsteComputador } from '../administracion/pdfEnEsteComputador'
import { caratulaDeEntrega, ENCABEZADOS_DEL_INDICE, filaDelIndice, type ContextoDeDescarga } from './descargaMasiva'

export interface OpcionesDelPaquete {
  nombre: string
  motivo: string
  quien: string
  fecha: string
  conIndice: boolean
  conCaratula: boolean
  /** Desde un Excel: arma el Excel del auditor con lo encontrado; recibe cuáles documentos entraron con su PDF. */
  excelEnriquecido?: (conPdf: ReadonlySet<string>) => (string | number)[][]
}

export interface ResultadoDelPaquete {
  zip: Blob
  total: number
  incluidos: number
  sinPdf: Documento[]
}

/**
 * Arma el .ZIP en este computador. Los PDF salen de los que se cargaron en este mismo navegador: un documento sin PDF aquí
 * no entra al paquete, pero sí figura en el índice, marcado como «No».
 */
export async function armarPaquete(documentos: readonly Documento[], rutas: ReadonlyMap<string, string>, ctx: ContextoDeDescarga, opciones: OpcionesDelPaquete): Promise<ResultadoDelPaquete> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const sinPdf: Documento[] = []
  const incluidos = new Set<string>()
  for (const d of documentos) {
    const blob = d.pdf ? await obtenerPdfDeEsteComputador(d.id, d.pdf) : null
    if (!blob) {
      sinPdf.push(d)
      continue
    }
    zip.file(rutas.get(d.id) ?? `${d.codigoBarras}.pdf`, blob)
    incluidos.add(d.id)
  }
  if (opciones.conIndice) {
    const XLSX = await import('xlsx')
    const filas = documentos.map((d) => filaDelIndice(d, ctx, rutas.get(d.id) ?? '', incluidos.has(d.id)))
    const hoja = XLSX.utils.aoa_to_sheet([[...ENCABEZADOS_DEL_INDICE], ...filas])
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, hoja, 'Índice')
    zip.file('00_Indice_Maestro_Documentos.xlsx', XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
  }
  if (opciones.excelEnriquecido) {
    const XLSX = await import('xlsx')
    const hoja = XLSX.utils.aoa_to_sheet(opciones.excelEnriquecido(incluidos))
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, hoja, 'Cruce')
    zip.file('00_Matriz_Auditoria_Respuesta.xlsx', XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
  }
  if (opciones.conCaratula) {
    zip.file('00_Caratula_Entrega_Auditoria.txt', caratulaDeEntrega({ paquete: opciones.nombre, motivo: opciones.motivo, quien: opciones.quien, fecha: opciones.fecha, total: documentos.length, incluidos: incluidos.size }))
  }
  return { zip: await zip.generateAsync({ type: 'blob' }), total: documentos.length, incluidos: incluidos.size, sinPdf }
}
