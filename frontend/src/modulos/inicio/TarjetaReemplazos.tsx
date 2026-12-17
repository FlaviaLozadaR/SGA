import { UserRoundCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { posiblesReemplazos } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes, useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

/**
 * Para el Supervisor y el Administrador: un botón «Reemplazante» que abre una ventana chica para marcar quiénes lo reemplazan ahora. La lista de
 * posibles la define el administrador en Configuración › Roles y usuarios.
 */
export function BotonReemplazante() {
  const { usuarios } = useDatosComunes()
  const recargar = useRecargarDatosComunes()
  const actor = useActor()
  const suyos = posiblesReemplazos(actor, usuarios)
  const posibles = usuarios.filter((u) => suyos.includes(u.id))
  const activos = posibles.filter((u) => u.reemplazoDeAsignacion === true).map((u) => u.id)

  async function cambiar(id: string, marcado: boolean) {
    const ids = marcado ? [...activos, id] : activos.filter((x) => x !== id)
    try {
      await servicios.solicitudes.designarReemplazos(ids, actor)
      recargar()
      toast.success(ids.length === 0 ? 'Nadie te reemplaza ahora.' : 'Actualizaste quiénes te reemplazan.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el reemplazo.')
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline">
          <UserRoundCheck aria-hidden />
          Reemplazante
          {activos.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">{activos.length}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-2 p-3" aria-label="Quién te reemplaza">
        <p className="text-sm font-medium">Reemplazante
        </p>
        {posibles.length === 0 ? (
          <p className="text-sm text-muted-foreground">{actor.rol === 'administrador' ? 'No hay Supervisores activos.' : 'Todavía no tienes auxiliares en tu lista. El administrador los agrega al editar tu usuario.'}</p>
        ) : (
          <ul className="space-y-1">
            {posibles.map((u) => (
              <li key={u.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <Checkbox checked={activos.includes(u.id)} onCheckedChange={(v) => void cambiar(u.id, v === true)} />
                  {u.nombre}
                </label>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
