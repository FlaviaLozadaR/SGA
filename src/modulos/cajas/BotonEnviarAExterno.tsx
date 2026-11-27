import { Truck } from 'lucide-react'

/** El botón de enviar a Archivo Externo, igual en todas las vistas. `marcados` se muestra cuando ya se puede enviar. */
export function BotonEnviarAExterno({ deshabilitado, marcados, alPulsar }: { deshabilitado: boolean; marcados: number; alPulsar: () => void }) {
  return (
    <button
      type="button"
      disabled={deshabilitado}
      onClick={alPulsar}
      className="inline-flex h-10 items-center gap-2 rounded-full bg-azul-oscuro pr-4 pl-1.5 text-sm font-semibold whitespace-nowrap text-white shadow-sm transition hover:shadow-md hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:hover:brightness-100"
    >
      <span className={`grid size-7 place-items-center rounded-full ${deshabilitado ? 'bg-background' : 'bg-white/20'}`}>
        <Truck className="size-4" aria-hidden />
      </span>
      Enviar a Archivo Externo
      {!deshabilitado && <span className="min-w-5 rounded-full bg-white px-1.5 text-center text-xs text-azul-oscuro tabular-nums">{marcados}</span>}
    </button>
  )
}
