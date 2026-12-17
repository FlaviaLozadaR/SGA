import { normalizarTexto } from '@/lib/texto'
import {
  CAMPOS_BASE,
  clavesIdentificadoras,
  esCampoPropio,
  idDeCampoPropio,
  type CampoBase,
  type DatosDocumento,
  type Documento,
  type Id,
  type TipoDocumental,
} from '@/modelo'

// ---------- Autocompletar con lo ya registrado ----------

/** Datos de la contratación que se repiten entre documentos del mismo pedido. */
const DATOS_DEL_PEDIDO: readonly CampoBase[] = ['ges', 'contratoMarco', 'proveedorId']

export interface DatosRecordados {
  /** Los campos base que se pueden completar, con el valor del documento más reciente que los tiene. */
  datos: Partial<Record<CampoBase, string>>
  /** Cuántos documentos ya registrados tienen ese número de pedido. */
  documentos: number
}

/**
 * El número de pedido se repite entre los documentos de un mismo contrato: si ya se registró alguno, se
 * ofrece completar el HES, el contrato marco y el proveedor. Solo ofrece; nunca escribe por su cuenta.
 */
export function recordarPorPedido(
  documentos: readonly Documento[],
  numeroPedido: string,
  excluirId?: Id,
): DatosRecordados | null {
  const buscado = normalizarTexto(numeroPedido)
  if (buscado === '') return null
  const mismos = documentos
    .filter((d) => d.id !== excluirId && d.estado !== 'anulado' && d.numeroPedido && normalizarTexto(d.numeroPedido) === buscado)
    // Los más recientes primero: sus datos son los que mejor reflejan el estado actual del contrato.
    .sort((a, b) => b.id.localeCompare(a.id))
  if (mismos.length === 0) return null
  const datos: Partial<Record<CampoBase, string>> = {}
  for (const campo of DATOS_DEL_PEDIDO) {
    const valor = mismos.map((d) => d[campo]).find((v) => v !== null && v !== '')
    if (valor) datos[campo] = valor
  }
  return Object.keys(datos).length > 0 ? { datos, documentos: mismos.length } : null
}

// ---------- "Crear uno como este" ----------

/**
 * Los datos que se repiten entre documentos de una misma entrega. No se copia lo que identifica a un
 * documento (sus campos identificadores, el código, el título, el folio ni las observaciones) ni lo
 * que depende del archivo (las páginas).
 */
export function datosComunes(origen: DatosDocumento | Documento, tipo: TipoDocumental | undefined): Partial<DatosDocumento> {
  const identificadores = new Set<string>(tipo ? clavesIdentificadoras(tipo) : [])
  const comunes: Partial<DatosDocumento> = {
    gerenciaId: origen.gerenciaId,
    tipoDocumentalId: origen.tipoDocumentalId,
    version: origen.version,
    seDigitaliza: origen.seDigitaliza,
    seEscanea: origen.seEscanea,
    formato: origen.formato,
    nivelSeguridad: origen.nivelSeguridad,
    tema: origen.tema,
    cajaId: origen.cajaId,
    contenedor: origen.contenedor,
    fechaDocumento: origen.fechaDocumento,
  }
  for (const campo of CAMPOS_BASE) {
    if (!identificadores.has(campo)) Object.assign(comunes, { [campo]: origen[campo] })
  }
  const valoresCampos: Record<Id, string> = {}
  for (const [id, valor] of Object.entries(origen.valoresCampos)) {
    if (!identificadores.has(`valoresCampos.${id}`)) valoresCampos[id] = valor
  }
  comunes.valoresCampos = valoresCampos
  return comunes
}

/** ¿Es un campo propio de un tipo? Sirve para recorrer los identificadores. */
export const esIdentificadorPropio = (clave: string) => esCampoPropio(clave) && idDeCampoPropio(clave) !== ''
