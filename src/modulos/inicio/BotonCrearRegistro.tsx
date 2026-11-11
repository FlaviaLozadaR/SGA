import { ChevronDown, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia } from '@/lib/gerencias'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { destinoDeCrearRegistro, ESTADOS_SOLICITUD_POR_REGISTRAR } from './accesoRegistro'

/**
 * Acceso directo de Producción al registro de documentos. Con una sola solicitud asignada va directo a su borrador;
 * con varias deja elegir; sin ninguna avisa.
 */
export function BotonCrearRegistro() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const solicitudes = await listarTodo(servicios.solicitudes, {
      filtros: { responsableId: actor.usuarioId, estado: [...ESTADOS_SOLICITUD_POR_REGISTRAR] },
      orden: { campo: 'fechaRecepcion', direccion: 'desc' },
    })
    const documentos = solicitudes.length > 0 ? await listarTodo(servicios.documentos) : []
    return { solicitudes, documentos }
  }, `crear-registro:${actor.usuarioId}`)

  const contenido = (
    <>
      <Plus aria-hidden />
      Crear registro
    </>
  )

  if (!consulta.datos) {
    return (
      <Button disabled aria-busy={!consulta.error}>
        {contenido}
      </Button>
    )
  }
  const { solicitudes, documentos } = consulta.datos

  if (solicitudes.length === 1) {
    const [solicitud] = solicitudes as [(typeof solicitudes)[number]]
    return (
      <Button asChild>
        <Link to={rutaDe(destinoDeCrearRegistro(solicitud, documentos))}>{contenido}</Link>
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          {contenido}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-w-sm">
        {solicitudes.length === 0 ? (
          <div role="status" className="px-2 py-2 text-sm">
            <p className="font-medium">No tienes solicitudes asignadas por registrar.</p>
            <p className="text-muted-foreground">Cuando Archivo Central te asigne una, podrás crear sus registros desde aquí.</p>
          </div>
        ) : (
          <>
            <DropdownMenuLabel>Elige la solicitud</DropdownMenuLabel>
            {solicitudes.map((solicitud) => (
              <DropdownMenuItem key={solicitud.id} asChild>
                <Link to={rutaDe(destinoDeCrearRegistro(solicitud, documentos))} className="flex-col items-start gap-0.5">
                  <span className="font-medium">{solicitud.codigoGenerico}</span>
                  <span className="text-xs text-muted-foreground">
                    {rutaGerencia(solicitud.gerenciaId, gerencias)}{solicitud.cantidadDocumentos > 0 ? ` · ${solicitud.cantidadDocumentos} documentos` : ''}
                  </span>
                </Link>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
