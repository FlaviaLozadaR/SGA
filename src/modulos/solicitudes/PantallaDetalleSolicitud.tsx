import { esOperativo } from '@/modelo/permisos'
import { Check, CircleSlash, CornerDownRight, History, Layers, Paperclip, Plus, Printer, RotateCcw } from 'lucide-react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EnlaceTabla } from '@/components/comunes/EnlaceTabla'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Timeline } from '@/components/comunes/Timeline'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConsulta } from '@/hooks/useConsulta'
import {
  ETIQUETAS_ESTADO_DOCUMENTO,
  ETIQUETAS_ESTADO_SOLICITUD,
  ETIQUETAS_FORMATO_SOLICITUD,
  ETIQUETAS_SEGURIDAD,
} from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { TONO_DOCUMENTO, TONO_SOLICITUD } from '@/lib/tonos'
import { cn } from '@/lib/utils'
import {
  ESTADOS_EDITABLES,
  estadoDeCola,
  motivoNoPermitido,
  motivoNoPuedeRegistrarEn,
  puedeVerSolicitud,
  type Documento,
  type EventoHistorial,
  type Solicitud,
} from '@/modelo'
import { InsigniaLimpieza } from '@/modulos/digitalizacion/InsigniaLimpieza'
import { PanelHistorialDocumento } from '@/modulos/documentos/PanelHistorialDocumento'
import { describirFiltros, rutaDe } from '@/navegacion/destinos'
import { ErrorServicio, listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { BloqueEtiquetas } from './BloqueEtiquetas'
import { adjuntosDe, contarFamilias, ordenarPorFamilia, rotuloDeLaPestana, textoDeCuenta } from './familiaDeDocumentos'
import { calcularAvance, type Avance } from './avance'
import { textoBusquedaDocumento } from './busquedaDocumentos'
import { DialogoAccion } from './DialogoAccion'
import { botonRegistrarEnLote, contarBorradores, mensajeDeBorradores } from './registroDeLaSolicitud'
import type { AccionConDialogo, PeticionAccion } from './tipos'

export function PantallaDetalleSolicitud() {
  const { id = '' } = useParams()
  const actor = useActor()
  const consulta = useConsulta(() => servicios.solicitudes.obtener(id), `solicitud:${id}`)
  const rutaLista = rutaDe({ pantallaId: 'solicitudes' })

  const volver = <BotonVolver a={rutaLista}>Volver a la lista</BotonVolver>

  if (consulta.error) {
    const noExiste = consulta.error instanceof ErrorServicio && consulta.error.codigo === 'no_encontrado'
    return (
      <div className="space-y-4">
        {volver}
        <MensajeError error={consulta.error}>
          {!noExiste && (
            <Button variant="outline" size="sm" onClick={consulta.reintentar}>
              Reintentar
            </Button>
          )}
        </MensajeError>
      </div>
    )
  }
  if (!consulta.datos) {
    return (
      <div className="space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }
  if (!puedeVerSolicitud(consulta.datos, actor)) {
    return (
      <div className="space-y-4">
        {volver}
        <EncabezadoPagina
          titulo="No tienes acceso a esta solicitud"
          descripcion="Solo pueden verla Archivo Central, la persona responsable y quien la pidió."
        />
      </div>
    )
  }
  return <Detalle solicitud={consulta.datos} volver={volver} refrescar={consulta.reintentar} />
}

interface PropsDetalle {
  solicitud: Solicitud
  volver: ReactNode
  refrescar: () => void
}

/** El borrador o el documento devuelto por datos se abre en el registro; los demás solo se muestran. */
function columnasDocumentos(
  codigoSolicitud: string,
  puedeEditar: boolean,
  verHistorial: (documento: Documento) => void,
  numeroDeCaja: (cajaId: string | null) => string,
  familia: (documento: Documento) => { codigoDelPrincipal: string | null; adjuntos: number },
): ColumnaTabla<Documento>[] {
  return [
    {
      id: 'codigo',
      accessorKey: 'codigoBarras',
      header: 'Código de barras',
      sortFn: 'alphanumeric',
      cell: ({ row }) => (
        <span className={cn('flex items-center gap-1', row.original.documentoPadreId && 'pl-5')}>
          {row.original.documentoPadreId && <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
          {puedeEditar && ESTADOS_EDITABLES.includes(row.original.estado) ? (
            <EnlaceTabla
              ruta={rutaDe({ pantallaId: 'registro', filtros: { solicitud: codigoSolicitud, documento: row.original.id } })}
              etiqueta={`Editar el documento ${row.original.codigoBarras}`}
            >
              {row.original.codigoBarras}
            </EnlaceTabla>
          ) : (
            row.original.codigoBarras
          )}
          <Link
            to={rutaDe({ pantallaId: 'etiqueta', filtros: { documento: row.original.codigoBarras } })}
            title="Imprimir etiqueta"
            className="text-muted-foreground hover:text-foreground"
          >
            <Printer className="size-3.5" aria-hidden />
            <span className="sr-only">Imprimir etiqueta de {row.original.codigoBarras}</span>
          </Link>
          <button
            type="button"
            onClick={() => verHistorial(row.original)}
            title="Ver historial"
            className="rounded text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <History className="size-3.5" aria-hidden />
            <span className="sr-only">Ver historial del documento {row.original.codigoBarras}</span>
          </button>
        </span>
      ),
    },
    {
      id: 'titulo',
      accessorKey: 'titulo',
      header: 'Documento',
      sortFn: 'text',
      cell: ({ row }) => {
        const { codigoDelPrincipal, adjuntos } = familia(row.original)
        return (
          <div>
            <span className={row.original.documentoPadreId ? 'text-sm' : 'font-medium'}>{row.original.titulo}</span>
            {row.original.documentoPadreId && (
              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Paperclip className="size-3" aria-hidden />
                Adjunto{codigoDelPrincipal ? ` de ${codigoDelPrincipal}` : ''}
              </span>
            )}
            {adjuntos > 0 && (
              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Paperclip className="size-3" aria-hidden />
                {adjuntos === 1 ? '1 adjunto' : `${adjuntos} adjuntos`} debajo
              </span>
            )}
          </div>
        )
      },
    },
    {
      id: 'pedido',
      accessorFn: (d) => d.numeroPedido ?? '',
      header: 'Pedido',
      sortFn: 'text',
      cell: ({ row }) => row.original.numeroPedido ?? '—',
    },
    {
      id: 'caja',
      accessorFn: (d) => numeroDeCaja(d.cajaId),
      header: 'Caja',
      sortFn: 'text',
      cell: ({ row }) => numeroDeCaja(row.original.cajaId) || '—',
    },
    ...COLUMNAS_DOCUMENTOS,
    {
      id: 'acciones',
      header: 'Acciones',
      enableSorting: false,
      cell: ({ row }) =>
        puedeEditar && row.original.estado === 'borrador' ? (
          <Button asChild size="sm" variant="outline">
            <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: codigoSolicitud, documento: row.original.id } })}>
              Continuar
              <span className="sr-only"> el borrador {row.original.codigoBarras}</span>
            </Link>
          </Button>
        ) : null,
    },
  ]
}

