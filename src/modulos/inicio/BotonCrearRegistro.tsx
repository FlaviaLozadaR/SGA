import { ChevronDown, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia } from '@/lib/gerencias'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { filtrarSolicitudesPorRegistrar } from '../solicitudes/filtros'
import { destinoDeCrearRegistro, ESTADOS_SOLICITUD_POR_REGISTRAR } from './accesoRegistro'

/**
 * Acceso directo al registro de documentos. Con una sola solicitud asignada va directo a su borrador;
 * con varias deja elegir; sin ninguna avisa.
 */
export function BotonCrearRegistro({ etiqueta = 'Crear registro' }: { etiqueta?: string } = {}) {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const [texto, setTexto] = useState('')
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
      {etiqueta}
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
  const visibles = filtrarSolicitudesPorRegistrar(solicitudes, texto, gerencias)

  if (solicitudes.length === 1) {
    const [solicitud] = solicitudes as [(typeof solicitudes)[number]]
    return (
      <Button asChild>
        <Link to={rutaDe(destinoDeCrearRegistro(solicitud, documentos))}>{contenido}</Link>
      </Button>
    )
  }

  return (
    <DropdownMenu onOpenChange={(abierto) => !abierto && setTexto('')}>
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
            <p className="text-muted-foreground">Cuando te asignen una, podrás crear sus registros desde aquí.</p>
          </div>
        ) : (
          <>
            <DropdownMenuLabel>Elige la solicitud</DropdownMenuLabel>
            <div className="relative px-2 pb-2">
              <Search className="pointer-events-none absolute top-2.5 left-4 size-4 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                autoComplete="off"
                aria-label="Buscar solicitud"
                placeholder="Buscar por código, gerencia o solicitante"
                className="h-8 pl-7"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                // El menú salta a la opción que empieza con la letra tecleada: aquí las teclas son para escribir.
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') e.stopPropagation()
                }}
              />
            </div>
            {visibles.length === 0 && (
              <p role="status" className="px-2 py-3 text-sm text-muted-foreground">
                Ninguna solicitud coincide con «{texto}».
              </p>
            )}
            <div className="max-h-72 overflow-y-auto">
            {visibles.map((solicitud) => (
              <DropdownMenuItem key={solicitud.id} asChild>
                <Link to={rutaDe(destinoDeCrearRegistro(solicitud, documentos))} className="flex-col items-start gap-0.5">
                  <span className="font-medium">{solicitud.codigoGenerico}</span>
                  <span className="text-xs text-muted-foreground">
                    {rutaGerencia(solicitud.gerenciaId, gerencias)}{solicitud.cantidadDocumentos > 0 ? ` · ${solicitud.cantidadDocumentos} documentos` : ''}
                  </span>
                </Link>
              </DropdownMenuItem>
            ))}
            </div>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
