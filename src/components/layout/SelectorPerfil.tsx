import { Check, ChevronDown } from 'lucide-react'
import { Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '@/components/comunes/Avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ETIQUETAS_ROL, ROLES } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'

/** Permite recorrer la demo como cada rol. No existe en un sistema con inicio de sesión real. */
export function SelectorPerfil({ enBarra = false }: { enBarra?: boolean }) {
  const { usuario, rol, cambiarPerfil } = useSesion()
  const { usuarios } = useDatosComunes()
  const navegar = useNavigate()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={enBarra ? 'h-auto w-full justify-start gap-2.5 rounded-lg border bg-card px-2.5 py-2 text-left hover:bg-muted' : 'h-auto gap-2 py-1 text-left'}>
          {enBarra && <Avatar nombre={usuario.nombre} />}
          <span className="min-w-0 flex-1">
            <span className={enBarra ? 'block truncate text-sm font-semibold' : 'block max-w-44 truncate text-sm font-medium'}>{usuario.nombre}</span>
            <span className="block text-xs font-normal text-muted-foreground">{ETIQUETAS_ROL[rol]}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={enBarra ? 'top' : 'bottom'} align={enBarra ? 'start' : 'end'} className="max-h-[70svh] w-64 overflow-y-auto">
        <DropdownMenuLabel>Ver la demo como</DropdownMenuLabel>
        {ROLES.map((opcion) => (
          <Fragment key={opcion}>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
              {ETIQUETAS_ROL[opcion]}
            </DropdownMenuLabel>
            {usuarios
              .filter((u) => u.activo && u.roles.includes(opcion))
              .map((u) => {
                const actual = u.id === usuario.id && opcion === rol
                return (
                  <DropdownMenuItem
                    key={u.id}
                    onSelect={() => {
                      cambiarPerfil(u.id, opcion)
                      navegar('/')
                    }}
                  >
                    <span className="flex-1 truncate">{u.nombre}</span>
                    {actual && <Check className="size-4 text-primary" aria-label="Perfil actual" />}
                  </DropdownMenuItem>
                )
              })}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