const COLUMNAS_DOCUMENTOS: ColumnaTabla<Documento>[] = [
  {
    id: 'contenedor',
    accessorFn: (d) => d.contenedor ?? '',
    header: 'Contenedor',
    sortFn: 'text',
    cell: ({ row }) => row.original.contenedor ?? '—',
  },
  { id: 'paginas', accessorKey: 'cantidadPaginas', header: 'Páginas', sortFn: 'alphanumeric' },
  {
    id: 'estado',
    accessorFn: (d) => ETIQUETAS_ESTADO_DOCUMENTO[d.estado],
    header: 'Estado',
    sortFn: 'text',
    filterFn: 'equals',
    cell: ({ row }) => {
      const limpieza = row.original.limpieza ? estadoDeCola(row.original) : null
      return (
        <div className="space-y-1">
          <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[row.original.estado]} tono={TONO_DOCUMENTO[row.original.estado]} />
          {/* Cómo va su escaneo: lo ven también Producción y Archivo Central. */}
          {limpieza && <InsigniaLimpieza estado={limpieza} className="block text-xs" />}
        </div>
      )
    },
  },
]

function Detalle({ solicitud, volver, refrescar }: PropsDetalle) {
  const { gerencias, usuarios, tiposDocumentales } = useDatosComunes()
  const actor = useActor()
  const [peticion, setPeticion] = useState<PeticionAccion | null>(null)
  const [errorAccion, setErrorAccion] = useState<unknown>(null)
  // Si quedan borradores, finalizar el registro pide confirmar antes; guarda cuántos hay.
  const [borradoresPorConfirmar, setBorradoresPorConfirmar] = useState<number | null>(null)
  // Cambia con cada actualización de la solicitud, para que las consultas de abajo se renueven.
  const version = JSON.stringify(solicitud)

  const documentos = useConsulta(
    () => listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } }),
    `documentos:${solicitud.id}:${version}`,
  )
  const historial = useConsulta(
    () =>
      listarTodo(servicios.historial, {
        filtros: { entidad: 'solicitud', entidadId: solicitud.id },
        orden: { campo: 'id', direccion: 'desc' },
      }),
    `historial:${solicitud.id}:${version}`,
  )

  const avance = useMemo(() => calcularAvance(solicitud, documentos.datos ?? []), [solicitud, documentos.datos])
  // Solo la persona de Producción responsable registra, y mientras la solicitud admita documentos.
  const puedeRegistrar = motivoNoPuedeRegistrarEn(solicitud, actor) === null
  // Imprime las etiquetas de todos los documentos de la solicitud (con sus adjuntos): lo hacen quienes usan la pantalla Etiqueta.
  const puedeImprimir = esOperativo(actor.rol) && (documentos.datos?.length ?? 0) > 0
  const [documentoHistorial, setDocumentoHistorial] = useState<Documento | null>(null)
  // Los números de caja, para mostrarlos y para poder buscar por ellos.
  const cajas = useConsulta(() => listarTodo(servicios.cajas), `cajas-de-la-solicitud:${solicitud.id}:${version}`)
  const numeroDeCaja = useCallback(
    (cajaId: string | null) => (cajaId ? (cajas.datos?.find((c) => c.id === cajaId)?.numero ?? '') : ''),
    [cajas.datos],
  )
  const familia = useCallback(
    (documento: Documento) => {
      const todos = documentos.datos ?? []
      return {
        codigoDelPrincipal: documento.documentoPadreId ? (todos.find((d) => d.id === documento.documentoPadreId)?.codigoBarras ?? null) : null,
        adjuntos: adjuntosDe(documento.id, todos),
      }
    },
    [documentos.datos],
  )
  const columnas = useMemo(
    () => columnasDocumentos(solicitud.codigoGenerico, puedeRegistrar, setDocumentoHistorial, numeroDeCaja, familia),
    [solicitud.codigoGenerico, puedeRegistrar, numeroDeCaja, familia],
  )
  const textoDeDocumento = useCallback(
    (documento: Documento) => textoBusquedaDocumento(documento, numeroDeCaja(documento.cajaId)),
    [numeroDeCaja],
  )
  const nombreDe = (id: string | null) => usuarios.find((u) => u.id === id)?.nombre ?? null

  /** Lo que el rol hace con esta solicitud; deshabilitado si el estado no lo permite. */
  const accionesDelRol: { accion: AccionConDialogo; etiqueta: string; peligro?: boolean }[] =
    esOperativo(actor.rol)
      ? [
          { accion: 'recibir', etiqueta: 'Recibir' },
          { accion: 'asignar', etiqueta: solicitud.responsableId ? 'Reasignar' : 'Asignar responsable' },
          { accion: 'cambiar_ubicacion', etiqueta: 'Cambiar vagón' },
          { accion: 'cancelar', etiqueta: 'Cancelar solicitud', peligro: true },
        ]
      : []

  async function finalizarRegistro() {
    setErrorAccion(null)
    try {
      await servicios.solicitudes.completarRegistro(solicitud.id, actor)
      toast.success(`${solicitud.codigoGenerico}: registro finalizado.`)
      refrescar()
    } catch (error) {
      setErrorAccion(error)
    }
  }

  async function reabrirRegistro() {
    setErrorAccion(null)
    try {
      await servicios.solicitudes.reabrirRegistro(solicitud.id, actor)
      toast.success(`${solicitud.codigoGenerico}: registro reabierto.`)
      refrescar()
    } catch (error) {
      setErrorAccion(error)
    }
  }

  /** Si hay borradores, antes de finalizar se avisa; si no, se finaliza como siempre. */
  function pedirFinalizarRegistro() {
    const borradores = contarBorradores(documentos.datos ?? [])
    if (borradores > 0) setBorradoresPorConfirmar(borradores)
    else void finalizarRegistro()
  }

  const loteDisponible = botonRegistrarEnLote(solicitud, actor)
  const motivoFinalizar = motivoNoPermitido('completar', solicitud, actor)
  const motivoReabrir = motivoNoPermitido('reabrir', solicitud, actor)
  // «Reabrir registro» solo se ofrece cuando el registro ya se finalizó (la solicitud está en digitalización o completada).
  const mostrarReabrir = esOperativo(actor.rol) && (solicitud.estado === 'en_digitalizacion' || solicitud.estado === 'completada')

  // El registro terminó cuando la solicitud ya no admite documentos (en_digitalizacion o posterior).
  const registroTerminado = motivoNoPuedeRegistrarEn(solicitud, actor) !== null && solicitud.estado !== 'asignada' && solicitud.estado !== 'en_proceso'

  // Recibir, Reasignar y Cambiar vagón solo se muestran cuando se pueden usar. «Cancelar solicitud» se muestra siempre, apagada si no corresponde.
  const accionesVisibles = accionesDelRol.filter(({ accion }) => accion === 'cancelar' || motivoNoPermitido(accion, solicitud, actor) === null)

  const motivoCancelar = esOperativo(actor.rol) ? motivoNoPermitido('cancelar', solicitud, actor) : null
  const motivos = [
    ...(motivoCancelar !== null ? [{ etiqueta: 'Cancelar solicitud', motivo: motivoCancelar }] : []),
    ...(esOperativo(actor.rol) ? [{ etiqueta: 'Finalizar registro', motivo: motivoFinalizar }] : []),
  ].filter((m): m is { etiqueta: string; motivo: string } => m.motivo !== null && !registroTerminado)
  // «Registrar en lote» explica por qué no se puede también cuando el registro ya terminó.
  if (esOperativo(actor.rol) && !loteDisponible.habilitado && loteDisponible.motivo) {
    motivos.push({ etiqueta: 'Registrar en lote', motivo: loteDisponible.motivo })
  }

  const describirCambio = (evento: EventoHistorial) => {
    const legible = (valor: string | null) => {
      if (!valor) return 'Sin definir'
      return describirFiltros(new URLSearchParams({ valor }), usuarios)[0]?.valor ?? valor
    }
    if (evento.valorAnterior === null && evento.valorNuevo === null) return null
    if (evento.valorAnterior === null) return legible(evento.valorNuevo)
    return `${legible(evento.valorAnterior)} → ${legible(evento.valorNuevo)}`
  }

  return (
    <div className="space-y-6">
      {volver}

      <EncabezadoPagina
        titulo={solicitud.codigoGenerico}
        descripcion={`${rutaGerencia(solicitud.gerenciaId, gerencias)} · Solicita ${solicitud.solicitante}`}
        acciones={<EstadoBadge etiqueta={ETIQUETAS_ESTADO_SOLICITUD[solicitud.estado]} tono={TONO_SOLICITUD[solicitud.estado]} />}
      />

      <Card>
        <CardContent className="space-y-5">
          <IndicadorAvance avance={avance} />

          {solicitud.estado === 'cancelada' && (
            <p className="flex items-start gap-2 rounded-md bg-muted p-3 text-sm">
              <CircleSlash className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-medium">Solicitud cancelada.</span> {solicitud.motivoCancelacion}
              </span>
            </p>
          )}

          {(accionesDelRol.length > 0 || esOperativo(actor.rol)) && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {esOperativo(actor.rol) &&
                  (loteDisponible.habilitado ? (
                    <Button asChild variant="outline">
                      <Link to={rutaDe({ pantallaId: 'registro-lote', filtros: { solicitud: solicitud.codigoGenerico } })}>
                        <Layers aria-hidden />
                        Registrar en lote
                      </Link>
                    </Button>
                  ) : (
                    // Un enlace no se puede deshabilitar: se muestra como botón apagado, con su motivo.
                    <Button variant="outline" disabled title={loteDisponible.motivo ?? undefined}>
                      <Layers aria-hidden />
                      Registrar en lote
                    </Button>
                  ))}
                {esOperativo(actor.rol) && (
                  <Button
                    variant="outline"
                    disabled={motivoFinalizar !== null}
                    title={motivoFinalizar ?? undefined}
                    onClick={pedirFinalizarRegistro}
                  >
                    <Check aria-hidden />
                    Finalizar registro
                  </Button>
                )}
                {mostrarReabrir && (
                  <Button variant="outline" disabled={motivoReabrir !== null} title={motivoReabrir ?? undefined} onClick={() => void reabrirRegistro()}>
                    <RotateCcw aria-hidden />
                    Reabrir registro
                  </Button>
                )}
                {accionesVisibles.map(({ accion, etiqueta, peligro }) => (
                  <Button
                    key={accion}
                    variant="outline"
                    className={peligro ? 'text-destructive' : undefined}
                    disabled={motivoNoPermitido(accion, solicitud, actor) !== null}
                    title={motivoNoPermitido(accion, solicitud, actor) ?? undefined}
                    onClick={(evento) => setPeticion({ accion, solicitudes: [solicitud], origen: evento.currentTarget })}
                  >
                    {etiqueta}
                  </Button>
                ))}
              </div>
              {motivos.length > 0 && (
                <ul className="text-xs text-muted-foreground">
                  {motivos.map((m) => (
                    <li key={m.etiqueta}>
                      {m.etiqueta}: {m.motivo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {errorAccion !== null && <MensajeError error={errorAccion} />}
        </CardContent>
      </Card>

      <Tabs defaultValue="documentos">
        <TabsList>
          <TabsTrigger value="documentos">{documentos.datos ? rotuloDeLaPestana(contarFamilias(documentos.datos)) : 'Documentos'}</TabsTrigger>
          {puedeImprimir && <TabsTrigger value="etiquetas">Etiquetas</TabsTrigger>}
          <TabsTrigger value="datos">Datos de la solicitud</TabsTrigger>
          <TabsTrigger value="historial">Historial</TabsTrigger>
        </TabsList>

        <TabsContent value="documentos">
          <Card>
            <CardContent className="space-y-3">
              {puedeRegistrar && (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button asChild size="sm">
                    <Link to={rutaDe({ pantallaId: 'registro', filtros: { solicitud: solicitud.codigoGenerico, nuevo: '1' } })}>
                      <Plus aria-hidden />
                      Agregar documento
                    </Link>
                  </Button>
                </div>
              )}
              {documentos.datos &&
                documentos.datos.length > 0 &&
                solicitud.cantidadDocumentos > 0 &&
                contarFamilias(documentos.datos).principales < solicitud.cantidadDocumentos && (
                  <p className="text-sm text-muted-foreground">
                    {textoDeCuenta(contarFamilias(documentos.datos))} registrados, de {formatearEntero(solicitud.cantidadDocumentos)} esperados
                    aproximadamente. Los adjuntos no cuentan como documentos de la entrega.
                  </p>
                )}
              <EstadoBloque
                consulta={documentos}
                esqueleto={<Skeleton className="h-40 w-full" />}
                esVacio={(lista) => lista.length === 0}
                mensajeVacio="Los documentos aparecerán aquí a medida que Producción los registre."
              >
                {(lista) => (
                  <TablaDatos
                    titulo="Documentos de la solicitud"
                    datos={ordenarPorFamilia(lista)}
                    claseFila={(documento) => {
                      // El adjunto cuelga de su principal: fondo suave y sin línea entre ambos.
                      if (documento.documentoPadreId) return 'bg-muted/40'
                      return adjuntosDe(documento.id, lista) > 0 ? 'border-b-0' : undefined
                    }}
                    columnas={columnas}
                    tamanoPagina={8}
                    filtro={{ columnaId: 'estado', etiqueta: 'Estado' }}
                    busqueda={{
                      etiqueta: 'Buscar',
                      placeholder: 'Código, título, pedido, contenedor o caja',
                      textoDe: textoDeDocumento,
                    }}
                    unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
                    mensajeVacio="Sin documentos."
                  />
                )}
              </EstadoBloque>
            </CardContent>
          </Card>
        </TabsContent>

        {puedeImprimir && documentos.datos && (
          <TabsContent value="etiquetas">
            <Card>
              <CardContent>
                <BloqueEtiquetas solicitud={solicitud} documentos={documentos.datos} />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="datos">
          <Card>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <Dato nombre="Fecha de recepción" valor={formatearFecha(solicitud.fechaRecepcion)} />
                <Dato nombre="Gerencia" valor={rutaGerencia(solicitud.gerenciaId, gerencias)} />
                <Dato nombre="Solicitante" valor={solicitud.solicitante} />
                <Dato nombre="Responsable" valor={nombreDe(solicitud.responsableId) ?? 'Sin asignar'} />
                <Dato nombre="Cantidad aproximada" valor={solicitud.cantidadDocumentos > 0 ? formatearEntero(solicitud.cantidadDocumentos) : 'No indicada'} />
                <Dato nombre="Formato" valor={ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]} />
                <Dato nombre="Seguridad predominante" valor={ETIQUETAS_SEGURIDAD[solicitud.nivelSeguridad]} />
                <Dato nombre="Ubicación temporal" valor={solicitud.ubicacionTemporal ?? 'Sin ubicación'} />
                <Dato
                  nombre="Tipos documentales"
                  valor={solicitud.tipoDocumentalIds
                    .map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? id)
                    .join(', ')}
                />
                <div className="sm:col-span-2 lg:col-span-3">
                  <Dato nombre="Observaciones" valor={solicitud.observaciones ?? 'Sin observaciones'} />
                </div>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="historial">
          <Card>
            <CardContent>
              <EstadoBloque
                consulta={historial}
                esqueleto={<Skeleton className="h-40 w-full" />}
                esVacio={(eventos) => eventos.length === 0}
                mensajeVacio="Todavía no hay eventos registrados."
              >
                {(eventos) => (
                  <Timeline
                    entradas={eventos.map((evento) => ({
                      id: evento.id,
                      titulo: evento.accion,
                      autor: nombreDe(evento.usuarioId) ?? 'Usuario desconocido',
                      fecha: evento.fecha,
                      cambio: describirCambio(evento),
                      detalle: evento.detalle ?? null,
                    }))}
                  />
                )}
              </EstadoBloque>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={borradoresPorConfirmar !== null} onOpenChange={(abierto) => !abierto && setBorradoresPorConfirmar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Finalizar el registro?</DialogTitle>
            <DialogDescription>{borradoresPorConfirmar !== null && mensajeDeBorradores(borradoresPorConfirmar)}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setBorradoresPorConfirmar(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                setBorradoresPorConfirmar(null)
                void finalizarRegistro()
              }}
            >
              Finalizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {peticion && <DialogoAccion peticion={peticion} alCerrar={() => setPeticion(null)} alTerminar={refrescar} />}

      <PanelHistorialDocumento documento={documentoHistorial} alCerrar={() => setDocumentoHistorial(null)} />
    </div>
  )
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd className="mt-0.5 font-medium whitespace-pre-line">{valor}</dd>
    </div>
  )
}

function IndicadorAvance({ avance }: { avance: Avance }) {
  return (
    <ol aria-label="Avance de la solicitud" className="grid gap-3 sm:grid-cols-5">
      {avance.pasos.map((paso, indice) => (
        <li
          key={paso.nombre}
          aria-current={paso.estado === 'actual' && !avance.detenida ? 'step' : undefined}
          className="flex items-center gap-2 sm:flex-col sm:items-start"
        >
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold',
              paso.estado === 'hecho' && 'border-primary bg-primary text-primary-foreground',
              paso.estado === 'actual' && !avance.detenida && 'border-primary text-primary ring-2 ring-primary/30',
              paso.estado === 'actual' && avance.detenida && 'border-muted-foreground text-muted-foreground',
              paso.estado === 'pendiente' && 'border-border text-muted-foreground',
            )}
          >
            {paso.estado === 'hecho' ? <Check className="size-4" aria-hidden /> : indice + 1}
          </span>
          <span className="min-w-0 text-sm">
            <span className={cn('block', paso.estado === 'actual' ? 'font-semibold' : 'font-medium')}>
              {paso.nombre}
              <span className="sr-only">
                {paso.estado === 'hecho' ? ': hecho' : paso.estado === 'actual' ? ': paso actual' : ': pendiente'}
              </span>
            </span>
            {paso.detalle && <span className="block text-xs text-muted-foreground">{paso.detalle}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
