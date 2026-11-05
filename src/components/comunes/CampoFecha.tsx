import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { formatearFecha, interpretarFecha } from '@/lib/fechas'

interface Props {
  id?: string
  /** Fecha en ISO, o vacío. */
  valor: string
  alCambiar: (iso: string) => void
  'aria-label'?: string
  className?: string
}

/**
 * Fecha escrita como dd/mm/aaaa. No usa el selector nativo porque mostraría el
 * formato del navegador, y la interfaz debe ir siempre en día/mes/año.
 */
export function CampoFecha({ valor, alCambiar, ...resto }: Props) {
  const [texto, setTexto] = useState(valor ? formatearFecha(valor) : '')
  const invalida = texto.trim() !== '' && interpretarFecha(texto) === null

  useEffect(() => {
    setTexto(valor ? formatearFecha(valor) : '')
  }, [valor])

  return (
    <Input
      {...resto}
      inputMode="numeric"
      placeholder="dd/mm/aaaa"
      value={texto}
      aria-invalid={invalida || undefined}
      onChange={(evento) => {
        const nuevo = evento.target.value
        setTexto(nuevo)
        const iso = interpretarFecha(nuevo)
        if (iso) alCambiar(iso)
        else if (nuevo.trim() === '') alCambiar('')
      }}
    />
  )
}
