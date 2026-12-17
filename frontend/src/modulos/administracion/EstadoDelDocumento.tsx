import { Check, Clock } from 'lucide-react'

/** «Completado» (visto) o «Pendiente» (reloj), sin detallar qué falta. Con `soloIcono`, el nombre queda como ayuda al pasar el ratón. */
export function EstadoDeCarga({ completo, soloIcono = false }: { completo: boolean; soloIcono?: boolean }) {
  const texto = completo ? 'Completado' : 'Pendiente'
  const Icono = completo ? Check : Clock
  return (
    <span title={soloIcono ? texto : undefined} className={`inline-flex items-center gap-1 font-sans text-xs font-semibold whitespace-nowrap ${completo ? 'text-emerald-700' : 'text-amber-700'}`}>
      <Icono className={soloIcono ? 'size-4' : 'size-3.5'} aria-hidden />
      <span className={soloIcono ? 'sr-only' : undefined}>{texto}</span>
    </span>
  )
}
