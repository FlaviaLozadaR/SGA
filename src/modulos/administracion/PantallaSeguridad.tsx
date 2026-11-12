import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { SeccionSeguridad } from './SeccionSeguridad'

export function PantallaSeguridad() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <EncabezadoPagina
        titulo="Seguridad"
        descripcion="Usuarios del sistema: estado, rol, accesos y permisos por gerencia. Solo el administrador puede cambiarlos."
      />
      <SeccionSeguridad />
    </div>
  )
}
