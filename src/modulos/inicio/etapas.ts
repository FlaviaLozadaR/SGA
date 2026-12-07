import { Archive, ClipboardCheck, Inbox, Layers, ScanLine, Truck, type LucideIcon } from 'lucide-react'
import type { Documento, Lote, Solicitud } from '@/modelo'
import { etapaDeLaSolicitud } from '../administracion/etapasDelFlujo'

export const dos = (n: number) => String(n).padStart(2, '0')

export type Etapa = 'recoleccion' | 'ingreso' | 'procesamiento' | 'calidad' | 'digitalizacion' | 'archivo'

export const ETAPAS: { id: Etapa; titulo: string; ayuda: string; icono: LucideIcon; barra: string; tono: string }[] = [
  { id: 'recoleccion', titulo: '01. Recolección', ayuda: 'Entrega física pendiente de retiro en estación', icono: Truck, barra: 'bg-orange-600', tono: 'text-orange-600' },
  { id: 'ingreso', titulo: '02. Ingreso', ayuda: 'Documentación recibida en mesa de archivo', icono: Inbox, barra: 'bg-sky-600', tono: 'text-sky-700' },
  { id: 'procesamiento', titulo: '03. Producción', ayuda: 'Clasificación y carga de metadatos', icono: Layers, barra: 'bg-teal-500', tono: 'text-teal-600' },
  { id: 'calidad', titulo: '04. Control de Calidad', ayuda: 'Verificación de campos y legibilidad', icono: ClipboardCheck, barra: 'bg-amber-500', tono: 'text-amber-600' },
  { id: 'digitalizacion', titulo: '05. Digitalización', ayuda: 'Escaneo e indexación OCR de soporte físico', icono: ScanLine, barra: 'bg-sky-500', tono: 'text-sky-600' },
  { id: 'archivo', titulo: '06. Archivo', ayuda: 'Resguardo definitivo y disponible para consulta', icono: Archive, barra: 'bg-primary', tono: 'text-primary' },
]

/** En qué etapa del flujo está una solicitud. Calidad no es un estado de la solicitud: sale de sus documentos. */
export function etapaDe(solicitud: Solicitud, enCalidad: ReadonlySet<string>): Etapa | null {
  const etapa = etapaDeLaSolicitud(solicitud, enCalidad)
  return etapa === 'produccion' ? 'procesamiento' : etapa
}

/** Cuántas solicitudes hay en cada etapa, más lo que necesitan los contadores del Inicio. */
export function resumir(solicitudes: readonly Solicitud[], documentos: readonly Documento[]) {
  const enCalidad = new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
  const porEtapa: Record<Etapa, number> = { recoleccion: 0, ingreso: 0, procesamiento: 0, calidad: 0, digitalizacion: 0, archivo: 0 }
  for (const s of solicitudes) {
    const etapa = etapaDe(s, enCalidad)
    if (etapa) porEtapa[etapa] += 1
  }
  const ingreso = solicitudes.filter((s) => {
    const etapa = etapaDe(s, enCalidad)
    return etapa === 'recoleccion' || etapa === 'ingreso'
  })
  return {
    porEtapa,
    enCalidad,
    fisicas: ingreso.filter((s) => s.formato !== 'digital').length,
    digitales: ingreso.filter((s) => s.formato === 'digital').length,
    publicados: documentos.filter((d) => d.estado === 'publicado').length,
  }
}

export type ResumenDeEtapas = ReturnType<typeof resumir>

/**
 * Documentos publicados cuyo lote se aprobó en el mes de `hoy`, y qué porcentaje de ellos tiene su código de barras
 * (la trazabilidad). `porcentaje` es `null` si no hay ninguno.
 */
export function archivadosDelMes(lotes: readonly Lote[], documentos: readonly Documento[], hoy: string) {
  const delMes = new Set(lotes.filter((l) => l.fechaAprobado?.slice(0, 7) === hoy.slice(0, 7)).map((l) => l.id))
  const archivados = documentos.filter((d) => d.estado === 'publicado' && d.loteId !== null && delMes.has(d.loteId))
  const conCodigo = archivados.filter((d) => d.codigoBarras).length
  return { total: archivados.length, porcentaje: archivados.length > 0 ? Math.round((conCodigo * 100) / archivados.length) : null }
}

/** Los textos de apoyo de los cuatro contadores del Inicio, con los datos de verdad. */
export function textosDelFlujo(resumen: ResumenDeEtapas, archivados: ReturnType<typeof archivadosDelMes>) {
  return {
    ingreso: `${resumen.fisicas} físicas · ${resumen.digitales} digitales`,
    procesoYControl: 'Producción y revisión QA',
    digitalizacion: 'Lote físico en escaneo OCR',
    archivados: archivados.porcentaje === null ? 'Sin documentos archivados este mes' : `${archivados.porcentaje}% con código de trazabilidad`,
  }
}

/** El color de cada etapa, el mismo en todas las pantallas: solo la letra, sin fondo. */
export const COLOR_ETAPA: Record<Etapa, string> = {
  recoleccion: 'text-orange-700',
  ingreso: 'text-sky-700',
  procesamiento: 'text-teal-700',
  calidad: 'text-amber-700',
  digitalizacion: 'text-sky-700',
  archivo: 'text-emerald-700',
}

/** El mismo color cuando solo se tiene el nombre («Producción», «Archivo Intermedio»…). */
export function colorDeEtapaPorNombre(nombre: string): string {
  const etapa = ETAPAS.find((e) => nombre.toLowerCase().startsWith(e.titulo.slice(4).toLowerCase()))
  return etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'
}
