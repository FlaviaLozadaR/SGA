import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Layers,
  TriangleAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AvisoOcr } from '@/components/comunes/AvisoOcr'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { cn } from '@/lib/utils'
import { leerContenedor, motivoNoPuedeRegistrarEn, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { ErrorServicio, listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import {
  ETIQUETAS_ESTADO_ITEM,
  TONO_ESTADO_ITEM,
  esperaRevision,
  type AjustesCompartidosLote,
  type EstadoLoteNavegacion,
  type ItemLote,
} from './lote-tipos'
import { contenedorDelLote, registradosDeLaSolicitud, textoEnLote, textoEnSolicitud } from './resumenLote'
import { ajustesGuardados, useLoteOcr } from './useLoteOcr'

// ---------- Pantalla principal ----------

export function PantallaLote() {
  const [params] = useSearchParams()
  const codigoSolicitud = params.get('solicitud') ?? ''
  const actor = useActor()
  const { gerencias, tiposDocumentales } = useDatosComunes()

  const consulta = useConsulta(
    async () => {
      if (!codigoSolicitud) return null
      const [encontrada] = (
        await servicios.solicitudes.listar({ filtros: { codigoGenerico: codigoSolicitud }, tamanoPagina: 1 })
      ).elementos
      if (!encontrada) throw new ErrorServicio('no_encontrado', `No se encontró la solicitud ${codigoSolicitud}.`)
      const cajas = await listarTodo(servicios.cajas)
      return { solicitud: encontrada, cajas }
    },
    `lote:${codigoSolicitud}`,
  )

  if (!codigoSolicitud) {
    return (
      <div className="space-y-4">
        <EncabezadoPagina titulo="Registro en lote" descripcion="Falta el código de solicitud en la URL." />
        <Button asChild>
          <Link to={rutaDe({ pantallaId: 'mis-solicitudes' })}>Ir a mis solicitudes</Link>
        </Button>
      </div>
    )
  }

  if (consulta.error) {
    return (
      <div className="space-y-4">
        <MensajeError error={consulta.error}>
          <Button variant="outline" size="sm" onClick={consulta.reintentar}>
            Reintentar
          </Button>
        </MensajeError>
      </div>
    )
  }

  if (!consulta.datos) {
    return (
      <div className="space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const { solicitud, cajas } = consulta.datos
  const motivo = motivoNoPuedeRegistrarEn(solicitud, actor)
  if (motivo) {
    return (
      <div className="space-y-4">
        <EncabezadoPagina titulo="No se puede registrar aquí" descripcion={motivo} />
        <Button asChild>
          <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>
            Ver la solicitud
          </Link>
        </Button>
      </div>
    )
  }

  const unicoTipo = solicitud.tipoDocumentalIds.length === 1 ? (solicitud.tipoDocumentalIds[0] as string) : ''
  const ajustesIniciales: AjustesCompartidosLote = {
    gerenciaId: solicitud.gerenciaId,
    tipoDocumentalId: unicoTipo,
    cajaId: null,
    contenedor: null,
  }

  return (
    <ContenidoLote
      solicitud={solicitud}
      cajas={cajas}
      ajustesIniciales={ajustesIniciales}
      rutaGerenciaTexto={rutaGerencia(solicitud.gerenciaId, gerencias)}
      tiposDocumentales={tiposDocumentales}
      gerencias={gerencias}
    />
  )
}

// ---------- Cuerpo del lote ----------

interface PropsContenido {
  solicitud: Solicitud
  cajas: Awaited<ReturnType<typeof listarTodo<import('@/modelo').Caja>>>
  ajustesIniciales: AjustesCompartidosLote
  rutaGerenciaTexto: string
  tiposDocumentales: ReturnType<typeof useDatosComunes>['tiposDocumentales']
  gerencias: ReturnType<typeof useDatosComunes>['gerencias']
}

function ContenidoLote({ solicitud, cajas, ajustesIniciales, rutaGerenciaTexto, tiposDocumentales, gerencias }: PropsContenido) {
  const navegar = useNavigate()
  const actor = useActor()
  // Al volver de revisar un documento, el lote sigue con los ajustes que se eligieron (tipo, caja y contenedor).
  const [ajustes, setAjustes] = useState<AjustesCompartidosLote>(() => ajustesGuardados(solicitud.id) ?? ajustesIniciales)
  const lote = useLoteOcr(solicitud.id, ajustes)

  const abrirRevision = useCallback(
    (item: ItemLote) => {
      const paraRevisar = lote.itemsParaRevisar
      const idx = paraRevisar.findIndex((i) => i.id === item.id)
      const anteriorId = idx > 0 ? (paraRevisar[idx - 1]?.id ?? null) : null
      const siguienteId = idx < paraRevisar.length - 1 ? (paraRevisar[idx + 1]?.id ?? null) : null

      const estadoLote: EstadoLoteNavegacion = {
        solicitudId: solicitud.id,
        itemId: item.id,
        posicion: idx + 1,
        total: paraRevisar.length,
        anteriorId,
        siguienteId,
      }

      const plantilla: Partial<import('@/modelo').DatosDocumento> = {
        gerenciaId: ajustes.gerenciaId || undefined,
        tipoDocumentalId: ajustes.tipoDocumentalId || undefined,
        cajaId: ajustes.cajaId || undefined,
        contenedor: ajustes.contenedor || undefined,
      }

      navegar(
        rutaDe({ pantallaId: 'registro', filtros: { solicitud: solicitud.codigoGenerico, nuevo: '1' } }),
        {
          state: {
            lote: estadoLote,
            plantilla,
            resultadoOcrLote: item.resultadoOcr,
            tipoSugeridoLote: item.tipoSugerido ?? null,
          },
        },
      )
    },
    [lote.itemsParaRevisar, solicitud, ajustes, navegar],
  )

  const finalizarRegistro = useCallback(async () => {
    await servicios.solicitudes.completarRegistro(solicitud.id, actor)
    lote.cerrarLote()
    navegar(rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } }))
  }, [solicitud.id, actor, lote, navegar])

  const registrados = lote.items.filter((i) => i.estado === 'registrado').length
  const conError = lote.items.filter((i) => i.estado === 'error').length
  const paraRevisar = lote.itemsParaRevisar.length
  const hayPendientesOcr = lote.items.some((i) => i.estado === 'en_cola' || i.estado === 'leyendo')
  const todoFinalizado = lote.items.length > 0 && !hayPendientesOcr && paraRevisar === 0

  // Avisos de duplicados activos (no descartados)
  const avisosActivos = lote.avisosDuplicados.filter((a) => !a.descartado)

  return (
    <div className="space-y-6">
      <BotonVolver a={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>Volver a la solicitud</BotonVolver>

      <EncabezadoPagina titulo="Registro en lote" descripcion={`${solicitud.codigoGenerico} · ${rutaGerenciaTexto}`} />

      {/* Avisos de posibles duplicados */}
      {avisosActivos.map((aviso) => {
        const [idA, idB] = aviso.itemIds
        const a = lote.items.find((i) => i.id === idA)
        const b = lote.items.find((i) => i.id === idB)
        if (!a || !b) return null
        return (
          <div
            key={aviso.id}
            className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="flex-1">
              <span className="font-medium">Posible duplicado:</span>{' '}
              {aviso.tipo === 'hash'
                ? `«${a.archivoNombre}» y «${b.archivoNombre}» parecen ser el mismo archivo.`
                : `«${a.archivoNombre}» y «${b.archivoNombre}» tienen el mismo código de barras en el documento.`}
              {' '}Puedes continuar de todas formas.
            </div>
            <button
              type="button"
              onClick={() => lote.descartarAviso(aviso.id)}
              className="rounded p-0.5 hover:bg-amber-100"
              aria-label="Descartar aviso"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )
      })}

      {lote.fase === 'carga' && (
        <FaseCarga
          solicitud={solicitud}
          items={lote.items}
          ajustes={ajustes}
          cajas={cajas}
          tiposDocumentales={tiposDocumentales}
          gerencias={gerencias}
          alAgregarArchivos={lote.agregarArchivos}
          alQuitarArchivo={lote.quitarArchivo}
          alCambiarAjustes={setAjustes}
          alIniciar={() => {
            if (lote.items.length === 0) {
              toast.error('Agrega al menos un archivo antes de iniciar.')
              return
            }
            lote.iniciarCola()
          }}
          alDescartar={lote.descartarLote}
        />
      )}

      {lote.fase === 'cola' && (
        <FaseCola
          items={lote.items}
          progreso={lote.progreso}
          siguiente={lote.siguienteParaRevisar}
          todoFinalizado={todoFinalizado}
          onCancelar={lote.cancelar}
          onRevisarSiguiente={() => lote.siguienteParaRevisar && abrirRevision(lote.siguienteParaRevisar)}
          onRevisarItem={abrirRevision}
          onCerrar={lote.cerrarLote}
        />
      )}

      {lote.fase === 'resumen' && (
        <FaseResumen
          solicitud={solicitud}
          registrados={registrados}
          conError={conError}
          pendientesRevision={paraRevisar}
          onRevisarSiguiente={
            lote.siguienteParaRevisar ? () => abrirRevision(lote.siguienteParaRevisar!) : undefined
          }
          onDescartar={lote.descartarLote}
          onFinalizarRegistro={finalizarRegistro}
        />
      )}
    </div>
  )
}

// ---------- Fase: carga ----------

function FaseCarga({
  items,
  ajustes,
  cajas,
  tiposDocumentales,
  gerencias,
  alAgregarArchivos,
  alQuitarArchivo,
  alCambiarAjustes,
  alIniciar,
  alDescartar,
}: {
  solicitud: Solicitud
  items: ItemLote[]
  ajustes: AjustesCompartidosLote
  cajas: import('@/modelo').Caja[]
  tiposDocumentales: ReturnType<typeof useDatosComunes>['tiposDocumentales']
  gerencias: ReturnType<typeof useDatosComunes>['gerencias']
  alAgregarArchivos: (archivos: File[]) => void
  alQuitarArchivo: (id: string) => void
  alCambiarAjustes: (ajustes: AjustesCompartidosLote) => void
  alIniciar: () => void
  alDescartar: () => void
}) {
  const entradaArchivo = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  // El contenedor se arma como en Crear documento: el tipo (Carpeta, Anillado…) y su número, juntos.
  const { configuracion } = useDatosComunes()
  const inicial = leerContenedor(ajustes.contenedor)
  const [tipoContenedor, setTipoContenedor] = useState(inicial.numero ? inicial.tipo : (configuracion.tiposContenedor[0] ?? ''))
  const [numeroContenedor, setNumeroContenedor] = useState(inicial.numero)
  const cambiarContenedor = (tipo: string, numero: string) => {
    setTipoContenedor(tipo)
    setNumeroContenedor(numero)
    alCambiarAjustes({ ...ajustes, contenedor: contenedorDelLote(tipo, numero) })
  }

  const elegirArchivos = (nuevos: FileList | null) => {
    if (!nuevos || nuevos.length === 0) return
    alAgregarArchivos(Array.from(nuevos))
  }

  const alSoltar = (e: DragEvent) => {
    e.preventDefault()
    setArrastrando(false)
    elegirArchivos(e.dataTransfer.files)
  }

  const tiposDisponibles = useMemo(
    () =>
      tiposDocumentales.filter((t) =>
        !ajustes.gerenciaId || tipoAplicaAGerencia(t.gerenciaIds, ajustes.gerenciaId, gerencias),
      ),
    [tiposDocumentales, ajustes.gerenciaId, gerencias],
  )

  const cajasDisponibles = useMemo(
    () => cajas.filter((c) => c.estado === 'abierta' && (!ajustes.gerenciaId || c.gerenciaId === ajustes.gerenciaId)),
    [cajas, ajustes.gerenciaId],
  )

  return (
    <div className="space-y-4">
      {/* Zona de carga */}
      <Card>
        <CardContent>
          <div
            className={cn(
              'flex min-h-40 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-6 text-center transition-colors',
              arrastrando ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/60 hover:bg-muted/30',
            )}
            role="button"
            tabIndex={0}
            aria-label="Zona para soltar archivos"
            onClick={() => entradaArchivo.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && entradaArchivo.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={alSoltar}
          >
            <Upload className="size-8 text-primary" aria-hidden />
            <div className="space-y-1 text-sm">
              <p className="font-medium">Arrastra los archivos aquí o haz clic para seleccionarlos</p>
              <p className="text-muted-foreground">PDF, PNG, JPG o TIFF. Puedes seleccionar varios a la vez.</p>
            </div>
            <input
              ref={entradaArchivo}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
              multiple
              className="sr-only"
              aria-label="Seleccionar archivos"
              onChange={(e) => { elegirArchivos(e.target.files); e.target.value = '' }}
            />
          </div>

          {items.length > 0 && (
            <ul className="mt-4 divide-y" aria-label="Archivos seleccionados">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2">
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm" title={item.archivoNombre}>
                    {item.archivoNombre}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatearTamano(item.archivoTamano)}
                  </span>
                  <button
                    type="button"
                    onClick={() => alQuitarArchivo(item.id)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Quitar ${item.archivoNombre}`}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Ajustes compartidos */}
      <Card>
        <CardContent>
          <h2 className="mb-4 text-sm font-semibold">Ajustes compartidos para todos los documentos</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Se aplican como valores iniciales en cada documento. Se pueden cambiar uno a uno durante la revisión.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ajuste-tipo" className="text-sm font-medium">
                Tipo documental
              </label>
              <select
                id="ajuste-tipo"
                value={ajustes.tipoDocumentalId}
                onChange={(e) => alCambiarAjustes({ ...ajustes, tipoDocumentalId: e.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="">Sin especificar (el OCR lo detecta)</option>
                {tiposDisponibles.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ajuste-caja" className="text-sm font-medium">
                Caja (opcional)
              </label>
              <select
                id="ajuste-caja"
                value={ajustes.cajaId ?? ''}
                onChange={(e) => alCambiarAjustes({ ...ajustes, cajaId: e.target.value || null })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                <option value="">Sin especificar</option>
                {cajasDisponibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero} · {c.tipo === 'temporal' ? 'Temporal' : 'Definitiva'}
                  </option>
                ))}
              </select>
            </div>

            {ajustes.cajaId && (
              <>
                <div className="space-y-1">
                  <label htmlFor="ajuste-tipo-contenedor" className="text-sm font-medium">
                    Tipo de contenedor
                  </label>
                  <select
                    id="ajuste-tipo-contenedor"
                    value={tipoContenedor}
                    onChange={(e) => cambiarContenedor(e.target.value, numeroContenedor)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {configuracion.tiposContenedor.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ajuste-contenedor" className="text-sm font-medium">
                    Número del contenedor (opcional)
                  </label>
                  <input
                    id="ajuste-contenedor"
                    type="text"
                    value={numeroContenedor}
                    onChange={(e) => cambiarContenedor(tipoContenedor, e.target.value)}
                    placeholder="Ej.: 01"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Acciones */}
      <div className="flex flex-wrap gap-2">
        <Button onClick={alIniciar} disabled={items.length === 0}>
          <Layers aria-hidden />
          Iniciar registro de {items.length === 0 ? '' : `${items.length} `}
          {items.length === 1 ? 'archivo' : 'archivos'}
        </Button>
        {items.length > 0 && (
          <Button variant="outline" onClick={alDescartar}>
            Cancelar
          </Button>
        )}
      </div>
    </div>
  )
}

// ---------- Fase: cola ----------

function FaseCola({
  items,
  progreso,
  siguiente,
  todoFinalizado,
  onCancelar,
  onRevisarSiguiente,
  onRevisarItem,
  onCerrar,
}: {
  items: ItemLote[]
  progreso: { completados: number; total: number }
  siguiente: ItemLote | null
  todoFinalizado: boolean
  onCancelar: () => void
  onRevisarSiguiente: () => void
  onRevisarItem: (item: ItemLote) => void
  onCerrar: () => void
}) {
  const hayPendientesOcr = items.some((i) => i.estado === 'en_cola' || i.estado === 'leyendo')
  const registrados = items.filter((i) => i.estado === 'registrado').length

  return (
    <div className="space-y-4">
      {/* Barra de progreso OCR */}
      {hayPendientesOcr && (
        <Card>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  {progreso.completados === progreso.total
                    ? 'Lectura completada'
                    : `Leyendo ${progreso.completados} de ${progreso.total}`}
                </span>
                <Button variant="outline" size="sm" onClick={onCancelar}>
                  Cancelar
                </Button>
              </div>
              <div
                role="progressbar"
                aria-label="Progreso de lectura OCR"
                aria-valuemin={0}
                aria-valuemax={progreso.total}
                aria-valuenow={progreso.completados}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progreso.total > 0 ? (progreso.completados / progreso.total) * 100 : 0}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Acciones de revisión */}
      {(siguiente || todoFinalizado) && (
        <div className="flex flex-wrap items-center gap-3">
          {siguiente && (
            <Button onClick={onRevisarSiguiente}>
              {siguiente.estado === 'con_dudas' ? (
                <AlertTriangle className="size-4" aria-hidden />
              ) : (
                <CheckCircle2 className="size-4" aria-hidden />
              )}
              Revisar siguiente
              <span className="ml-1 text-xs opacity-80">({siguiente.archivoNombre})</span>
            </Button>
          )}
          {todoFinalizado && (
            <Button variant="outline" onClick={onCerrar}>
              Ver resumen
            </Button>
          )}
          {registrados > 0 && (
            <span className="text-sm text-muted-foreground">
              {registrados} de {items.length} registrado{registrados !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      )}

      {/* Lista de items */}
      <Card>
        <CardContent>
          <ul className="divide-y" aria-label="Estado de cada archivo">
            {items.map((item) => (
              <ItemFila
                key={item.id}
                item={item}
                onRevisar={esperaRevision(item.estado) ? () => onRevisarItem(item) : undefined}
              />
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------- Fila de un item en la cola ----------

function ItemFila({ item, onRevisar }: { item: ItemLote; onRevisar?: () => void }) {
  const Icono = ICONOS_ESTADO[item.estado]
  const animado = item.estado === 'leyendo'

  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <Icono
        className={cn('size-4 shrink-0', animado && 'animate-spin', CLASES_ICONO[item.estado])}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={item.archivoNombre}>
          {item.archivoNombre}
        </p>
        {item.errorMensaje && (
          <p className="text-xs text-destructive">{item.errorMensaje}</p>
        )}
        {item.estado === 'registrado' && item.codigoBarras && (
          <p className="text-xs text-muted-foreground">Código: {item.codigoBarras}</p>
        )}
        {item.tipoSugerido && (
          <p className="text-xs text-amber-700">El OCR cree que es de otro tipo documental: se te avisará al revisarlo.</p>
        )}
        {item.estado === 'con_dudas' && item.resultadoOcr && (
          <p className="text-xs text-amber-700">
            {item.resultadoOcr.campos.filter((c) => c.requiereRevision).length} campo
            {item.resultadoOcr.campos.filter((c) => c.requiereRevision).length !== 1 ? 's' : ''} por revisar
            {item.resultadoOcr.simulado && ' · datos simulados'}
          </p>
        )}
      </div>
      <EstadoBadge etiqueta={ETIQUETAS_ESTADO_ITEM[item.estado]} tono={TONO_ESTADO_ITEM[item.estado]} />
      {onRevisar && (
        <Button size="sm" variant="outline" onClick={onRevisar}>
          Revisar
        </Button>
      )}
    </li>
  )
}

// ---------- Fase: resumen ----------

function FaseResumen({
  solicitud,
  registrados,
  conError,
  pendientesRevision,
  onRevisarSiguiente,
  onDescartar,
  onFinalizarRegistro,
}: {
  solicitud: Solicitud
  registrados: number
  conError: number
  pendientesRevision: number
  onRevisarSiguiente?: () => void
  onDescartar: () => void
  onFinalizarRegistro?: () => Promise<void>
}) {
  const hayPendientes = pendientesRevision > 0
  const [confirmando, setConfirmando] = useState(false)
  const [finalizando, setFinalizando] = useState(false)
  // El total de la solicitud es el real: incluye lo registrado antes y fuera de este lote.
  const documentosSolicitud = useConsulta(
    () => listarTodo(servicios.documentos, { filtros: { solicitudId: solicitud.id } }),
    `lote-resumen:${solicitud.id}:${registrados}`,
  )
  const registradosEnLaSolicitud = documentosSolicitud.datos ? registradosDeLaSolicitud(documentosSolicitud.datos) : null
  const cantidadDifiere =
    solicitud.cantidadDocumentos > 0 &&
    (registradosEnLaSolicitud ?? registrados) !== solicitud.cantidadDocumentos

  async function handleFinalizar() {
    if (!onFinalizarRegistro) return
    if (cantidadDifiere && !confirmando) {
      setConfirmando(true)
      return
    }
    setFinalizando(true)
    try {
      await onFinalizarRegistro()
    } finally {
      setFinalizando(false)
      setConfirmando(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            {hayPendientes ? (
              <AlertTriangle className="size-6 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle2 className="size-6 text-primary" aria-hidden />
            )}
            <h2 className="text-lg font-semibold">
              {hayPendientes ? 'Lote en curso' : 'Lote completado'}
            </h2>
          </div>

          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted px-4 py-3">
              <dt className="text-xs text-muted-foreground">Registrados</dt>
              <dd className="mt-1 text-2xl font-bold text-primary">{registrados}</dd>
            </div>
            {pendientesRevision > 0 && (
              <div className="rounded-lg bg-amber-50 px-4 py-3">
                <dt className="text-xs text-amber-700">Pendientes de revisión</dt>
                <dd className="mt-1 text-2xl font-bold text-amber-700">{pendientesRevision}</dd>
              </div>
            )}
            {conError > 0 && (
              <div className="rounded-lg bg-red-50 px-4 py-3">
                <dt className="text-xs text-destructive">Con error</dt>
                <dd className="mt-1 text-2xl font-bold text-destructive">{conError}</dd>
              </div>
            )}
          </dl>

          <div className="space-y-0.5 text-sm text-muted-foreground">
            <p>{textoEnLote(registrados)}</p>
            <p>
              {registradosEnLaSolicitud === null
                ? 'En la solicitud: …'
                : solicitud.cantidadDocumentos > 0
                  ? textoEnSolicitud(registradosEnLaSolicitud, solicitud.cantidadDocumentos)
                  : `En la solicitud: ${registradosEnLaSolicitud} registrados`}
            </p>
          </div>

          {hayPendientes && onRevisarSiguiente && (
            <AvisoOcr
              mensaje={`Quedan ${pendientesRevision} documento${pendientesRevision !== 1 ? 's' : ''} sin revisar. Puedes continuar ahora o volver más tarde.`}
            />
          )}

          {confirmando && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>
                  Hay <strong>{registradosEnLaSolicitud ?? registrados}</strong> documentos registrados en la solicitud, pero se
                  esperaban aproximadamente <strong>{solicitud.cantidadDocumentos}</strong>.
                  ¿Deseas finalizar el registro de todas formas?
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleFinalizar()} disabled={finalizando}>
                  {finalizando ? 'Finalizando…' : 'Sí, finalizar'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmando(false)} disabled={finalizando}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {hayPendientes && onRevisarSiguiente && (
              <Button onClick={onRevisarSiguiente}>
                Revisar siguiente
              </Button>
            )}
            {onFinalizarRegistro && !confirmando && (
              <Button
                variant={hayPendientes ? 'outline' : 'default'}
                onClick={() => void handleFinalizar()}
                disabled={finalizando}
              >
                {finalizando ? 'Finalizando…' : 'Finalizar registro'}
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>
                Ir a la solicitud
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'etiqueta', filtros: { solicitud: solicitud.codigoGenerico } })}>
                Imprimir etiquetas
              </Link>
            </Button>
            {!hayPendientes && (
              <Button variant="ghost" onClick={onDescartar}>
                Iniciar nuevo lote
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------- Utilidades ----------

const ICONOS_ESTADO: Record<import('./lote-tipos').EstadoItemLote, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  en_cola: Clock,
  leyendo: Loader2,
  listo: CheckCircle2,
  con_dudas: AlertTriangle,
  registrado: CheckCircle2,
  error: XCircle,
}

const CLASES_ICONO: Record<import('./lote-tipos').EstadoItemLote, string> = {
  en_cola: 'text-muted-foreground',
  leyendo: 'text-sky-500',
  listo: 'text-sky-500',
  con_dudas: 'text-amber-500',
  registrado: 'text-primary',
  error: 'text-destructive',
}

function formatearTamano(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
