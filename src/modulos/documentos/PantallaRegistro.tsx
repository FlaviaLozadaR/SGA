import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { motivoNoPermitidoDocumento, type Actor, type Caja, type DatosDocumento, type Documento, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { ErrorServicio, listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { documentosDeLaEntrega } from '../solicitudes/avance'
import { EditorDocumento } from './EditorDocumento'

type Contexto =
  | { tipo: 'elegir'; solicitudes: Solicitud[] }
  | { tipo: 'editor'; solicitud: Solicitud; documento: Documento | null; padre: Documento | null; documentos: Documento[]; cajas: Caja[] }

/**
 * Qué se abre según la URL:
 * - `documento` o `codigoBarras`: ese documento.
 * - `solicitud` con `padre`: un adjunto nuevo de ese documento.
 * - `solicitud` con `nuevo=1`: un documento nuevo.
 * - `solicitud` sola: el primer borrador pendiente o, si no hay, uno nuevo.
 */
async function cargarContexto(parametros: URLSearchParams, actor: Actor): Promise<Contexto> {
  const codigoBarras = parametros.get('codigoBarras')
  const idDocumento = parametros.get('documento')
  const codigoSolicitud = parametros.get('solicitud')
  const idPadre = parametros.get('padre')
  const nuevo = parametros.get('nuevo') === '1'

  let documento: Documento | null = null
  let solicitud: Solicitud
  if (codigoBarras) {
    const [encontrado] = (await servicios.documentos.listar({ filtros: { codigoBarras }, tamanoPagina: 1 })).elementos
    if (!encontrado) throw new ErrorServicio('no_encontrado', `No se encontró el documento con código de barras ${codigoBarras}.`)
    documento = encontrado
    solicitud = await servicios.solicitudes.obtener(encontrado.solicitudId)
  } else if (idDocumento) {
    documento = await servicios.documentos.obtener(idDocumento)
    solicitud = await servicios.solicitudes.obtener(documento.solicitudId)
  } else if (codigoSolicitud) {
    const [encontrada] = (await servicios.solicitudes.listar({ filtros: { codigoGenerico: codigoSolicitud }, tamanoPagina: 1 })).elementos
    if (!encontrada) throw new ErrorServicio('no_encontrado', `No se encontró la solicitud ${codigoSolicitud}.`)
    solicitud = encontrada
  } else {
    const solicitudes = await listarTodo(servicios.solicitudes, {
      filtros: { responsableId: actor.usuarioId, estado: ['asignada', 'en_proceso'] },
      orden: { campo: 'fechaRecepcion', direccion: 'desc' },
    })
    return { tipo: 'elegir', solicitudes }
  }

  const [documentos, cajas, padre] = await Promise.all([
    listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } }),
    listarTodo(servicios.cajas),
    idPadre ? servicios.documentos.obtener(idPadre) : Promise.resolve(null),
  ])
  if (!documento && !nuevo && !idPadre) {
    // Sin indicar nada, se sigue por donde se quedó: el primer borrador de la solicitud.
    documento =
      documentosDeLaEntrega(documentos)
        .filter((d) => d.estado === 'borrador')
        .sort((a, b) => a.id.localeCompare(b.id))[0] ?? null
  }
  return { tipo: 'editor', solicitud, documento, padre, documentos, cajas }
}

export function PantallaRegistro() {
  const [parametros] = useSearchParams()
  const ubicacion = useLocation()
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  // Cada navegación a esta pantalla empieza de cero: archivo, lectura y formulario.
  const consulta = useConsulta(() => cargarContexto(parametros, actor), `registro:${ubicacion.key}:${parametros.toString()}:${actor.usuarioId}`)

  if (consulta.error) {
    const noExiste = consulta.error instanceof ErrorServicio && consulta.error.codigo === 'no_encontrado'
    return (
      <div className="space-y-4">
        <MensajeError error={consulta.error}>
          <div className="flex gap-2">
            {!noExiste && (
              <Button variant="outline" size="sm" onClick={consulta.reintentar}>
                Reintentar
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to="/mis-solicitudes">Ir a mis solicitudes</Link>
            </Button>
          </div>
        </MensajeError>
      </div>
    )
  }
  if (!consulta.datos) {
    return (
      <div className="space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-6 xl:grid-cols-2">
          <Skeleton className="h-96 w-full" />
          <EsqueletoFilas filas={8} />
        </div>
      </div>
    )
  }

  const contexto = consulta.datos
  if (contexto.tipo === 'elegir') {
    return (
      <div className="space-y-6">
        <EncabezadoPagina titulo="Registro de documento" descripcion="Elige la solicitud cuyos documentos vas a registrar." />
        <Card>
          <CardContent>
            {contexto.solicitudes.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No tienes solicitudes asignadas por registrar.</p>
            ) : (
              <ul className="divide-y">
                {contexto.solicitudes.map((solicitud) => (
                  <li key={solicitud.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{solicitud.codigoGenerico}</p>
                      <p className="text-sm text-muted-foreground">
                        {rutaGerencia(solicitud.gerenciaId, gerencias)} · {solicitud.cantidadDocumentos} documentos · {ETIQUETAS_ESTADO_SOLICITUD[solicitud.estado]}
                      </p>
                    </div>
                    <Button asChild size="sm">
                      <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: solicitud.codigoGenerico } })}>Registrar</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  const { solicitud, documento, padre, documentos, cajas } = contexto
  const motivo = motivoNoPermitidoDocumento(documento, solicitud, actor)
  if (motivo) {
    return (
      <div className="space-y-4">
        <EncabezadoPagina titulo="No se puede registrar aquí" descripcion={motivo} />
        <Button asChild>
          <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>Ver la solicitud</Link>
        </Button>
      </div>
    )
  }

  const plantilla = (ubicacion.state as { plantilla?: Partial<DatosDocumento> } | null)?.plantilla ?? null
  return (
    <EditorDocumento
      solicitud={solicitud}
      documento={documento}
      padre={padre}
      plantilla={plantilla}
      documentosSolicitud={documentos}
      cajas={cajas}
      recargar={consulta.reintentar}
    />
  )
}
