import { normalizarTexto } from '@/lib/texto'
import { cajasDelDocumento, esArchivoFinal, type Documento, type EventoHistorial, type Id, type Solicitud } from '@/modelo'

/** Una fila de «Archivo Final»: un documento ya despachado a Archivo Externo, con su solicitud y cuánto tardó todo el proceso. */
export interface FilaDeArchivoFinal {
  documento: Documento
  solicitud: Solicitud
  /** Cuándo entró la solicitud (en ISO): su primer evento del historial o, si no hay, su fecha de recepción. */
  ingreso: string
  /** Cuándo se despachó (en ISO). */
  cierre: string
  /** Milisegundos entre el ingreso y el cierre; `null` si las fechas no se entienden. */
  duracionMs: number | null
}

const aMilisegundos = (iso: string) => Date.parse(iso.length === 10 ? `${iso}T00:00:00` : iso)

export function filasDeArchivoFinal(documentos: readonly Documento[], solicitudes: readonly Solicitud[], historial: readonly EventoHistorial[]): FilaDeArchivoFinal[] {
  const solicitudDe = new Map(solicitudes.map((s) => [s.id, s]))
  const primerEvento = new Map<Id, string>()
  for (const evento of historial) {
    if (evento.entidad !== 'solicitud') continue
    const anterior = primerEvento.get(evento.entidadId)
    if (!anterior || evento.fecha < anterior) primerEvento.set(evento.entidadId, evento.fecha)
  }
  const filas = documentos.flatMap((documento): FilaDeArchivoFinal[] => {
    const solicitud = solicitudDe.get(documento.solicitudId)
    if (!solicitud || !esArchivoFinal(documento) || !documento.despachoExterno) return []
    const ingreso = primerEvento.get(solicitud.id) ?? solicitud.fechaRecepcion
    const cierre = documento.despachoExterno.fecha
    const duracion = aMilisegundos(cierre) - aMilisegundos(ingreso)
    return [{ documento, solicitud, ingreso, cierre, duracionMs: Number.isNaN(duracion) ? null : Math.max(0, duracion) }]
  })
  // Lo despachado más recientemente, primero.
  return filas.sort((a, b) => b.cierre.localeCompare(a.cierre) || a.documento.id.localeCompare(b.documento.id))
}

export interface FiltrosDeArchivoFinal {
  texto: string
  /** Las gerencias que se ven (la elegida y sus subáreas); vacío = todas. */
  gerenciaIds: ReadonlySet<Id>
  origen: 'todos' | 'digital' | 'fisico'
  /** Fecha de ingreso de la solicitud, `AAAA-MM-DD`; vacío = sin límite. */
  desde: string
  hasta: string
}

export const FILTROS_DE_ARCHIVO_FINAL_VACIOS: FiltrosDeArchivoFinal = { texto: '', gerenciaIds: new Set(), origen: 'todos', desde: '', hasta: '' }

/** Lo que se puede escribir para encontrar un documento: códigos, caja, contenedor, remesa, responsable. */
function textoDeBusqueda(fila: FilaDeArchivoFinal, nombreDe: (id: Id) => string): string {
  const { documento, solicitud } = fila
  const despacho = documento.despachoExterno!
  return [
    solicitud.codigoGenerico,
    documento.codigoDocumento,
    documento.codigoBarras,
    documento.titulo,
    despacho.cajaExterna,
    despacho.contenedor,
    despacho.remesa,
    cajasDelDocumento(documento).archivo_intermedio?.caja,
    nombreDe(despacho.responsableId ?? despacho.porId),
  ]
    .filter(Boolean)
    .join(' ')
}

export function filtrarArchivoFinal(filas: readonly FilaDeArchivoFinal[], filtros: FiltrosDeArchivoFinal, nombreDe: (id: Id) => string): FilaDeArchivoFinal[] {
  const palabras = normalizarTexto(filtros.texto).split(/\s+/).filter(Boolean)
  return filas.filter((fila) => {
    if (filtros.gerenciaIds.size > 0 && !filtros.gerenciaIds.has(fila.documento.gerenciaId)) return false
    if (filtros.origen !== 'todos' && fila.solicitud.formato !== filtros.origen) return false
    const dia = fila.ingreso.slice(0, 10)
    if (filtros.desde && dia < filtros.desde) return false
    if (filtros.hasta && dia > filtros.hasta) return false
    if (palabras.length === 0) return true
    const indice = normalizarTexto(textoDeBusqueda(fila, nombreDe))
    return palabras.every((p) => indice.includes(p))
  })
}

/** «3h 10m», «1d 1h 45m»: cuánto tardó el proceso, en pocas palabras. `null` si no se sabe. */
export function formatearDuracion(ms: number | null): string | null {
  if (ms === null) return null
  const minutos = Math.floor(ms / 60_000)
  const dias = Math.floor(minutos / 1440)
  const horas = Math.floor((minutos % 1440) / 60)
  const resto = minutos % 60
  if (dias > 0) return `${dias}d ${horas}h ${String(resto).padStart(2, '0')}m`
  if (horas > 0) return `${horas}h ${String(resto).padStart(2, '0')}m`
  return `${resto}m`
}
