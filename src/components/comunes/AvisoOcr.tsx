import { Info } from 'lucide-react'

/** Aviso discreto, por ejemplo cuando el OCR real no está activo y se usan datos de ejemplo. */
export function AvisoOcr({ mensaje }: { mensaje: string }) {
  return (
    <p role="status" className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      {mensaje}
    </p>
  )
}
