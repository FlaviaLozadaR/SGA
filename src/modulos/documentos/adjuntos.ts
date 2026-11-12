import { CAMPOS_BASE, type DatosDocumento, type Documento, type TipoDocumental } from '@/modelo'
import { datosComunes } from './ayudas'
import { documentoADatos } from './formulario'

/** Adjuntos directos de un documento (sin incluir adjuntos de adjuntos). */
export function adjuntosDelDocumento(documentos: readonly Documento[], padreId: string): Documento[] {
  return documentos.filter((d) => d.documentoPadreId === padreId)
}

/** Código de barras del documento principal, o null si no es adjunto o no se encontró en la lista. */
export function codigoPadre(doc: Documento, documentos: readonly Documento[]): string | null {
  if (!doc.documentoPadreId) return null
  return documentos.find((d) => d.id === doc.documentoPadreId)?.codigoBarras ?? null
}

/** Un documento puede tener adjuntos solo si no es él mismo un adjunto (máximo 1 nivel). */
export function puedeAgregarAdjunto(doc: Documento): boolean {
  return doc.documentoPadreId === null
}

/** Campos que el sistema hereda automáticamente del documento principal al crear un adjunto. */
export function datosHeredadosDePadre(
  padre: Documento,
): Pick<DatosDocumento, 'gerenciaId' | 'cajaId' | 'contenedor' | 'nivelSeguridad' | 'formato'> {
  return {
    gerenciaId: padre.gerenciaId,
    cajaId: padre.cajaId,
    contenedor: padre.contenedor,
    nivelSeguridad: padre.nivelSeguridad,
    formato: padre.formato,
  }
}

const PALABRAS_DE_TITULO = /(bolet[ií]n|contrato|factura|informe|carta|acta|orden de|nota|certificad|comprobante|resoluci|adenda|addenda|planilla|recibo|solicitud de)/i
const CODIGO_EN_LA_HOJA = /\b[A-Z]{1,4}-\d{2,}\b/

/**
 * Un título para empezar, sacado de lo que leyó el OCR. Se busca, entre las primeras líneas de la primera página, la que
 * nombra el documento («Boletín de medición»), con su código si lo trae (BM-6117). Si no hay una así, la primera línea con
 * texto (la de la empresa suele ser la primera, por eso no se prefiere). Sin lectura, el nombre del archivo sin extensión.
 * Es solo una propuesta: la persona la revisa antes de guardar.
 */
export function tituloSugeridoDelAdjunto(paginas: readonly { texto: string }[], nombreArchivo: string): string {
  const lineas = (paginas[0]?.texto ?? '')
    .split('\n')
    .map((linea) => linea.replace(/\s+/g, ' ').trim())
    .filter((linea) => linea.length >= 3)
  const cabecera = lineas.slice(0, 15)
  const nombre = cabecera.find((linea) => PALABRAS_DE_TITULO.test(linea))
  if (nombre) {
    const codigo = cabecera.map((linea) => linea.match(CODIGO_EN_LA_HOJA)?.[0]).find((c) => c !== undefined)
    return (codigo && !nombre.includes(codigo) ? `${nombre} ${codigo}` : nombre).slice(0, 80)
  }
  if (lineas[0]) return lineas[0].slice(0, 80)
  return nombreArchivo.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80)
}

/**
 * Los datos de un adjunto nuevo hecho desde la pestaña Adjuntos: toma del principal lo que comparten (tipo, gerencia, caja,
 * contenedor, seguridad…), menos lo que identifica al documento, para que no parezca un duplicado. El título y las páginas
 * son propios del adjunto.
 */
export function datosDelAdjunto(padre: Documento, tipo: TipoDocumental | undefined, propios: { titulo: string; cantidadPaginas: number }): DatosDocumento {
  const comunes = datosComunes(padre, tipo)
  const datos: DatosDocumento = {
    ...documentoADatos(padre),
    ...comunes,
    documentoPadreId: padre.id,
    codigoDocumento: null,
    titulo: propios.titulo.trim(),
    folio: null,
    observaciones: null,
    cantidadPaginas: propios.cantidadPaginas,
    motivoDuplicado: null,
    // Lo que identifica al documento no se copia: los datos fijos que `datosComunes` dejó fuera se vacían...
    valoresCampos: comunes.valoresCampos ?? {},
  }
  for (const campo of CAMPOS_BASE) if (!(campo in comunes)) Object.assign(datos, { [campo]: null })
  return datos
}
