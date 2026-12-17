import { Check } from 'lucide-react'

/** Un visto verde, discreto, junto al documento que ya tiene su PDF. */
export function ConPdf() {
  return (
    <span className="ml-1 inline-block align-middle" title="PDF cargado">
      <Check className="size-3.5 text-emerald-600" aria-hidden />
      <span className="sr-only">PDF cargado</span>
    </span>
  )
}
