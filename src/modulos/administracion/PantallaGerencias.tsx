import { SeccionEstructuraDeGerencias } from './SeccionEstructuraDeGerencias'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

/** Configuración › Gerencias. */
export const PantallaGerencias = () => (
  <VistaDeConfiguracion titulo="Gerencias" descripcion="Las siglas propietarias de documentación. Solo el administrador puede agregarlas.">
    <SeccionEstructuraDeGerencias />
  </VistaDeConfiguracion>
)
