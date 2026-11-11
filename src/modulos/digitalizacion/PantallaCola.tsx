import { AlertTriangle, Eye, RotateCcw, ScanLine, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { SelectorCaja } from '@/components/comunes/SelectorCaja'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { SelectorSolicitud } from '@/components/comunes/SelectorSolicitud'
import { MensajeError } from '@/components/comunes/MensajeError'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_COLA, ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { idsConSubareas } from '@/lib/gerencias'
import { cn } from '@/lib/utils'
import {
  ESTADOS_COLA,
  ESTADOS_DOCUMENTO,
  motivoNoPuedeCancelarLimpieza,
  motivoNoPuedeReintentar,
  motivoNoPuedeSubirEscaneo,
  puedeEnviarseACalidad,
  puedeOperarDigitalizacion,
  type EstadoCola,
  type EstadoDocumento,
  type Id,
} from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { eliminarArchivoDelRegistro, idsConArchivoDelRegistro, obtenerArchivoDelRegistro } from '../documentos/archivoDelRegistro'
import { colaGlobal, useProgresoCola } from './colaGlobal'
import { archivosYaUsados, documentosPorTomar, pideSubirEscaneo } from './tomarDelRegistro'
import { emparejarArchivos, type ArchivoRechazado } from './emparejar'
import { construirFilas, contarPorEstado, filtrarFilas, filtrarSinEstado, textoBusquedaFila, type FiltrosCola, type FilaCola } from './filas'
import { InsigniaLimpieza } from './InsigniaLimpieza'

/** Un documento encolado en esta sesión (antes de recargar la página). */
interface EntradaActiva {
  documentoId: Id
  codigoBarras: string
  /** Nombre del primer archivo, o "N archivos" si se subieron varios. */
  nombreArchivo: string
}

const ACEPTADOS = '.pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,application/pdf,image/*'
const ESTADOS_CAMBIAN_SOLO = new Set<EstadoDocumento>(['por_digitalizar', 'en_digitalizacion', 'observado_imagen'])

const esEstadoCola = (valor: string | null): valor is EstadoCola => ESTADOS_COLA.includes(valor as EstadoCola)

export function PantallaCola() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const puedeOperar = puedeOperarDigitalizacion(actor)
  const [parametros, setParametros] = useSearchParams()
  const progreso = useProgresoCola()
  const [version, setVersion] = useState(0)
  const [rechazados, setRechazados] = useState<ArchivoRechazado[]>([])
  const [arrastrando, setArrastrando] = useState(false)
  const selectorArchivos = useRef<HTMLInputElement>(null)
  // Docs encolados esta sesión: se quedan arriba hasta "Ocultar terminados" o recargar.
  const [entradasActivas, setEntradasActivas] = useState<EntradaActiva[]>([])
  // Resumen de la última subida de varios archivos a la vez.
  const [ultimoBatch, setUltimoBatch] = useState<{ total: number; documentoIds: Set<Id>; rechazados: number } | null>(null)

  // Se vuelve a consultar después de cada acción propia y cuando un documento termina de limpiarse.
  // No se incluye el avance en la clave para evitar re-queries en cada tick de progreso.
  const consulta = useConsulta(async () => {
    const [documentos, paginas, solicitudes, cajas, observaciones] = await Promise.all([
      listarTodo(servicios.documentos),
      listarTodo(servicios.paginas),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
      listarTodo(servicios.observaciones, { filtros: { estado: 'abierta' } }),
    ])
    return { documentos, paginas, solicitudes, cajas, observaciones }
  }, `cola:${version}`)

  // Detecta cuando un documento sale de la cola (terminó de limpiarse) y recarga los datos.
  const prevProgresoRef = useRef(progreso)
  useEffect(() => {
    const anterior = prevProgresoRef.current
    const hayTerminados = anterior.some((p) => !progreso.find((q) => q.documentoId === p.documentoId))
    if (hayTerminados) setVersion((v) => v + 1)
    prevProgresoRef.current = progreso
  }, [progreso])
  const servicio = useConsulta(() => servicios.limpieza.disponible(), `limpieza-disponible:${version}`)

  // Si el documento ya trae un archivo adjunto del registro, Digitalización lo toma y lo limpia sola: no hace falta
  // subirlo otra vez. «Subir escaneo» queda solo para los documentos sin imagen.
  const [conArchivoDelRegistro, setConArchivoDelRegistro] = useState<ReadonlySet<Id>>(new Set())
  const yaTomados = useRef(new Set<Id>())
  const documentosRef = useRef<readonly import('@/modelo').Documento[]>([])
  documentosRef.current = consulta.datos?.documentos ?? []
  useEffect(() => {
    if (!consulta.datos || !puedeOperar) return
    let vigente = true
    void (async () => {
      const ids = await idsConArchivoDelRegistro()
      if (!vigente) return
      setConArchivoDelRegistro(ids)
      for (const id of archivosYaUsados(documentosRef.current, ids)) void eliminarArchivoDelRegistro(id)
      for (const documento of documentosPorTomar(documentosRef.current, ids, yaTomados.current)) {
        if (motivoNoPuedeSubirEscaneo(documento, actor) !== null) continue
        const archivo = await obtenerArchivoDelRegistro(documento.id)
        if (!archivo || !vigente) continue
        yaTomados.current.add(documento.id)
        colaGlobal.encolarEscaneo(documento.id, [archivo], actor)
        setEntradasActivas((prev) =>
          prev.find((e) => e.documentoId === documento.id)
            ? prev
            : [...prev, { documentoId: documento.id, codigoBarras: documento.codigoBarras, nombreArchivo: archivo.name }],
        )
        toast.info(`${documento.codigoBarras}: se tomó el archivo del registro. Se limpia solo.`)
      }
    })()
    return () => {
      vigente = false
    }
  }, [consulta.datos, puedeOperar, actor])

  const nombreGerencia = useMemo(() => {
    const nombres = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => nombres.get(id) ?? id
  }, [gerencias])

  const filas = useMemo(
    () =>
      consulta.datos
        ? construirFilas({ ...consulta.datos, progreso, fallo: (id) => colaGlobal.fallo(id) })
        : [],
    [consulta.datos, progreso],
  )

  // ---------- Filtros, guardados en la dirección para poder compartirlos y volver a ellos ----------
  const fijar = (clave: string, valor: string | null) => {
    const siguiente = new URLSearchParams(parametros)
    if (valor) siguiente.set(clave, valor)
    else siguiente.delete(clave)
    setParametros(siguiente, { replace: true })
  }
  const solicitudElegida = consulta.datos?.solicitudes.find((s) => s.codigoGenerico === parametros.get('solicitud')) ?? null
  const estadoPedido = parametros.get('limpieza')
  // El Inicio manda el estado del documento en el flujo (por ejemplo, «por digitalizar, en digitalización»).
  const estadosDocumento = (parametros.get('estado')?.split(',').filter((e): e is EstadoDocumento => ESTADOS_DOCUMENTO.includes(e as EstadoDocumento)) ?? []) as EstadoDocumento[]
  const filtros: FiltrosCola = {
    estado: esEstadoCola(estadoPedido) ? estadoPedido : null,
    gerenciaIds: parametros.get('gerencia') ? idsConSubareas(parametros.get('gerencia') as string, gerencias) : null,
    solicitudId: solicitudElegida?.id ?? null,
    cajaId: parametros.get('caja'),
    estadosDocumento: estadosDocumento.length > 0 ? estadosDocumento : null,
  }
  const sinEstado = useMemo(() => filtrarSinEstado(filas, filtros), [filas, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.estadosDocumento]) // eslint-disable-line react-hooks/exhaustive-deps
  const visibles = useMemo(() => filtrarFilas(filas, filtros), [filas, filtros.estado, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.estadosDocumento]) // eslint-disable-line react-hooks/exhaustive-deps
  const cuenta = contarPorEstado(sinEstado)

  const solicitudesDeLaCola = useMemo(() => {
    const ids = new Set(filas.map((f) => f.solicitudId))
    return (consulta.datos?.solicitudes ?? []).filter((s) => ids.has(s.id))
  }, [filas, consulta.datos])
  const cajasDeLaCola = useMemo(() => {
    const ids = new Set(filas.map((f) => f.cajaId))
    return (consulta.datos?.cajas ?? []).filter((c) => ids.has(c.id))
  }, [filas, consulta.datos])

  // ---------- Acciones ----------
  const encolar = useCallback(
    (fila: FilaCola, archivos: readonly File[]) => {
      const motivo = motivoNoPuedeSubirEscaneo(fila.documento, actor)
      if (motivo) return toast.error(motivo)
      const hayPdf = archivos.some((a) => /\.pdf$/i.test(a.name) || a.type === 'application/pdf')
      if (hayPdf && archivos.length > 1) return toast.error('Sube un solo PDF, o varias imágenes, no las dos cosas.')
      colaGlobal.encolarEscaneo(fila.id, archivos, actor)
      const nombreArchivo = archivos.length === 1 ? (archivos[0]?.name ?? '') : `${archivos.length} archivos`
      setEntradasActivas((prev) =>
        prev.find((e) => e.documentoId === fila.id)
          ? prev
          : [...prev, { documentoId: fila.id, codigoBarras: fila.documento.codigoBarras, nombreArchivo }],
      )
      toast.success(`${fila.documento.codigoBarras}: en cola. Se limpia solo.`)
    },
    [actor],
  )

  const recibirArchivos = useCallback(
    (archivos: readonly File[]) => {
      if (archivos.length === 0) return
      const candidatos = filas.map((f) => f.documento)
      const { aceptados, rechazados: noAsignados } = emparejarArchivos(archivos, candidatos, actor)
      for (const { documento, archivos: delDocumento } of aceptados) colaGlobal.encolarEscaneo(documento.id, delDocumento, actor)
      setRechazados(noAsignados)
      if (aceptados.length > 0) {
        setEntradasActivas((prev) => {
          const nuevas = aceptados
            .filter((a) => !prev.find((e) => e.documentoId === a.documento.id))
            .map((a) => ({
              documentoId: a.documento.id,
              codigoBarras: a.documento.codigoBarras,
              nombreArchivo: a.archivos.length === 1 ? (a.archivos[0]?.name ?? '') : `${a.archivos.length} archivos`,
            }))
          return [...prev, ...nuevas]
        })
        if (archivos.length > 1) {
          setUltimoBatch({ total: archivos.length, documentoIds: new Set(aceptados.map((a) => a.documento.id)), rechazados: noAsignados.length })
        }
        toast.success(`${aceptados.length} ${aceptados.length === 1 ? 'documento en cola' : 'documentos en cola'}. Se limpian solos.`)
      }
      if (noAsignados.length > 0) toast.warning(`${noAsignados.length} ${noAsignados.length === 1 ? 'archivo no se pudo asignar' : 'archivos no se pudieron asignar'}.`)
    },
    [filas, actor],
  )

  const reintentar = useCallback(
    async (fila: FilaCola) => {
      try {
        // Un documento interrumpido (se recargó la página) primero se marca con error; luego se reintenta.
        if (fila.interrumpido) {
          await servicios.digitalizacion.cancelarLimpieza(fila.id, actor, 'Se interrumpió: se cerró o se recargó la página.')
        }
        colaGlobal.encolarReintento(fila.id, actor)
        setVersion((v) => v + 1)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo reintentar.')
      }
    },
    [actor],
  )

  const enviarACalidad = useCallback(
    async (fila: FilaCola) => {
      try {
        await servicios.digitalizacion.enviarACalidad(fila.id, actor)
        toast.success(`${fila.documento.codigoBarras}: enviado a Calidad.`)
        setVersion((v) => v + 1)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo enviar a Calidad.')
      }
    },
    [actor],
  )

  const columnas = useMemo<ColumnaTabla<FilaCola>[]>(
    () => [
      {
        id: 'codigo',
        accessorFn: (f) => f.documento.codigoBarras,
        header: 'Código de barras',
        sortFn: 'alphanumeric',
        cell: ({ row }) => {
          const f = row.original
          return f.paginasActivas > 0 ? (
            <Link
              to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: f.id } })}
              className="font-medium tabular-nums text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={`Abrir el documento ${f.documento.codigoBarras} para revisarlo`}
            >
              {f.documento.codigoBarras}
            </Link>
          ) : (
            <span className="font-medium tabular-nums">{f.documento.codigoBarras}</span>
          )
        },
      },
      {
        id: 'documento',
        accessorFn: (f) => f.documento.titulo,
        header: 'Documento',
        sortFn: 'text',
        cell: ({ row }) => {
          const f = row.original
          return (
            <div className="min-w-48 space-y-1">
              <p className="line-clamp-2">{f.documento.titulo}</p>
              <p className="text-xs text-muted-foreground">
                {f.solicitudCodigo}
                {f.cajaNumero && ` · Caja ${f.cajaNumero}`}
              </p>
              {f.motivo && (f.estado === 'con_error' || f.fase === null) && (
                <p className="flex items-start gap-1 text-xs text-red-800">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {f.motivo}
                </p>
              )}
              {f.devolucion && (
                <p className="flex items-start gap-1 rounded bg-amber-50 px-1.5 py-1 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    <span className="font-medium">Calidad devolvió:</span> «{f.devolucion.motivo}»
                    {f.devolucion.paginaNumero !== null && <span className="font-medium"> · Página {f.devolucion.paginaNumero}</span>}
                  </span>
                </p>
              )}
              {f.documento.notaReescaneo && (
                <p className="flex items-start gap-1 text-xs text-blue-800">
                  <ScanLine className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {f.documento.notaReescaneo}
                </p>
              )}
              {f.conteo && !f.conteo.coincide && (
                <p className="flex items-start gap-1 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {f.conteo.aviso}
                </p>
              )}
            </div>
          )
        },
      },
      {
        id: 'estado',
        accessorFn: (f) => ETIQUETAS_ESTADO_COLA[f.estado],
        header: 'Estado',
        sortFn: 'text',
        cell: ({ row }) => {
          const f = row.original
          return (
            <div className="space-y-1">
              <InsigniaLimpieza estado={f.estado} dudosas={f.dudosas} />
              {f.fase === 'esperando' && <p className="text-xs text-muted-foreground">En espera de turno</p>}
              {f.fase === 'subiendo' && <p className="text-xs text-muted-foreground">Subiendo el escaneo…</p>}
              {f.fase === 'cancelando' && <p className="text-xs text-muted-foreground">Cancelando…</p>}
              {f.documento.estado !== 'por_digitalizar' && f.documento.estado !== 'en_digitalizacion' && (
                <p className="text-xs text-muted-foreground">Documento: {ETIQUETAS_ESTADO_DOCUMENTO[f.documento.estado]}</p>
              )}
            </div>
          )
        },
      },
      {
        id: 'avance',
        accessorFn: (f) => f.progreso?.hechas ?? f.limpias,
        header: 'Avance',
        cell: ({ row }) => <Avance fila={row.original} />,
      },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <Acciones
            fila={row.original}
            puedeOperar={puedeOperar}
            actor={actor}
            alElegirArchivos={encolar}
            alCancelar={(f) => colaGlobal.cancelar(f.id)}
            alReintentar={reintentar}
            alEnviar={enviarACalidad}
            usaArchivoDelRegistro={conArchivoDelRegistro.has(row.original.id)}
          />
        ),
      },
    ],
    [puedeOperar, actor, encolar, reintentar, enviarACalidad, conArchivoDelRegistro],
  )

  const textoDe = useCallback((fila: FilaCola) => textoBusquedaFila(fila, nombreGerencia), [nombreGerencia])
  const hayFiltros = Boolean(filtros.estado || filtros.gerenciaIds || filtros.solicitudId || filtros.cajaId || filtros.estadosDocumento)

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Cola de digitalización"
        descripcion="Los documentos con su escaneo. El sistema los limpia solo, sin que nadie tenga que hacerlo, y los pasa a Calidad."
        acciones={
          puedeOperar && (
            <Button onClick={() => selectorArchivos.current?.click()}>
              <Upload aria-hidden />
              Subir escaneos
            </Button>
          )
        }
      />

      {servicio.datos === false && puedeOperar && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            El servicio de limpieza no está activo, así que no se pueden subir escaneos. Inícialo con <strong>npm run dev:todo</strong> y vuelve a
            intentarlo.{' '}
            <button type="button" className="underline underline-offset-2" onClick={() => setVersion((v) => v + 1)}>
              Comprobar de nuevo
            </button>
          </p>
        </div>
      )}

      {puedeOperar ? (
        <div
          onDragOver={(e: DragEvent) => {
            e.preventDefault()
            setArrastrando(true)
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e: DragEvent) => {
            e.preventDefault()
            setArrastrando(false)
            recibirArchivos([...e.dataTransfer.files])
          }}
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-4 py-3 text-sm transition-colors',
            arrastrando ? 'border-primary bg-accent/40' : 'bg-muted/30',
          )}
        >
          <ScanLine className="size-5 shrink-0 text-primary" aria-hidden />
          <p className="min-w-0 flex-1 text-muted-foreground">
            Arrastra aquí los escaneos, o elígelos con «Subir escaneos». Cada archivo lleva en su nombre el código de barras del documento (por
            ejemplo <span className="font-mono text-foreground">014230108.pdf</span>); el sistema lo reconoce y lo limpia solo.
          </p>
        </div>
      ) : (
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Aquí ves cómo va cada documento. Solo Digitalización sube escaneos, los cancela o los corrige.
        </p>
      )}
      <input
        ref={selectorArchivos}
        type="file"
        multiple
        accept={ACEPTADOS}
        className="sr-only"
        aria-label="Elegir archivos escaneados"
        tabIndex={-1}
        onChange={(e) => {
          recibirArchivos([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />

      {rechazados.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950">
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium">
              {rechazados.length === 1 ? 'Un archivo no se pudo asignar' : `${rechazados.length} archivos no se pudieron asignar`}
            </p>
            <button type="button" aria-label="Cerrar este aviso" onClick={() => setRechazados([])} className="rounded p-0.5 hover:bg-red-100">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {rechazados.map((r) => (
              <li key={r.nombre}>
                <span className="font-mono">{r.nombre}</span>: {r.motivo}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Resumen de la última subida de varios archivos */}
      {ultimoBatch && (
        <ResumenBatch
          batch={ultimoBatch}
          filas={filas}
          onDismiss={() => setUltimoBatch(null)}
        />
      )}

      {/* Documentos encolados en esta sesión */}
      {entradasActivas.length > 0 && (
        <BloqueEnProceso
          entradas={entradasActivas}
          filas={filas}
          puedeOperar={puedeOperar}
          onCancelar={(id) => colaGlobal.cancelar(id)}
          onReintentar={reintentar}
          onOcultar={() =>
            setEntradasActivas((prev) =>
              prev.filter((e) => {
                const fila = filas.find((f) => f.id === e.documentoId)
                return !fila || fila.fase !== null
              }),
            )
          }
        />
      )}

      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
            <ChipEstado activo={!filtros.estado} alElegir={() => fijar('limpieza', null)} etiqueta="Todos" cantidad={sinEstado.length} />
            {ESTADOS_COLA.map((estado) => (
              <ChipEstado
                key={estado}
                activo={filtros.estado === estado}
                alElegir={() => fijar('limpieza', filtros.estado === estado ? null : estado)}
                etiqueta={ETIQUETAS_ESTADO_COLA[estado]}
                cantidad={cuenta[estado]}
              />
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Filtros">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cola-gerencia">Gerencia (con sus subáreas)</Label>
              <SelectorGerencia
                id="cola-gerencia"
                gerencias={gerencias}
                valor={parametros.get('gerencia')}
                alCambiar={(id) => fijar('gerencia', id)}
                textoVacio="Todas las gerencias"
                permiteVaciar
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cola-solicitud">Solicitud</Label>
              <SelectorSolicitud
                id="cola-solicitud"
                solicitudes={solicitudesDeLaCola}
                nombreGerencia={nombreGerencia}
                valor={solicitudElegida?.codigoGenerico ?? ''}
                alCambiar={(codigo) => fijar('solicitud', codigo)}
                placeholder="Todas las solicitudes"
                quitar={{ texto: 'Todas las solicitudes', alQuitar: () => fijar('solicitud', null) }}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="cola-caja">Caja</Label>
              <SelectorCaja
                id="cola-caja"
                cajas={cajasDeLaCola}
                nombreGerencia={nombreGerencia}
                valor={parametros.get('caja') ?? ''}
                alCambiar={(id) => fijar('caja', id)}
                placeholder="Todas las cajas"
                quitar={{ texto: 'Todas las cajas', alQuitar: () => fijar('caja', null) }}
              />
            </div>
          </div>

          {estadosDocumento.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Documentos con estado: {estadosDocumento.map((e) => ETIQUETAS_ESTADO_DOCUMENTO[e]).join(', ')}.
              <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => fijar('estado', null)}>
                Quitar este filtro
              </button>
            </p>
          )}

          {consulta.error ? (
            <MensajeError error={consulta.error}>
              <Button variant="outline" size="sm" onClick={consulta.reintentar}>
                Reintentar
              </Button>
            </MensajeError>
          ) : !consulta.datos ? (
            <div role="status" aria-label="Cargando" className="space-y-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : (
            <TablaDatos
              titulo="Documentos de la cola de digitalización"
              datos={visibles}
              columnas={columnas}
              idFila={(f) => f.id}
              tamanoPagina={10}
              busqueda={{ etiqueta: 'Buscar', placeholder: 'Código, título, pedido, solicitud, caja…', textoDe }}
              unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
              mensajeVacio={
                hayFiltros
                  ? 'Ningún documento coincide con los filtros elegidos.'
                  : 'No hay documentos en la cola. Aparecen aquí cuando Producción termina el registro de una solicitud.'
              }
            />
          )}
          {filas.some((f) => ESTADOS_CAMBIAN_SOLO.has(f.documento.estado) && f.estado === 'limpiando' && f.fase === null) && (
            <p className="text-xs text-muted-foreground">
              Si un documento quedó «Limpiando» porque se cerró la página, se muestra con error y se puede reintentar sin perder lo ya limpio.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- bloque "en proceso y recién subidos"

function BloqueEnProceso({
  entradas,
  filas,
  puedeOperar,
  onCancelar,
  onReintentar,
  onOcultar,
}: {
  entradas: EntradaActiva[]
  filas: FilaCola[]
  puedeOperar: boolean
  onCancelar: (id: Id) => void
  onReintentar: (fila: FilaCola) => Promise<void>
  onOcultar: () => void
}) {
  const hayTerminados = entradas.some((e) => {
    const fila = filas.find((f) => f.id === e.documentoId)
    return fila && fila.fase === null && fila.estado !== 'por_digitalizar'
  })

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">En proceso y recién subidos</h2>
          {hayTerminados && (
            <Button variant="ghost" size="sm" onClick={onOcultar}>
              Ocultar terminados
            </Button>
          )}
        </div>
        <ul className="divide-y text-sm" aria-label="Documentos en proceso o recién subidos">
          {entradas.map((entrada) => {
            const fila = filas.find((f) => f.id === entrada.documentoId)
            const enMarcha = Boolean(fila && fila.fase !== null)
            const terminado = Boolean(fila && fila.fase === null && fila.estado !== 'por_digitalizar')
            return (
              <li key={entrada.documentoId} className="flex flex-wrap items-start gap-3 py-3">
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-medium tabular-nums">{entrada.codigoBarras}</span>
                    <span className="max-w-56 truncate font-mono text-xs text-muted-foreground">{entrada.nombreArchivo}</span>
                  </span>
                  {/* Barra de avance */}
                  {fila?.progreso && fila.progreso.total > 0 && (
                    <div className="max-w-xs space-y-0.5">
                      <div
                        role="progressbar"
                        aria-label={`Limpieza de ${entrada.codigoBarras}`}
                        aria-valuemin={0}
                        aria-valuemax={fila.progreso.total}
                        aria-valuenow={fila.progreso.hechas}
                        aria-valuetext={`${fila.progreso.hechas} de ${fila.progreso.total} páginas`}
                        className="h-1.5 overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className="h-full bg-primary transition-[width]"
                          style={{ width: `${(fila.progreso.hechas / fila.progreso.total) * 100}%` }}
                        />
                      </div>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {fila.progreso.hechas} de {fila.progreso.total} páginas
                        {fila.progreso.paginaActual ? ` · página ${fila.progreso.paginaActual}` : ''}
                      </p>
                    </div>
                  )}
                  {fila?.fase === 'esperando' && <p className="text-xs text-muted-foreground">En espera de turno…</p>}
                  {fila?.fase === 'subiendo' && <p className="text-xs text-muted-foreground">Subiendo el escaneo…</p>}
                  {fila?.fase === 'cancelando' && <p className="text-xs text-muted-foreground">Cancelando…</p>}
                  {!fila && <p className="text-xs text-muted-foreground">Iniciando…</p>}
                </span>
                {/* Estado al terminar */}
                {fila && terminado && (
                  <InsigniaLimpieza estado={fila.estado} dudosas={fila.dudosas} className="mt-0.5" />
                )}
                {/* Acciones */}
                <span className="flex flex-wrap items-center gap-1.5">
                  {puedeOperar && enMarcha && fila?.fase !== 'cancelando' && (
                    <Button variant="outline" size="sm" onClick={() => onCancelar(entrada.documentoId)}>
                      <X aria-hidden />
                      Cancelar
                      <span className="sr-only"> la limpieza de {entrada.codigoBarras}</span>
                    </Button>
                  )}
                  {puedeOperar && terminado && fila?.estado === 'con_error' && (
                    <Button size="sm" onClick={() => void onReintentar(fila)}>
                      <RotateCcw aria-hidden />
                      Reintentar
                      <span className="sr-only"> la limpieza de {entrada.codigoBarras}</span>
                    </Button>
                  )}
                  {fila && terminado && fila.paginasActivas > 0 && (
                    <Button asChild size="sm" variant={fila.estado !== 'con_error' ? 'default' : 'outline'}>
                      <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: fila.id } })}>
                        <Eye aria-hidden />
                        Ver
                        <span className="sr-only"> el documento {entrada.codigoBarras}</span>
                      </Link>
                    </Button>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------- resumen de subida múltiple

function ResumenBatch({
  batch,
  filas,
  onDismiss,
}: {
  batch: { total: number; documentoIds: Set<Id>; rechazados: number }
  filas: FilaCola[]
  onDismiss: () => void
}) {
  const filasDelBatch = filas.filter((f) => batch.documentoIds.has(f.id))
  const enProceso = filasDelBatch.filter((f) => f.fase !== null).length
  const conError = filasDelBatch.filter((f) => f.fase === null && f.estado === 'con_error').length
  const terminados = filasDelBatch.filter((f) => f.fase === null && f.estado !== 'por_digitalizar' && f.estado !== 'con_error').length

  const partes: string[] = []
  if (terminados > 0) partes.push(`${terminados} ${terminados === 1 ? 'limpiado' : 'limpiados'}`)
  if (enProceso > 0) partes.push(`${enProceso} en proceso`)
  if (conError > 0) partes.push(`${conError} con error`)
  if (batch.rechazados > 0) partes.push(`${batch.rechazados} no ${batch.rechazados === 1 ? 'se pudo asignar' : 'se pudieron asignar'}`)

  return (
    <div role="status" className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p>
            <span className="font-medium">Subiste {batch.total} {batch.total === 1 ? 'archivo' : 'archivos'}:</span>{' '}
            {partes.length > 0 ? partes.join(', ') + '.' : 'procesando…'}
          </p>
          {filasDelBatch.length > 0 && (
            <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
              {filasDelBatch.map((f) => (
                <Link
                  key={f.id}
                  to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: f.id } })}
                  className="tabular-nums underline underline-offset-2 hover:text-sky-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {f.documento.codigoBarras}
                </Link>
              ))}
            </p>
          )}
        </div>
        <button type="button" aria-label="Cerrar este resumen" onClick={onDismiss} className="rounded p-0.5 hover:bg-sky-100">
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- chips de filtro por estado

function ChipEstado({ activo, alElegir, etiqueta, cantidad }: { activo: boolean; alElegir: () => void; etiqueta: string; cantidad: number }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={alElegir}
      className={cn(
        'rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        activo ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted',
      )}
    >
      {etiqueta} <span className="tabular-nums opacity-80">({cantidad})</span>
    </button>
  )
}

function Avance({ fila }: { fila: FilaCola }) {
  if (fila.progreso && fila.progreso.total > 0) {
    const { hechas, total, paginaActual } = fila.progreso
    return (
      <div className="min-w-32 space-y-1">
        <div
          role="progressbar"
          aria-label={`Limpieza de ${fila.documento.codigoBarras}`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={hechas}
          aria-valuetext={`${hechas} de ${total} páginas`}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${(hechas / total) * 100}%` }} />
        </div>
        <p className="text-xs tabular-nums text-muted-foreground">
          {hechas} de {total} páginas{paginaActual ? ` · página ${paginaActual}` : ''}
        </p>
      </div>
    )
  }
  if (fila.paginasActivas > 0) {
    return (
      <p className="text-xs tabular-nums text-muted-foreground">
        {fila.limpias} de {fila.paginasActivas} {fila.paginasActivas === 1 ? 'página' : 'páginas'}
        {fila.conError > 0 && <span className="block text-red-800">{fila.conError} con error</span>}
      </p>
    )
  }
  return <span className="text-xs text-muted-foreground">Registro: {fila.documento.cantidadPaginas} págs.</span>
}

interface PropsAcciones {
  fila: FilaCola
  puedeOperar: boolean
  actor: ReturnType<typeof useActor>
  alElegirArchivos: (fila: FilaCola, archivos: readonly File[]) => void
  alCancelar: (fila: FilaCola) => void
  alReintentar: (fila: FilaCola) => void
  alEnviar: (fila: FilaCola) => void
  /** El documento trae el archivo del registro: Digitalización lo toma sola, no hay que subirlo. */
  usaArchivoDelRegistro: boolean
}

function Acciones({ fila, puedeOperar, actor, alElegirArchivos, alCancelar, alReintentar, alEnviar, usaArchivoDelRegistro }: PropsAcciones) {
  const entrada = useRef<HTMLInputElement>(null)
  if (!puedeOperar) {
    return fila.paginasActivas > 0 ? null : <span className="text-xs text-muted-foreground">—</span>
  }
  const enTrabajo = fila.fase !== null
  const puedeSubir = !enTrabajo && motivoNoPuedeSubirEscaneo(fila.documento, actor) === null && pideSubirEscaneo(fila, usaArchivoDelRegistro)
  // Un documento interrumpido ya no tiene trabajo, pero su estado guardado sigue siendo «limpiando».
  const puedeCancelar = fila.fase !== null && fila.fase !== 'cancelando' && motivoNoPuedeCancelarLimpieza({ limpieza: 'limpiando' }, actor) === null
  const puedeReintentar =
    !enTrabajo && fila.estado === 'con_error' && (fila.interrumpido || motivoNoPuedeReintentar(fila.documento, actor) === null)
  const verbo = fila.documento.limpieza === 'con_error' ? 'Subir otro escaneo' : 'Subir escaneo'

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!enTrabajo && usaArchivoDelRegistro && !pideSubirEscaneo(fila, usaArchivoDelRegistro) && (
        <p className="text-xs text-muted-foreground">Se toma el archivo del registro y se limpia solo.</p>
      )}
      {puedeSubir && (
        <>
          <Button variant={fila.estado === 'por_digitalizar' ? 'default' : 'outline'} size="sm" onClick={() => entrada.current?.click()}>
            <Upload aria-hidden />
            {verbo}
            <span className="sr-only"> del documento {fila.documento.codigoBarras}</span>
          </Button>
          <input
            ref={entrada}
            type="file"
            multiple
            accept={ACEPTADOS}
            className="sr-only"
            tabIndex={-1}
            aria-label={`Archivos del escaneo de ${fila.documento.codigoBarras}`}
            onChange={(e) => {
              const archivos = [...(e.target.files ?? [])]
              e.target.value = ''
              if (archivos.length > 0) alElegirArchivos(fila, archivos)
            }}
          />
        </>
      )}
      {puedeCancelar && (
        <Button variant="outline" size="sm" onClick={() => alCancelar(fila)}>
          <X aria-hidden />
          Cancelar
          <span className="sr-only"> la limpieza de {fila.documento.codigoBarras}</span>
        </Button>
      )}
      {puedeReintentar && (
        <Button size="sm" onClick={() => alReintentar(fila)}>
          <RotateCcw aria-hidden />
          Reintentar
          <span className="sr-only"> la limpieza de {fila.documento.codigoBarras}</span>
        </Button>
      )}
      {puedeEnviarseACalidad(fila.documento) && !enTrabajo && (
        <Button size="sm" onClick={() => alEnviar(fila)}>
          Enviar a Calidad
          <span className="sr-only"> el documento {fila.documento.codigoBarras}</span>
        </Button>
      )}
      {!enTrabajo && fila.paginasActivas > 0 && (
        <Button asChild variant="ghost" size="sm">
          <Link to={rutaDe({ pantallaId: 'limpieza', filtros: { documento: fila.id } })}>
            <Eye aria-hidden />
            Abrir
            <span className="sr-only"> el documento {fila.documento.codigoBarras}</span>
          </Link>
        </Button>
      )}
    </div>
  )
}
