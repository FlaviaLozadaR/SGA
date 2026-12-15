import { SeccionSeguridad } from './SeccionSeguridad'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

/** Configuración › Roles y Usuarios. */
export const PantallaSeguridad = () => (
  <VistaDeConfiguracion titulo="Roles y Usuarios" descripcion="Usuarios del sistema: estado, rol y gerencias. Solo el administrador puede cambiarlos.">
    <SeccionSeguridad />
  </VistaDeConfiguracion>
)
