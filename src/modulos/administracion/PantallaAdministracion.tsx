import { ListTree } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { PantallaPendiente } from '@/components/comunes/PantallaPendiente'
import { PANTALLAS } from '@/navegacion/pantallas'

const ESTA = PANTALLAS.find((p) => p.id === 'administracion')!
const CATALOGO = PANTALLAS.find((p) => p.id === 'catalogo-campos')!

/** Resumen de Administración. Los catálogos y campos viven en su propio ítem del menú (Configuración). */
export function PantallaAdministracion() {
  return (
    <div className="flex flex-col gap-6">
      <BotonVolver a="/">Volver al inicio</BotonVolver>
      <Link to={CATALOGO.ruta} className="flex items-center gap-2 self-start rounded-lg border bg-card px-4 py-3 text-sm hover:bg-muted">
        <ListTree className="size-4 text-primary" aria-hidden />
        Catálogos y campos: ir a Configuración › {CATALOGO.titulo}
      </Link>
      <PantallaPendiente pantalla={ESTA} />
    </div>
  )
}
