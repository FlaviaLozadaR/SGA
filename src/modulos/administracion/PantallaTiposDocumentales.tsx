import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { SeccionTiposDocumentales } from './SeccionTiposDocumentales'

export function PantallaTiposDocumentales() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <EncabezadoPagina
        titulo="Tipos documentales"
        descripcion="Tiempos de retención, gerencias y campos de cada tipo. Solo el administrador puede cambiarlos."
      />
      <SeccionTiposDocumentales />
    </div>
  )
}
