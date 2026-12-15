import { ChevronDown, FileText, Layers, Settings } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { idDelMenuActivo, menuParaRol, type ItemMenu } from '@/navegacion/pantallas'
import { usePantallaActual } from '@/navegacion/usePantallaActual'
import { useActor, useSesion } from '@/sesion/sesion'

interface Props {
  /** Se llama al elegir una opción; en móvil cierra el panel. */
  alNavegar?: () => void
}

export function BarraLateral({ alNavegar }: Props) {
  const { rol, usuario } = useSesion()
  const { esReemplazo } = useActor()
  // En una pantalla anidada (el detalle de una solicitud, por ejemplo) se marca la opción del menú a la que pertenece.
  const idActivo = idDelMenuActivo(usePantallaActual(), rol)
  const menu = menuParaRol(rol, esReemplazo)
  const deOperaciones = menu.filter((p) => p.enOperaciones)
  const enGrupo = deOperaciones.some((p) => p.id === idActivo)
  const [abierto, setAbierto] = useState(true)
  // «Configuración» y su grupo «Documentos» se abren solos al entrar a una de sus opciones; después se abren y cierran a mano.
  const deConfiguracion = menu.filter((p) => p.enConfiguracion)
  const enConfiguracion = deConfiguracion.some((p) => p.id === idActivo)
  const enDocumentos = deConfiguracion.some((p) => p.subgrupo === 'Documentos' && p.id === idActivo)
  const [configuracionAbierta, setConfiguracionAbierta] = useState<boolean | null>(null)
  const [documentosAbierto, setDocumentosAbierto] = useState<boolean | null>(null)
  const verConfiguracion = configuracionAbierta ?? enConfiguracion
  const verDocumentos = documentosAbierto ?? enDocumentos

  const opcion = (pantalla: ItemMenu) => {
    const Icono = pantalla.icono
    return (
      <li key={pantalla.id} className={cn(pantalla.separada && 'mt-3 border-t pt-3')}>
        <NavLink
          to={pantalla.ruta}
          end
          onClick={alNavegar}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm leading-5 transition-colors',
              'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              isActive || idActivo === pantalla.id ? 'bg-accent font-medium text-accent-foreground' : 'text-foreground/80 hover:bg-muted hover:text-foreground',
            )
          }
        >
          <Icono className={cn('shrink-0', pantalla.enOperaciones || pantalla.enConfiguracion ? 'size-4' : 'size-5')} aria-hidden />
          <span className="truncate">{pantalla.enOperaciones ?? pantalla.tituloMenu ?? pantalla.titulo}</span>
        </NavLink>
      </li>
    )
  }

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-2.5">
        <div aria-hidden className="size-7 shrink-0 overflow-hidden rounded-md bg-verde text-white">
          <div className="h-1.5 bg-amarillo" />
          <div className="grid h-[22px] place-items-center text-[10px] font-bold tracking-tight">SGA</div>
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-base font-semibold tracking-tight">SGA Archivo</p>
          <p className="truncate text-xs text-muted-foreground">Gestión Documental</p>
        </div>
      </div>

      <nav aria-label="Menú principal" className="flex-1 overflow-y-auto px-2 py-4">
        <p className="px-3 pb-2 text-xs font-medium text-muted-foreground">Módulos del Sistema</p>
        <ul className="space-y-0.5">
          {menu.map((pantalla) => {
            if (pantalla.enConfiguracion) {
              // El desplegable sale donde iría la primera de sus opciones.
              if (pantalla.id !== deConfiguracion[0]!.id) return null
              const documentos = deConfiguracion.filter((p) => p.subgrupo === 'Documentos')
              return (
                <li key="grupo-configuracion">
                  <button
                    type="button"
                    aria-expanded={verConfiguracion}
                    onClick={() => setConfiguracionAbierta(!verConfiguracion)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      enConfiguracion ? 'bg-muted font-medium text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Settings className="size-5 shrink-0" aria-hidden />
                    <span className="flex-1 truncate text-left">Configuración</span>
                    <ChevronDown className={cn('size-4 shrink-0 transition-transform', !verConfiguracion && '-rotate-90')} aria-hidden />
                  </button>
                  {verConfiguracion && (
                    <ul className="mt-0.5 ml-5 space-y-0.5 border-l pl-2">
                      {deConfiguracion.map((hija) => {
                        if (!hija.subgrupo) return opcion(hija)
                        if (hija.id !== documentos[0]!.id) return null
                        return (
                          <li key="grupo-documentos">
                            <button
                              type="button"
                              aria-expanded={verDocumentos}
                              onClick={() => setDocumentosAbierto(!verDocumentos)}
                              className={cn(
                                'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                enDocumentos ? 'font-medium text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                              )}
                            >
                              <FileText className="size-4 shrink-0" aria-hidden />
                              <span className="flex-1 truncate text-left">Documentos</span>
                              <ChevronDown className={cn('size-4 shrink-0 transition-transform', !verDocumentos && '-rotate-90')} aria-hidden />
                            </button>
                            {verDocumentos && <ul className="mt-0.5 ml-5 space-y-0.5 border-l pl-2">{documentos.map(opcion)}</ul>}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </li>
              )
            }
            if (!pantalla.enOperaciones) return opcion(pantalla)
            // El desplegable sale donde iría la primera de sus opciones.
            if (pantalla.id !== deOperaciones[0]!.id) return null
            return (
              <li key="grupo-operaciones">
                <button
                  type="button"
                  aria-expanded={abierto}
                  onClick={() => setAbierto(!abierto)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    enGrupo ? 'bg-muted font-medium text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Layers className="size-5 shrink-0" aria-hidden />
                  <span className="flex-1 truncate text-left">Operaciones</span>
                  <ChevronDown className={cn('size-4 shrink-0 transition-transform', !abierto && '-rotate-90')} aria-hidden />
                </button>
                {abierto && <ul className="mt-0.5 ml-5 space-y-0.5 border-l pl-2">{deOperaciones.map(opcion)}</ul>}
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="border-t px-4 py-3">
        <p className="truncate text-sm font-medium" title={usuario.nombre}>{usuario.nombre}</p>
      </div>
    </div>
  )
}
