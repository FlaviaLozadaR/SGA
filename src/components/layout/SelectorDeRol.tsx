import { Check, ChevronDown } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ETIQUETAS_ROL, type Rol } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'

const ORDEN_ROLES: readonly Rol[] = ['administrador', 'colaborador', 'auxiliar', 'gestor', 'usuario']

/**
 * Arriba, a la derecha: con qué rol se usa la demo (el nombre de la cuenta se ve abajo, en la barra lateral). Al elegir otro rol se entra como la primera
 * persona activa con ese rol. No existiría con un inicio de sesión real.
 */
export function SelectorDeRol() {
  const { rol, cambiarPerfil } = useSesion()
  const { usuarios } = useDatosComunes()
  const navegar = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Rol actual: ${ETIQUETAS_ROL[rol]}. Cambiar de rol`}
          className="group flex flex-col items-end rounded-md px-2 py-1 text-right leading-tight transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            {ETIQUETAS_ROL[rol]}
            <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Entrar como</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ORDEN_ROLES.map((opcion) => {
          const actual = opcion === rol
          const persona = usuarios.find((u) => u.activo && u.roles.includes(opcion))
          return (
            <DropdownMenuItem
              key={opcion}
              disabled={!persona}
              onSelect={() => {
                if (actual || !persona) return
                cambiarPerfil(persona.id, opcion)
                navegar('/')
              }}
              className="flex items-center gap-2"
            >
              <span className={actual ? 'font-semibold text-primary' : ''}>{ETIQUETAS_ROL[opcion]}</span>
              {actual && <Check className="ml-auto size-4 text-primary" aria-hidden />}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
