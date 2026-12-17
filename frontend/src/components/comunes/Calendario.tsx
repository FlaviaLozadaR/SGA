import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DIAS_SEMANA_CORTOS, fechaEnPalabras, mesDe, NOMBRES_MES, semanasDelMes } from '@/lib/calendario'
import { fechaLocalHoy, sumarDias, sumarMeses } from '@/lib/fechas'
import { cn } from '@/lib/utils'

interface Props {
  /** Fecha elegida, en ISO, o vacío. */
  valor: string
  alElegir: (iso: string) => void
  /** Si se da, aparece «Borrar»: el campo se puede dejar vacío. */
  alBorrar?: () => void
}

const ANIO_MAS_ANTIGUO = 1950
const ANIOS_HACIA_ADELANTE = 10

const claseSelect =
  'h-8 rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none'

/**
 * Calendario de un mes, con lunes primero. Se maneja con el teclado: las flechas mueven el día, Inicio y Fin van al
 * principio y al final de la semana, y Re Pág y Av Pág cambian de mes.
 */
export function Calendario({ valor, alElegir, alBorrar }: Props) {
  const hoy = fechaLocalHoy()
  const inicial = valor || hoy
  const [vista, setVista] = useState(() => mesDe(inicial))
  const [foco, setFoco] = useState(inicial)
  const rejilla = useRef<HTMLDivElement>(null)
  const pideFoco = useRef(true)

  // Al abrir, y cuando el teclado mueve el día, el foco va al día que corresponde.
  useEffect(() => {
    if (!pideFoco.current) return
    pideFoco.current = false
    rejilla.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
  })

  const semanas = semanasDelMes(vista.anio, vista.mes)
  const primeroDelMes = semanas.flat().find((d) => d.delMes)!.iso
  const enfocable = mesDe(foco).mes === vista.mes && mesDe(foco).anio === vista.anio ? foco : primeroDelMes
  const anios = Array.from(
    { length: Number(hoy.slice(0, 4)) + ANIOS_HACIA_ADELANTE - ANIO_MAS_ANTIGUO + 1 },
    (_, i) => ANIO_MAS_ANTIGUO + i,
  )
  if (!anios.includes(vista.anio)) anios.push(vista.anio)

  const irAlMes = (cambio: number) => {
    const destino = sumarMeses(`${vista.anio}-${String(vista.mes + 1).padStart(2, '0')}-01`, cambio)
    setVista(mesDe(destino))
  }

  const moverFoco = (destino: string) => {
    pideFoco.current = true
    setFoco(destino)
    setVista(mesDe(destino))
  }

  const alPulsar = (evento: KeyboardEvent) => {
    const cambios: Record<string, () => string> = {
      ArrowLeft: () => sumarDias(enfocable, -1),
      ArrowRight: () => sumarDias(enfocable, 1),
      ArrowUp: () => sumarDias(enfocable, -7),
      ArrowDown: () => sumarDias(enfocable, 7),
      Home: () => sumarDias(enfocable, -((new Date(`${enfocable}T00:00:00Z`).getUTCDay() + 6) % 7)),
      End: () => sumarDias(enfocable, 6 - ((new Date(`${enfocable}T00:00:00Z`).getUTCDay() + 6) % 7)),
      PageUp: () => sumarMeses(enfocable, -1),
      PageDown: () => sumarMeses(enfocable, 1),
    }
    const cambio = cambios[evento.key]
    if (!cambio) return
    evento.preventDefault()
    moverFoco(cambio())
  }

  return (
    <div role="group" aria-label="Calendario" className="space-y-3">
      <div className="flex items-center justify-between gap-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Mes anterior" onClick={() => irAlMes(-1)}>
          <ChevronLeft aria-hidden />
        </Button>
        <div className="flex items-center gap-1">
          <select
            aria-label="Mes"
            className={claseSelect}
            value={vista.mes}
            onChange={(e) => setVista({ ...vista, mes: Number(e.target.value) })}
          >
            {NOMBRES_MES.map((nombre, indice) => (
              <option key={nombre} value={indice}>
                {nombre.charAt(0).toUpperCase() + nombre.slice(1)}
              </option>
            ))}
          </select>
          <select
            aria-label="Año"
            className={claseSelect}
            value={vista.anio}
            onChange={(e) => setVista({ ...vista, anio: Number(e.target.value) })}
          >
            {anios.sort((a, b) => a - b).map((anio) => (
              <option key={anio} value={anio}>
                {anio}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Mes siguiente" onClick={() => irAlMes(1)}>
          <ChevronRight aria-hidden />
        </Button>
      </div>

      <div ref={rejilla} onKeyDown={alPulsar} className="grid grid-cols-7 gap-y-0.5 text-center">
        {DIAS_SEMANA_CORTOS.map((dia) => (
          <span key={dia} aria-hidden className="pb-1 text-xs font-medium text-muted-foreground">
            {dia}
          </span>
        ))}
        {semanas.flat().map(({ iso, delMes }) => {
          const elegido = iso === valor
          return (
            <button
              key={iso}
              type="button"
              tabIndex={iso === enfocable ? 0 : -1}
              aria-label={fechaEnPalabras(iso)}
              aria-pressed={elegido}
              aria-current={iso === hoy ? 'date' : undefined}
              onClick={() => alElegir(iso)}
              className={cn(
                'mx-auto size-8 rounded-md text-sm tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                elegido ? 'bg-primary font-medium text-primary-foreground' : 'hover:bg-muted',
                !delMes && !elegido && 'text-muted-foreground',
                iso === hoy && !elegido && 'font-semibold ring-1 ring-primary',
              )}
            >
              {Number(iso.slice(8, 10))}
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between border-t pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => alElegir(hoy)}>
          Hoy
        </Button>
        {alBorrar && (
          <Button type="button" variant="ghost" size="sm" onClick={alBorrar}>
            Borrar
          </Button>
        )}
      </div>
    </div>
  )
}
