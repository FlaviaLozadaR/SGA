import { useSesion } from '@/sesion/sesion'
import { InicioCompartido } from './InicioCompartido'
import { InicioUsuario } from './InicioUsuario'

export function PantallaInicio() {
  const { rol } = useSesion()
  if (rol === 'usuario') return <InicioUsuario />
  return <InicioCompartido />
}
