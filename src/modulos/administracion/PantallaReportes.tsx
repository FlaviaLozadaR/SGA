import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { SeccionReportes } from './SeccionReportes'

export function PantallaReportes() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <EncabezadoPagina
        titulo="Administración de reportes"
        descripcion="Los reportes del sistema: su nombre, su dirección y los roles que los pueden ver. Solo el administrador puede cambiarlos."
      />
      <SeccionReportes />
    </div>
  )
}
