import { useCallback } from 'react'
import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import type { Solicitud } from '@/modelo'
import { SelectorConBuscador, filtrarOpciones } from './SelectorConBuscador'

export type SolicitudElegible = Pick<
  Solicitud,
  'id' | 'codigoGenerico' | 'gerenciaId' | 'solicitante' | 'estado' | 'cantidadDocumentos' | 'ubicacionTemporal'
>

interface Props {
  id?: string
  solicitudes: readonly SolicitudElegible[]
  /** Nombre de la gerencia, para poder buscar por ella. Conviene que sea estable entre renders. */
  nombreGerencia: (gerenciaId: string) => string
  /** Código genérico de la solicitud elegida (`SOL-AAAA-NNNN`); vacío si no hay ninguna. */
  valor: string
  alCambiar: (codigoGenerico: string, solicitud: SolicitudElegible) => void
  placeholder?: string
  /** Una primera opción para quitar la elección, por ejemplo «Todas las solicitudes». */
  quitar?: { texto: string; alQuitar: () => void }
  className?: string
}

/** Lo que se puede escribir para encontrar una solicitud: código, gerencia, solicitante, estado o vagón. */
export function textoBusquedaSolicitud(solicitud: SolicitudElegible, nombreGerencia: (gerenciaId: string) => string): string {
  return [
    solicitud.codigoGenerico,
    nombreGerencia(solicitud.gerenciaId),
    solicitud.solicitante,
    ETIQUETAS_ESTADO_SOLICITUD[solicitud.estado],
    solicitud.ubicacionTemporal,
  ]
    .filter(Boolean)
    .join(' ')
}

export function filtrarSolicitudes(
  solicitudes: readonly SolicitudElegible[],
  consulta: string,
  nombreGerencia: (gerenciaId: string) => string,
): SolicitudElegible[] {
  return filtrarOpciones(solicitudes, consulta, (s) => textoBusquedaSolicitud(s, nombreGerencia), (s) => s.codigoGenerico)
}

/** Elegir una solicitud de una lista larga escribiendo parte de su código, gerencia, solicitante o estado. */
export function SelectorSolicitud({ id, solicitudes, nombreGerencia, valor, alCambiar, placeholder, quitar, className }: Props) {
  const textoBusqueda = useCallback((s: SolicitudElegible) => textoBusquedaSolicitud(s, nombreGerencia), [nombreGerencia])
  return (
    <SelectorConBuscador
      id={id}
      className={className}
      quitar={quitar}
      opciones={solicitudes}
      valor={valor}
      alCambiar={alCambiar}
      valorDe={(s) => s.codigoGenerico}
      textoBusqueda={textoBusqueda}
      codigoExacto={(s) => s.codigoGenerico}
      etiqueta={(s) => `${s.codigoGenerico} · ${nombreGerencia(s.gerenciaId)}`}
      renderOpcion={(s) => (
        <>
          <span className="block truncate">
            <span className="font-medium tabular-nums">{s.codigoGenerico}</span>
            <span className="text-muted-foreground"> · {nombreGerencia(s.gerenciaId)}</span>
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            {s.solicitante} · {s.cantidadDocumentos} {s.cantidadDocumentos === 1 ? 'documento' : 'documentos'} ·{' '}
            {ETIQUETAS_ESTADO_SOLICITUD[s.estado]}
          </span>
        </>
      )}
      placeholder={placeholder ?? 'Buscar solicitud…'}
      placeholderBusqueda="Código, gerencia o solicitante…"
      etiquetaBusqueda="Buscar solicitud por código, gerencia o solicitante"
      etiquetaDialogo="Elegir solicitud"
      textoVacio="No hay solicitudes con ese código, gerencia o solicitante."
      pistaAcotar="Escribe más del código, la gerencia o el solicitante para acotar."
    />
  )
}
