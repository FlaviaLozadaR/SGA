import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { SeccionCatalogosYCampos } from './SeccionCatalogosYCampos'

export function PantallaAdministracion() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <EncabezadoPagina
        titulo="Administración"
        descripcion="Catálogos y campos del sistema. Solo el administrador puede cambiarlos."
      />
      <SeccionCatalogosYCampos />
    </div>
  )
}
