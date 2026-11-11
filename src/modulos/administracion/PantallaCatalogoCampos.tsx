import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { SeccionCatalogosYCampos } from './SeccionCatalogosYCampos'

export function PantallaCatalogoCampos() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <EncabezadoPagina
        titulo="Catálogo de campos"
        descripcion="Catálogos y sus campos. Solo el administrador puede cambiarlos."
      />
      <SeccionCatalogosYCampos />
    </div>
  )
}
