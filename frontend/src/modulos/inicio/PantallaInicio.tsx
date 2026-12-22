import { useSesion } from '@/sesion/sesion'
import { InicioAuxiliar } from './InicioAuxiliar'
import { InicioCompartido } from './InicioCompartido'
import { InicioGestor } from './InicioGestor'
import { InicioUsuario } from './InicioUsuario'

export function PantallaInicio() {
  const { rol } = useSesion()
  if (rol === 'gestor') return <InicioGestor />
  if (rol === 'usuario') return <InicioUsuario />
  if (rol === 'auxiliar') return <InicioAuxiliar />
  return <InicioCompartido />
}
