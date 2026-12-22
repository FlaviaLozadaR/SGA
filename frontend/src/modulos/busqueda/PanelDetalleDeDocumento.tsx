import { useEffect, useState } from 'react'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import type { Documento, Id } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { contenidosVisibles, gerenciasConVerImagen } from '@/modelo/reglas/visualizacion'
import { etapaDelDocumento } from '../administracion/repositorio'
import { DetalleDelDocumento } from './DetalleDelDocumento'
import { relacionados } from './motorDeBusqueda'

/**
 * El mismo detalle de un documento que se ve en Búsqueda, para abrirlo desde otras pantallas. Carga lo que necesita (la solicitud,
 * las cajas y lo que dice el documento) y deja pasar a su documento principal o a sus adjuntos.
 */
export function PanelDetalleDeDocumento({ documento, alCerrar }: { documento: Documento | null; alCerrar: () => void }) {
  const { tiposDocumentales, gerencias } = useDatosComunes()
  const { usuario, rol } = useSesion()
  const [actualId, setActualId] = useState<Id | null>(documento?.id ?? null)
  useEffect(() => setActualId(documento?.id ?? null), [documento?.id])

  const consulta = useConsulta(async () => {
    if (!actualId) return null
    const [documentos, solicitudes, cajas, contenidos, prestamos] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes), listarTodo(servicios.cajas), servicios.documentos.contenidos(), listarTodo(servicios.prestamos)])
    const permisos = rol === 'administrador' ? null : await listarTodo(servicios.permisos, { filtros: { usuarioId: usuario.id } })
    // Usuario y Gestor ven la imagen solo de lo que les prestaron (o les aprobaron): el permiso «Ver imagen» ya no abre nada para ellos.
    const verImagen = permisos ? (rol === 'usuario' || rol === 'gestor' ? new Set<Id>() : gerenciasConVerImagen(permisos, gerencias)) : null
    return { documentos, solicitudes, cajas, prestamos, verImagen, contenidos: contenidosVisibles(contenidos, documentos, verImagen) }
  }, `detalle-de-documento:${actualId ?? 'cerrado'}:${usuario.id}:${rol}`)

  const datos = consulta.datos
  const elegido = datos?.documentos.find((d) => d.id === actualId)
  const solicitud = elegido ? datos?.solicitudes.find((s) => s.id === elegido.solicitudId) : undefined
  const tipoDe = (id: Id) => {
    const tipo = tiposDocumentales.find((t) => t.id === id)
    return tipo?.grupo && tipo.subtipo && tipo.grupo !== tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : (tipo?.nombre ?? 'Pendiente de catalogación')
  }

  return (
    <Sheet open={documento !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-md">
        {elegido && datos && (
          <DetalleDelDocumento
            key={elegido.id}
            documento={elegido}
            solicitud={solicitud}
            etapa={etapaDelDocumento(elegido, solicitud) ?? 'archivo'}
            cajas={datos.cajas}
            contenido={datos.contenidos[elegido.id]}
            relacionados={relacionados(elegido, datos.documentos)}
            palabras={[]}
            tipo={tipoDe}
            codigo={(d) => d.codigoDocumento ?? d.codigoBarras}
            alAbrirRelacionado={setActualId}
            delContrato={0}
            alVerContrato={() => undefined}
            alVerDocumento={undefined}
            prestamos={datos.prestamos}
            alCambiarPrestamos={consulta.reintentar}
            alCerrar={alCerrar}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
