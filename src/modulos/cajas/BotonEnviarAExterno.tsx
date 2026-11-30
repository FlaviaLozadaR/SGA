import { Truck } from 'lucide-react'

/** El botón de enviar a Archivo Externo, igual en todas las vistas. `marcados` se muestra cuando ya se puede enviar. */
export function BotonEnviarAExterno({ deshabilitado, marcados, alPulsar }: { deshabilitado: boolean; marcados: number; alPulsar: () => void }) {
  return (
    <button
      type="button"
      disabled={deshabilitado}
      onClick={alPulsar}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-azul-oscuro/40 bg-azul-oscuro/15 pr-4 pl-1.5 text-sm font-semibold whitespace-nowrap text-azul-oscuro shadow-sm transition hover:bg-azul-oscuro/25 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-azul-oscuro/20 disabled:bg-azul-oscuro/10 disabled:text-azul-oscuro/60 disabled:shadow-none"
    >
      <span className="grid size-7 place-items-center rounded-full bg-white/70">
        <Truck className="size-4" aria-hidden />
      </span>
      Enviar a Archivo Externo
      {!deshabilitado && <span className="min-w-5 rounded-full bg-azul-oscuro px-1.5 text-center text-xs text-white tabular-nums">{marcados}</span>}
    </button>
  )
}
