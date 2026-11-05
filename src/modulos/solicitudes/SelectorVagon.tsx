import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { PropsControl } from '@/components/comunes/Campo'
import { useDatosComunes } from '@/sesion/datos-comunes'

interface Props {
  valor: string
  alCambiar: (ubicacion: string) => void
  control: PropsControl
}

export function SelectorVagon({ valor, alCambiar, control }: Props) {
  const { configuracion } = useDatosComunes()
  return (
    <Select value={valor} onValueChange={alCambiar}>
      <SelectTrigger className="w-full" {...control}>
        <SelectValue placeholder="Elige un vagón" />
      </SelectTrigger>
      <SelectContent>
        {configuracion.ubicacionesTemporales.map((ubicacion) => (
          <SelectItem key={ubicacion} value={ubicacion}>
            {ubicacion}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
