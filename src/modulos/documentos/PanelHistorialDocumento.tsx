import { History } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { Timeline } from '@/components/comunes/Timeline'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import type { Documento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { entradasDeHistorialDeDocumento } from './historial'

interface Props {
  /** El documento cuyo historial se muestra; `null` mantiene el panel cerrado. */
  documento: Documento | null
  alCerrar: () => void
}

/**
 * Panel lateral con el historial de un documento: quién hizo qué y cuándo, incluidos los cambios de estado
 * y los movimientos de caja con de dónde y a dónde. Se abre desde la caja y desde la solicitud.
 */
export function PanelHistorialDocumento({ documento, alCerrar }: Props) {
  // Al cerrar, el foco vuelve al botón con el que se abrió el panel (no tiene un «trigger» propio que lo recuerde).
  const origen = useRef<HTMLElement | null>(null)
  return (
    <Sheet open={documento !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent
        className="w-full overflow-y-auto sm:max-w-md"
        onOpenAutoFocus={() => {
          origen.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        }}
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          origen.current?.focus()
        }}
      >
        {documento && <ContenidoPanel documento={documento} />}
      </SheetContent>
    </Sheet>
  )
}

function ContenidoPanel({ documento }: { documento: Documento }) {
  const { usuarios } = useDatosComunes()
  const historial = useConsulta(
    () => listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: documento.id } }),
    `historial-documento:${documento.id}`,
  )
  const caja = useConsulta(
    () => (documento.cajaId ? servicios.cajas.obtener(documento.cajaId) : Promise.resolve(null)),
    `caja-de-documento:${documento.cajaId ?? 'ninguna'}`,
  )
  const nombreUsuario = useMemo(() => {
    const nombres = new Map(usuarios.map((u) => [u.id, u.nombre]))
    return (usuarioId: string) => nombres.get(usuarioId) ?? usuarioId
  }, [usuarios])

  const ubicacion = documento.cajaId
    ? `Caja ${caja.datos?.numero ?? '…'} · ${documento.contenedor ?? 'sin contenedor'}`
    : 'Sin caja asignada'

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex items-center gap-2">
          <History className="size-4" aria-hidden />
          Historial del documento
        </SheetTitle>
        <SheetDescription asChild>
          <div className="space-y-1">
            <p className="font-medium text-foreground">{documento.titulo}</p>
            <p className="tabular-nums">Código de barras {documento.codigoBarras}</p>
            <p className="flex flex-wrap items-center gap-2">
              <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[documento.estado]} tono={TONO_DOCUMENTO[documento.estado]} />
              <span>{ubicacion}</span>
            </p>
          </div>
        </SheetDescription>
      </SheetHeader>
      <div className="px-4 pb-6">
        <EstadoBloque
          consulta={historial}
          esqueleto={<EsqueletoFilas filas={4} />}
          esVacio={(eventos) => eventos.length === 0}
          mensajeVacio="Este documento todavía no tiene eventos."
        >
          {(eventos) => <Timeline entradas={entradasDeHistorialDeDocumento(eventos, documento.id, nombreUsuario)} />}
        </EstadoBloque>
      </div>
    </>
  )
}
