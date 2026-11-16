import { ArrowLeft, ArrowRight, Layers } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BotonVolver } from '@/components/comunes/BotonVolver'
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
import { ErrorServicio, listarTodo, servicios, type ResultadoOcr } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { documentosDeLaEntrega } from '../solicitudes/avance'
import { CLAVE_LOTE, VERSION_LOTE, type EstadoLoteNavegacion, type EstadoLotePersistido } from './lote-tipos'
import { obtenerArchivoIDB } from './lote-indexeddb'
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
      // El Administrador no tiene solicitudes asignadas: ve todas las que se pueden registrar.
      filtros: actor.rol === 'administrador' ? { estado: ['asignada', 'en_proceso'] } : { responsableId: actor.usuarioId, estado: ['asignada', 'en_proceso'] },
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
              <Link to="/solicitudes">Ir a solicitudes</Link>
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
              <p className="py-6 text-center text-sm text-muted-foreground">{actor.rol === 'administrador' ? 'No hay solicitudes asignadas o en proceso por registrar.' : 'No tienes solicitudes asignadas por registrar.'}</p>
            ) : (
              <ul className="divide-y">
                {contexto.solicitudes.map((solicitud) => (
                  <li key={solicitud.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{solicitud.codigoGenerico}</p>
                      <p className="text-sm text-muted-foreground">
                        {rutaGerencia(solicitud.gerenciaId, gerencias)}{solicitud.cantidadDocumentos > 0 ? ` · ${solicitud.cantidadDocumentos} documentos` : ''} · {ETIQUETAS_ESTADO_SOLICITUD[solicitud.estado]}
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

  const estado = ubicacion.state as { plantilla?: Partial<DatosDocumento>; lote?: EstadoLoteNavegacion; resultadoOcrLote?: ResultadoOcr; tipoSugeridoLote?: string | null } | null
  const plantilla = estado?.plantilla ?? null
  const datosLote = estado?.lote ?? null
  const resultadoOcrLote = estado?.resultadoOcrLote ?? null
  const tipoSugeridoLote = estado?.tipoSugeridoLote ?? null

  return (
    <EditorConLote
      solicitud={solicitud}
      documento={documento}
      padre={padre}
      plantilla={plantilla}
      documentos={documentos}
      cajas={cajas}
      recargar={consulta.reintentar}
      datosLote={datosLote}
      resultadoOcrLote={resultadoOcrLote}
      tipoSugeridoLote={tipoSugeridoLote}
    />
  )
}

// ---------- Wrapper que añade la barra de navegación del lote ----------

interface PropsEditorConLote {
  solicitud: Solicitud
  documento: Documento | null
  padre: Documento | null
  plantilla: Partial<DatosDocumento> | null
  documentos: Documento[]
  cajas: Caja[]
  recargar: () => void
  datosLote: EstadoLoteNavegacion | null
  resultadoOcrLote: ResultadoOcr | null
  tipoSugeridoLote: string | null
}

function EditorConLote({ solicitud, documento, padre, plantilla, documentos, cajas, recargar, datosLote, resultadoOcrLote, tipoSugeridoLote }: PropsEditorConLote) {
  const navegar = useNavigate()
  const [archivoLote, setArchivoLote] = useState<File | null>(null)

  // Carga el archivo del item del lote desde IndexedDB (sobrevive recarga de página).
  useEffect(() => {
    if (!datosLote) return
    void obtenerArchivoIDB(datosLote.solicitudId, datosLote.itemId).then((f) => {
      if (f) setArchivoLote(f)
    })
  }, [datosLote])

  const rutaLote = datosLote
    ? rutaDe({ pantallaId: 'registro-lote', filtros: { solicitud: solicitud.codigoGenerico } })
    : null

  /** Actualiza el item en el lote guardado y navega al siguiente o al lote. */
  const alRegistrarEnLote = useCallback(
    (documentoRegistrado: Documento) => {
      if (!datosLote) return
      // Actualizar el item en localStorage
      try {
        const clave = CLAVE_LOTE(datosLote.solicitudId)
        const texto = localStorage.getItem(clave)
        if (texto) {
          const guardado = JSON.parse(texto) as EstadoLotePersistido
          if (guardado.version === VERSION_LOTE) {
            guardado.items = guardado.items.map((item) =>
              item.id === datosLote.itemId
                ? { ...item, estado: 'registrado' as const, documentoId: documentoRegistrado.id, codigoBarras: documentoRegistrado.codigoBarras }
                : item,
            )
            localStorage.setItem(clave, JSON.stringify(guardado))
          }
        }
      } catch {
        // Sin almacenamiento: se pierde la actualización pero el flujo continúa.
      }
      // Navegar al siguiente del lote o de vuelta a la lista del lote
      if (datosLote.siguienteId) {
        // El siguiente se abre desde el lote, no desde aquí
      }
      navegar(rutaDe({ pantallaId: 'registro-lote', filtros: { solicitud: solicitud.codigoGenerico } }))
    },
    [datosLote, navegar, solicitud.codigoGenerico],
  )

  const irA = useCallback(
    (itemId: string | null) => {
      if (!itemId || !datosLote) return
      // Volvemos al lote para que él elija el item correcto
      navegar(rutaDe({ pantallaId: 'registro-lote', filtros: { solicitud: solicitud.codigoGenerico } }))
    },
    [datosLote, navegar, solicitud.codigoGenerico],
  )

  return (
    <div className="space-y-4">
      {/* Volver, siempre arriba a la izquierda: al lote si se revisa un documento del lote; si no, a la solicitud. */}
      <BotonVolver a={rutaLote ?? rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>
        {rutaLote ? 'Volver al lote' : 'Volver a la solicitud'}
      </BotonVolver>
      {datosLote && rutaLote && (
        <BarraNavLote
          posicion={datosLote.posicion}
          total={datosLote.total}
          anteriorId={datosLote.anteriorId}
          siguienteId={datosLote.siguienteId}
          onIrA={irA}
        />
      )}
      <EditorDocumento
        solicitud={solicitud}
        documento={documento}
        padre={padre}
        plantilla={plantilla}
        documentosSolicitud={documentos}
        cajas={cajas}
        recargar={recargar}
        archivoInicial={datosLote ? archivoLote : null}
        resultadoOcrInicial={resultadoOcrLote}
        tipoSugeridoInicial={tipoSugeridoLote}
        alRegistrarEnLote={datosLote ? alRegistrarEnLote : undefined}
      />
    </div>
  )
}

// ---------- Barra de navegación del lote ----------

function BarraNavLote({
  posicion,
  total,
  anteriorId,
  siguienteId,
  onIrA,
}: {
  posicion: number
  total: number
  anteriorId: string | null
  siguienteId: string | null
  onIrA: (id: string | null) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-2.5 text-sm">
      <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="font-medium">
        Revisión guiada · Documento {posicion} de {total}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={!anteriorId}
          onClick={() => onIrA(anteriorId)}
          aria-label="Documento anterior"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Anterior
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!siguienteId}
          onClick={() => onIrA(siguienteId)}
          aria-label="Siguiente documento"
        >
          Siguiente
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}
