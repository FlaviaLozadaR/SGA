import { CalendarDays } from 'lucide-react'
import { useEffect, useState, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatearEntradaFecha, formatearFecha, interpretarFecha } from '@/lib/fechas'
import { Calendario } from './Calendario'

/**
 * Los campos de fecha muestran dd/mm/aaaa; las barras se insertan al escribir solo los números. También se puede elegir en
 * un calendario. No usa el selector nativo del
 * navegador porque mostraría el formato del navegador, y la interfaz debe ir siempre en día/mes/año.
 */

type PropsInput = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'placeholder' | 'inputMode'>

interface PropsEntrada extends PropsInput {
  texto: string
  alEscribir: (texto: string) => void
  /** Fecha del texto, en ISO, o vacío si no es una fecha real. Es la que marca el calendario. */
  iso: string
  alElegir: (iso: string) => void
  /** Si el campo puede quedar vacío, el calendario ofrece «Borrar». */
  alBorrar?: (() => void) | undefined
  invalida: boolean
}

function EntradaConCalendario({ texto, alEscribir, iso, alElegir, alBorrar, invalida, className, disabled, ...resto }: PropsEntrada) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverAnchor asChild>
        <div className="relative">
          <Input
            {...resto}
            disabled={disabled}
            inputMode="numeric"
            autoComplete="off"
            placeholder="dd/mm/aaaa"
            value={texto}
            aria-invalid={invalida || resto['aria-invalid'] || undefined}
            className={['pr-10', className].filter(Boolean).join(' ')}
            onChange={(evento) => alEscribir(evento.target.value)}
          />
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={disabled}
              aria-label="Abrir calendario"
              className="absolute top-1/2 right-1 -translate-y-1/2"
            >
              <CalendarDays aria-hidden />
            </Button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="end" className="w-auto p-3" aria-label="Elegir fecha">
        <Calendario
          valor={iso}
          alElegir={(elegida) => {
            alElegir(elegida)
            setAbierto(false)
          }}
          {...(alBorrar && {
            alBorrar: () => {
              alBorrar()
              setAbierto(false)
            },
          })}
        />
      </PopoverContent>
    </Popover>
  )
}

interface Props extends PropsInput {
  /** Fecha en ISO, o vacío. */
  valor: string
  alCambiar: (iso: string) => void
  /**
   * Si lo escrito no es una fecha real, avisa con vacío. Para formularios, donde no se debe guardar una fecha anterior
   * mientras el texto muestra otra cosa.
   */
  vaciarSiEsInvalida?: boolean
}

/** Campo de fecha que entrega y recibe la fecha en ISO. */
export function CampoFecha({ valor, alCambiar, vaciarSiEsInvalida = false, ...resto }: Props) {
  const [texto, setTexto] = useState(valor ? formatearFecha(valor) : '')
  const invalida = texto.trim() !== '' && interpretarFecha(texto) === null

  useEffect(() => {
    setTexto(valor ? formatearFecha(valor) : '')
  }, [valor])

  return (
    <EntradaConCalendario
      {...resto}
      texto={texto}
      invalida={invalida}
      iso={valor}
      alBorrar={() => {
        setTexto('')
        alCambiar('')
      }}
      alEscribir={(nuevo) => {
        const entrada = formatearEntradaFecha(nuevo)
        setTexto(entrada)
        const iso = interpretarFecha(entrada)
        if (iso) alCambiar(iso)
        else if (entrada.trim() === '' || vaciarSiEsInvalida) alCambiar('')
      }}
      alElegir={(iso) => {
        setTexto(formatearFecha(iso))
        alCambiar(iso)
      }}
    />
  )
}

interface PropsTexto extends PropsInput {
  /** Lo escrito como fecha; se conserva tal cual para que el formulario pueda avisar de lo que no es válido. */
  value: string
  onChange: (texto: string) => void
}

/** Campo de fecha para formularios que guardan el texto de fecha (con `Controller`). */
export function CampoFechaTexto({ value, onChange, onBlur, ...resto }: PropsTexto) {
  const texto = formatearEntradaFecha(value)
  const iso = interpretarFecha(texto) ?? ''
  return (
    <EntradaConCalendario
      {...resto}
      onBlur={(evento) => {
        if (value !== texto) onChange(texto)
        onBlur?.(evento)
      }}
      texto={texto}
      iso={iso}
      invalida={false}
      alEscribir={(nuevo) => onChange(formatearEntradaFecha(nuevo))}
      alElegir={(elegida) => onChange(formatearFecha(elegida))}
      alBorrar={() => onChange('')}
    />
  )
}
