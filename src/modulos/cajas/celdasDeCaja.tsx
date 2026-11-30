import { Building2, FileText, Folder, MapPin, Package, Warehouse } from 'lucide-react'
import { ETIQUETAS_PROCESO_DE_CAJA, type ProcesoDeCaja } from '@/modelo'

/** Cómo se ven los datos de una caja en las tablas: las mismas piezas en Cajas y en Organizar cajas. */

/** Los títulos de columna de ambas tablas. */
export const COLUMNAS_DE_CAJA = ['Código de caja', 'Archivo', 'Gerencia', 'Ubicación', 'Contenedores (cosidos)', 'Documentos'] as const
export const ENCABEZADO = 'px-4 py-3.5 text-[11px] font-semibold tracking-wide whitespace-nowrap uppercase text-muted-foreground'

/** Azul lo que se queda en Archivo Intermedio; verde lo de Archivo Final. */
const TONO: Record<ProcesoDeCaja, { icono: string; pastilla: string }> = {
  AI: { icono: 'text-azul-oscuro', pastilla: 'bg-azul-oscuro/10 text-azul-oscuro' },
  CE: { icono: 'text-primary', pastilla: 'bg-primary/10 text-primary' },
}

export function CodigoDeCaja({ numero, archivo }: { numero: string; archivo?: ProcesoDeCaja }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-mono text-sm font-semibold whitespace-nowrap">
      <Package className={`size-4 ${archivo ? TONO[archivo].icono : 'text-muted-foreground'}`} aria-hidden />
      {numero}
    </span>
  )
}

export function PastillaDeArchivo({ archivo }: { archivo: ProcesoDeCaja }) {
  const Icono = archivo === 'CE' ? Warehouse : Building2
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONO[archivo].pastilla}`}>
      <Icono className="size-3.5" aria-hidden />
      {ETIQUETAS_PROCESO_DE_CAJA[archivo]}
    </span>
  )
}

export function UbicacionDeCaja({ ubicacion }: { ubicacion: string }) {
  if (!ubicacion) return <span className="text-muted-foreground">—</span>
  return (
    <span className="flex items-start gap-1.5 text-muted-foreground">
      <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
      {ubicacion}
    </span>
  )
}

/** Cuántos cosidos o documentos tiene: apagado cuando no hay ninguno. */
export function Cuenta({ cuantos, de }: { cuantos: number; de: 'cosidos' | 'documentos' }) {
  const Icono = de === 'cosidos' ? Folder : FileText
  const color = cuantos === 0 ? 'bg-muted text-muted-foreground/60' : de === 'cosidos' ? 'bg-azul-oscuro/10 text-azul-oscuro' : 'bg-primary/10 text-primary'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${color}`}>
      <Icono className="size-3.5" aria-hidden />
      {cuantos}
    </span>
  )
}
