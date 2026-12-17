import { normalizarTexto } from '@/lib/texto'
import { carpetaAdmiteCambios, nombreDelTipoDeCarpeta, type Carpeta, type TipoDeCarpeta, type Documento, type EstadoCarpeta, type Id, type Solicitud } from '@/modelo'
import { etapaDelDocumento, type Etapa } from '@/modelo/reglas/etapasDelFlujo'
import { COLOR_ETAPA } from '../inicio/etapas'
import { fechaParaBuscar, palabrasBuscadas } from '../busqueda/motorDeBusqueda'

export const NOMBRE_DE_ETAPA: Record<Etapa, string> = {
  recoleccion: 'Recolección',
  ingreso: 'Ingreso',
  procesamiento: 'Producción',
  calidad: 'Control de Calidad',
  digitalizacion: 'Digitalización',
  archivo: 'Archivo Intermedio',
}

/** La etapa que se muestra de un documento: «Archivo Final» si ya salió, o «—» si está anulado. */
export function etapaEnTexto(documento: Documento, solicitud: Solicitud | undefined): string {
  if (documento.despachoExterno) return 'Archivo Final'
  const etapa = etapaDelDocumento(documento, solicitud)
  return etapa ? NOMBRE_DE_ETAPA[etapa] : '—'
}

export const documentosDeLaCarpeta = (documentos: readonly Documento[], carpetaId: Id): Documento[] => documentos.filter((d) => d.carpetaId === carpetaId && d.estado !== 'anulado')

export interface FiltrosDeCarpetas {
  texto: string
  tipo: string
  estado: EstadoCarpeta | ''
}

/** Busca por nombre, código EXP-, número de proceso o descripción. */
export function filtrarCarpetas(carpetas: readonly Carpeta[], f: FiltrosDeCarpetas, tipos: readonly TipoDeCarpeta[]): Carpeta[] {
  const palabras = normalizarTexto(f.texto).split(/\s+/).filter(Boolean)
  return carpetas.filter((c) => {
    if (f.tipo && c.tipo !== f.tipo) return false
    if (f.estado && c.estado !== f.estado) return false
    const indice = normalizarTexto([c.codigo, c.numeroProceso, c.nombre, c.descripcion, nombreDelTipoDeCarpeta(c.tipo, tipos)].join(' '))
    return palabras.every((p) => indice.includes(p))
  })
}

/**
 * ¿El documento coincide con lo escrito? Mira todos sus datos (códigos, título, pedido, contrato, fecha, origen y campos del
 * tipo) y lo que la pantalla sume en `extra` (tipo, gerencia, empresa…). Se puede pegar el texto tal como se ve en la lista.
 */
export function coincideConElDocumento(d: Documento, texto: string, extra = ''): boolean {
  const indice = normalizarTexto(
    [d.codigoDocumento, d.codigoBarras, d.titulo, d.numeroPedido, d.contratoMarco, d.formato === 'digital' ? 'digital' : 'físico', fechaParaBuscar(d.fechaDocumento), ...Object.values(d.valoresCampos ?? {}), extra].filter(Boolean).join(' '),
  )
  return palabrasBuscadas(texto).every((p) => indice.includes(p))
}

/** Los documentos que se pueden agregar a la carpeta: no anulados y que aún no están en ella. */
export function candidatosParaCarpeta(documentos: readonly Documento[], carpeta: Carpeta, texto: string, extraDe: (d: Documento) => string = () => ''): Documento[] {
  if (!carpetaAdmiteCambios(carpeta)) return []
  return documentos.filter((d) => d.estado !== 'anulado' && d.carpetaId !== carpeta.id && coincideConElDocumento(d, texto, extraDe(d)))
}

export const COLOR_ESTADO_CARPETA: Record<EstadoCarpeta, string> = {
  activa: 'bg-primary/10 text-primary',
  en_auditoria: 'bg-amber-100 text-amber-800',
  cerrada: 'bg-muted text-muted-foreground',
}

/** El color de la etapa del documento (solo la letra, como en el resto de pantallas). */
export function colorDeEtapaEnTexto(documento: Documento, solicitud: Solicitud | undefined): string {
  if (documento.despachoExterno) return COLOR_ETAPA.archivo
  const etapa = etapaDelDocumento(documento, solicitud)
  return etapa ? COLOR_ETAPA[etapa] : 'text-muted-foreground'
}
