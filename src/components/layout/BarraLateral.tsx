import { NavLink, useNavigate } from 'react-router-dom'
import { ETIQUETAS_ROL, ROLES } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { SelectorPerfil } from './SelectorPerfil'
import { cn } from '@/lib/utils'
import { ICONO_MARCA, idDelMenuActivo, menuParaRol, NOMBRE_PRODUCTO } from '@/navegacion/pantallas'
import { usePantallaActual } from '@/navegacion/usePantallaActual'
import { useActor, useSesion } from '@/sesion/sesion'

interface Props {
  /** Se llama al elegir una opción; en móvil cierra el panel. */
  alNavegar?: () => void
}

export function BarraLateral({ alNavegar }: Props) {
  const { rol, cambiarPerfil } = useSesion()
  const { usuarios } = useDatosComunes()
  const navegar = useNavigate()
  const { esReemplazo } = useActor()
  const IconoMarca = ICONO_MARCA
  // En una pantalla anidada (el detalle de una solicitud, por ejemplo) se marca la opción del menú a la que pertenece.
  const idActivo = idDelMenuActivo(usePantallaActual(), rol)

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-5">
        <div className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
          <IconoMarca className="size-4" aria-hidden />
        </div>
        <span className="font-semibold tracking-tight">{NOMBRE_PRODUCTO}</span>
      </div>

      <nav aria-label="Menú principal" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {menuParaRol(rol, esReemplazo).map(({ seccion, pantallas }) => (
          <div key={seccion}>
            <h2 className="mb-1 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{seccion}</h2>
            <ul className="space-y-0.5">
              {pantallas.map((pantalla) => {
                const Icono = pantalla.icono
                return (
                  <li key={pantalla.id}>
                    <NavLink
                      to={pantalla.ruta}
                      end
                      onClick={alNavegar}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
                          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          isActive || idActivo === pantalla.id
                            ? 'bg-accent font-medium text-accent-foreground'
                            : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                        )
                      }
                    >
                      <Icono className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">{pantalla.tituloMenu ?? pantalla.titulo}</span>
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Quién está usando la demo: se cambia de persona o de rol aquí, abajo. No existiría con un inicio de sesión real. */}
      <div className="shrink-0 space-y-3 border-t bg-muted/30 p-3">
        <SelectorPerfil enBarra />
        <div>
          <p className="px-1 pb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Cambiar de rol</p>
          <div role="group" aria-label="Cambiar de rol" className="grid grid-cols-2 gap-1.5">
            {ROLES.map((opcion) => {
              const actual = opcion === rol
              return (
                <button
                  key={opcion}
                  type="button"
                  aria-pressed={actual}
                  onClick={() => {
                    if (actual) return
                    // Se entra como la primera persona activa con ese rol.
                    const persona = usuarios.find((u) => u.activo && u.roles.includes(opcion))
                    if (!persona) return
                    cambiarPerfil(persona.id, opcion)
                    navegar('/')
                    alNavegar?.()
                  }}
                  className={cn(
                    'rounded-md border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    actual ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {ETIQUETAS_ROL[opcion]}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
