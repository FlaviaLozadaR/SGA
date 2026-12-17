import { SeccionTiposDocumentales } from './SeccionTiposDocumentales'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

/** Configuración › Documentos › Tipos Documentales (el catálogo de campos se abre desde aquí). */
export const PantallaTiposDocumentales = () => (
  <VistaDeConfiguracion titulo="Tipos Documentales" descripcion="Tipos documentales, sus campos, gerencias y si se digitalizan. Solo el administrador puede cambiarlos.">
    <SeccionTiposDocumentales />
  </VistaDeConfiguracion>
)
