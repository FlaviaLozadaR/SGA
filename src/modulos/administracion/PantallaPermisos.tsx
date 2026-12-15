import { SeccionVisualizacion } from './SeccionVisualizacion'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

/** Configuración › Permisos: qué gerencias, además de la suya, puede consultar cada persona. */
export const PantallaPermisos = () => (
  <VistaDeConfiguracion
    titulo="Permisos"
    descripcion="El Usuario y el Gestor ven los documentos de su gerencia principal y de las adicionales que marques aquí, con sus subáreas. Administrador, Supervisor y Auxiliar ven todo."
  >
    <SeccionVisualizacion />
  </VistaDeConfiguracion>
)
