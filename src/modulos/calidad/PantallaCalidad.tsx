import { ClipboardCheck, Eye, PackageOpen } from 'lucide-react'
import { useCallback, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorCaja } from '@/components/comunes/SelectorCaja'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { SelectorSolicitud } from '@/components/comunes/SelectorSolicitud'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { cn } from '@/lib/utils'
import { formatearFecha } from '@/lib/fechas'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { idsConSubareas } from '@/lib/gerencias'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import { puedeDecidirCalidad } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { Avisos } from './Avisos'
import {
  construirFilasCalidad,
  construirFilasLote,
  filtrarFilasCalidad,
  filtrarFilasLote,
  textoBusquedaFilaCalidad,
  textoBusquedaFilaLote,
  type FilaCalidad,
  type FilaLote,
  type FiltrosCalidad,
} from './filas'

type VistaCalidad = 'todos' | 'lotes' | 'avisos' | 'devueltos' | 'sueltos'

const AYUDA_DE_VISTA: Record<VistaCalidad, string> = {
  todos: 'Todo lo que espera a Calidad: primero los lotes por aprobar y, más abajo, los documentos devueltos o sueltos. Usa los botones para ver solo una parte.',
  lotes: 'Cada lote se aprueba de una vez. Ábrelo para publicarlo completo o devolver los documentos que lo necesiten.',
  avisos: 'Lotes con documentos que la limpieza marcó como dudosos o corregidos a mano. Conviene revisarlos primero.',
  devueltos: 'Documentos que Calidad devolvió: salieron de su lote y esperan la corrección de Digitalización.',
  sueltos: 'Documentos en calidad que no están en un lote por aprobar. Se deciden de uno en uno.',
}

const rutaRevision = (id: string) => rutaDe({ pantallaId: 'revision-calidad', parametros: { id } })
const rutaLote = (id: string) => rutaDe({ pantallaId: 'lote-calidad', parametros: { id } })

export function PantallaCalidad() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const puedeDecidir = puedeDecidirCalidad(actor)
  const [parametros, setParametros] = useSearchParams()

  const consulta = useConsulta(async () => {
    const [lotes, documentos, paginas, solicitudes, cajas, observaciones] = await Promise.all([
      listarTodo(servicios.lotes),
      listarTodo(servicios.documentos),
      listarTodo(servicios.paginas),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
      listarTodo(servicios.observaciones, { filtros: { estado: 'abierta' } }),
    ])
    return { lotes, documentos, paginas, solicitudes, cajas, observaciones }
  }, 'calidad:cola')

  const nombreGerencia = useMemo(() => {
    const nombres = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => nombres.get(id) ?? id
  }, [gerencias])

  const filasLote = useMemo(() => (consulta.datos ? construirFilasLote(consulta.datos) : []), [consulta.datos])
  const filasDocumento = useMemo(() => (consulta.datos ? construirFilasCalidad({ ...consulta.datos, incluirDevueltos: true }) : []), [consulta.datos])

  // Los filtros viajan en la dirección: se pueden compartir y al volver de una revisión siguen puestos.
  const fijar = (clave: string, valor: string | null) => {
    const siguiente = new URLSearchParams(parametros)
    if (valor) siguiente.set(clave, valor)
    else siguiente.delete(clave)
    setParametros(siguiente, { replace: true })
  }
  const solicitudElegida = consulta.datos?.solicitudes.find((s) => s.codigoGenerico === parametros.get('solicitud')) ?? null
  const filtros: FiltrosCalidad = {
    gerenciaIds: parametros.get('gerencia') ? idsConSubareas(parametros.get('gerencia') as string, gerencias) : null,
    solicitudId: solicitudElegida?.id ?? null,
    cajaId: parametros.get('caja'),
    soloConAvisos: false,
  }
  const lotesVisibles = useMemo(
    () => filtrarFilasLote(filasLote, filtros),
    [filasLote, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.soloConAvisos], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const documentosVisibles = useMemo(
    () => filtrarFilasCalidad(filasDocumento, filtros),
    [filasDocumento, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.soloConAvisos], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const hayFiltros = Boolean(filtros.gerenciaIds || filtros.solicitudId || filtros.cajaId)

  // Qué se ve: una sola lista a la vez, elegida con los botones de arriba.
  const lotesConAvisos = useMemo(() => lotesVisibles.filter((f) => f.conAvisos > 0), [lotesVisibles])
  const devueltos = useMemo(() => documentosVisibles.filter((f) => f.estado !== 'en_calidad'), [documentosVisibles])
  const sueltos = useMemo(() => documentosVisibles.filter((f) => f.estado === 'en_calidad'), [documentosVisibles])
  const pedida = parametros.get('vista')
  const vista: VistaCalidad = pedida === 'lotes' || pedida === 'avisos' || pedida === 'devueltos' || pedida === 'sueltos' ? pedida : 'todos'
  const botones: { id: VistaCalidad; etiqueta: string; cuenta: number }[] = [
    { id: 'todos', etiqueta: 'Todos', cuenta: lotesVisibles.length + documentosVisibles.length },
    { id: 'lotes', etiqueta: 'Lotes por aprobar', cuenta: lotesVisibles.length },
    { id: 'avisos', etiqueta: 'Lotes con avisos', cuenta: lotesConAvisos.length },
    { id: 'devueltos', etiqueta: 'Devueltos', cuenta: devueltos.length },
    { id: 'sueltos', etiqueta: 'Documentos sueltos', cuenta: sueltos.length },
  ]

  const solicitudesDeLaCola = useMemo(() => {
    const ids = new Set([...filasLote.flatMap((f) => f.solicitudIds), ...filasDocumento.map((f) => f.solicitudId)])
    return (consulta.datos?.solicitudes ?? []).filter((s) => ids.has(s.id))
  }, [filasLote, filasDocumento, consulta.datos])
  const cajasDeLaCola = useMemo(() => {
    const ids = new Set([...filasLote.map((f) => f.cajaId), ...filasDocumento.map((f) => f.cajaId)])
    return (consulta.datos?.cajas ?? []).filter((c) => ids.has(c.id))
  }, [filasLote, filasDocumento, consulta.datos])

  const columnasLote = useMemo<ColumnaTabla<FilaLote>[]>(
    () => [
      {
        id: 'lote',
        accessorFn: (f) => f.lote.codigo,
        header: 'Lote',
        sortFn: 'alphanumeric',
        cell: ({ row }) => (
          <Link
            to={rutaLote(row.original.id)}
            className="font-medium tabular-nums text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Abrir el lote ${row.original.lote.codigo}`}
          >
            {row.original.lote.codigo}
          </Link>
        ),
      },
      {
        id: 'caja',
        accessorFn: (f) => f.cajaNumero,
        header: 'Caja',
        sortFn: 'text',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="tabular-nums">{row.original.cajaNumero || '—'}</p>
            <p className="text-xs text-muted-foreground">{row.original.solicitudCodigos.join(', ')}</p>
          </div>
        ),
      },
      {
        id: 'documentos',
        accessorFn: (f) => f.porAprobar,
        header: 'Documentos',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-sm tabular-nums">
            <p>
              {row.original.porAprobar} por aprobar
              <span className="text-muted-foreground"> · {row.original.paginas} págs.</span>
            </p>
            {row.original.devueltos > 0 && <p className="text-xs text-muted-foreground">{row.original.devueltos} devueltos (fuera del lote)</p>}
          </div>
        ),
      },
      {
        id: 'avisos',
        accessorFn: (f) => f.conAvisos,
        header: 'Avisos de limpieza',
        cell: ({ row }) =>
          row.original.conAvisos > 0 ? (
            <EstadoBadge
              etiqueta={`${row.original.conAvisos} ${row.original.conAvisos === 1 ? 'documento con avisos' : 'documentos con avisos'}`}
              tono="atencion"
            />
          ) : (
            <span className="text-xs text-muted-foreground">Sin avisos</span>
          ),
      },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <Button asChild size="sm" variant={row.original.conAvisos > 0 ? 'outline' : 'default'}>
            <Link to={rutaLote(row.original.id)}>
              <PackageOpen aria-hidden />
              Abrir lote
              <span className="sr-only"> {row.original.lote.codigo}</span>
            </Link>
          </Button>
        ),
      },
    ],
    [],
  )

  const columnasDocumento = useMemo<ColumnaTabla<FilaCalidad>[]>(
    () => [
      {
        id: 'codigo',
        accessorFn: (f) => f.documento.codigoBarras,
        header: 'Código de barras',
        sortFn: 'alphanumeric',
        cell: ({ row }) => (
          <Link
            to={rutaRevision(row.original.id)}
            className="font-medium tabular-nums text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Revisar el documento ${row.original.documento.codigoBarras}`}
          >
            {row.original.documento.codigoBarras}
          </Link>
        ),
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
                {f.documento.numeroPedido && ` · Pedido ${f.documento.numeroPedido}`}
              </p>
            </div>
          )
        },
      },
      {
        id: 'estado',
        accessorFn: (f) => ETIQUETAS_ESTADO_DOCUMENTO[f.estado],
        header: 'Estado',
        sortFn: 'text',
        cell: ({ row }) => {
          const f = row.original
          return (
            <div className="space-y-1">
              <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[f.estado]} tono={TONO_DOCUMENTO[f.estado]} />
              {f.fechaDevolucion && <p className="text-xs text-muted-foreground">Devuelto el {formatearFecha(f.fechaDevolucion)}</p>}
            </div>
          )
        },
      },
      {
        id: 'avisos',
        accessorFn: (f) => f.prioridad,
        header: 'Qué revisar',
        cell: ({ row }) =>
          row.original.motivoDevolucion ? (
            <p className="line-clamp-3 min-w-40 text-xs text-muted-foreground">{row.original.motivoDevolucion}</p>
          ) : (
            <Avisos marcas={row.original.marcas} />
          ),
      },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => {
          const decidible = row.original.estado === 'en_calidad' && puedeDecidir
          return (
            <Button asChild size="sm" variant={decidible && row.original.marcas.conAvisos ? 'default' : 'outline'}>
              <Link to={rutaRevision(row.original.id)}>
                {decidible ? <ClipboardCheck aria-hidden /> : <Eye aria-hidden />}
                {decidible ? 'Revisar' : 'Ver'}
                <span className="sr-only"> el documento {row.original.documento.codigoBarras}</span>
              </Link>
            </Button>
          )
        },
      },
    ],
    [puedeDecidir],
  )

  const textoLote = useCallback((fila: FilaLote) => textoBusquedaFilaLote(fila, nombreGerencia), [nombreGerencia])
  const textoDocumento = useCallback((fila: FilaCalidad) => textoBusquedaFilaCalidad(fila, nombreGerencia), [nombreGerencia])

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Control de calidad"
        descripcion="Elige qué quieres ver con los botones y filtra por gerencia, solicitud o caja."
      />

      {!puedeDecidir && (
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Aquí ves cómo va cada lote y cada documento. Solo un Supervisor aprueba o devuelve.
        </p>
      )}

      <Card>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="Filtros">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="calidad-gerencia">Gerencia (con sus subáreas)</Label>
              <SelectorGerencia
                id="calidad-gerencia"
                gerencias={gerencias}
                valor={parametros.get('gerencia')}
                alCambiar={(id) => fijar('gerencia', id)}
                textoVacio="Todas las gerencias"
                permiteVaciar
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="calidad-solicitud">Solicitud</Label>
              <SelectorSolicitud
                id="calidad-solicitud"
                solicitudes={solicitudesDeLaCola}
                nombreGerencia={nombreGerencia}
                valor={solicitudElegida?.codigoGenerico ?? ''}
                alCambiar={(codigo) => fijar('solicitud', codigo)}
                placeholder="Todas las solicitudes"
                quitar={{ texto: 'Todas las solicitudes', alQuitar: () => fijar('solicitud', null) }}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="calidad-caja">Caja</Label>
              <SelectorCaja
                id="calidad-caja"
                cajas={cajasDeLaCola}
                nombreGerencia={nombreGerencia}
                valor={parametros.get('caja') ?? ''}
                alCambiar={(id) => fijar('caja', id)}
                placeholder="Todas las cajas"
                quitar={{ texto: 'Todas las cajas', alQuitar: () => fijar('caja', null) }}
              />
            </div>
          </div>

        </CardContent>
      </Card>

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
        <>
          <div role="tablist" aria-label="Qué ver" className="flex flex-wrap gap-2">
            {botones.map((b) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={vista === b.id}
                onClick={() => fijar('vista', b.id === 'todos' ? null : b.id)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                  vista === b.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
                )}
              >
                {b.etiqueta} <span className={cn('ml-1 tabular-nums', vista === b.id ? 'opacity-90' : 'text-muted-foreground')}>({b.cuenta})</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{AYUDA_DE_VISTA[vista]}</p>

          {vista === 'todos' ? (
            <div className="space-y-6">
              <section aria-label="Lotes por aprobar" className="space-y-2">
                <h2 className="text-base font-semibold">Lotes por aprobar</h2>
                <Card>
                  <CardContent>
                <TablaDatos
                  key={vista}
                  titulo={(vista as VistaCalidad) === 'avisos' ? 'Lotes con avisos' : 'Lotes por aprobar'}
                  datos={(vista as VistaCalidad) === 'avisos' ? lotesConAvisos : lotesVisibles}
                  columnas={columnasLote}
                  idFila={(f) => f.id}
                  tamanoPagina={10}
                  busqueda={{ etiqueta: 'Buscar lotes', placeholder: 'Lote, caja, solicitud o un documento del lote…', textoDe: textoLote }}
                  unidad={{ singular: 'lote', plural: 'lotes', ninguno: 'Ningún lote' }}
                  mensajeVacio={hayFiltros ? 'Ningún lote coincide con los filtros elegidos.' : (vista as VistaCalidad) === 'avisos' ? 'Ningún lote tiene avisos.' : 'No hay lotes esperando a Calidad.'}
                />
                  </CardContent>
                </Card>
              </section>
              <section aria-label="Documentos devueltos o sueltos" className="space-y-2">
                <h2 className="text-base font-semibold">Documentos devueltos o sueltos</h2>
                <Card>
                  <CardContent>
                <TablaDatos
                  key={vista}
                  titulo={(vista as VistaCalidad) === 'devueltos' ? 'Documentos devueltos' : (vista as VistaCalidad) === 'sueltos' ? 'Documentos sueltos' : 'Documentos devueltos o sueltos'}
                  datos={(vista as VistaCalidad) === 'devueltos' ? devueltos : (vista as VistaCalidad) === 'sueltos' ? sueltos : documentosVisibles}
                  columnas={columnasDocumento}
                  idFila={(f) => f.id}
                  tamanoPagina={10}
                  busqueda={{ etiqueta: 'Buscar documentos', placeholder: 'Código, título, pedido, solicitud, caja…', textoDe: textoDocumento }}
                  unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
                  mensajeVacio={hayFiltros ? 'Ningún documento coincide con los filtros elegidos.' : 'No hay documentos devueltos ni sueltos.'}
                />
                  </CardContent>
                </Card>
              </section>
            </div>
          ) : (
            <Card>
              <CardContent>
                {(vista as VistaCalidad) === 'lotes' || (vista as VistaCalidad) === 'avisos' ? (
                <TablaDatos
                  key={vista}
                  titulo={(vista as VistaCalidad) === 'avisos' ? 'Lotes con avisos' : 'Lotes por aprobar'}
                  datos={(vista as VistaCalidad) === 'avisos' ? lotesConAvisos : lotesVisibles}
                  columnas={columnasLote}
                  idFila={(f) => f.id}
                  tamanoPagina={10}
                  busqueda={{ etiqueta: 'Buscar lotes', placeholder: 'Lote, caja, solicitud o un documento del lote…', textoDe: textoLote }}
                  unidad={{ singular: 'lote', plural: 'lotes', ninguno: 'Ningún lote' }}
                  mensajeVacio={hayFiltros ? 'Ningún lote coincide con los filtros elegidos.' : (vista as VistaCalidad) === 'avisos' ? 'Ningún lote tiene avisos.' : 'No hay lotes esperando a Calidad.'}
                />
                ) : (
                <TablaDatos
                  key={vista}
                  titulo={(vista as VistaCalidad) === 'devueltos' ? 'Documentos devueltos' : (vista as VistaCalidad) === 'sueltos' ? 'Documentos sueltos' : 'Documentos devueltos o sueltos'}
                  datos={(vista as VistaCalidad) === 'devueltos' ? devueltos : (vista as VistaCalidad) === 'sueltos' ? sueltos : documentosVisibles}
                  columnas={columnasDocumento}
                  idFila={(f) => f.id}
                  tamanoPagina={10}
                  busqueda={{ etiqueta: 'Buscar documentos', placeholder: 'Código, título, pedido, solicitud, caja…', textoDe: textoDocumento }}
                  unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
                  mensajeVacio={hayFiltros ? 'Ningún documento coincide con los filtros elegidos.' : 'No hay documentos devueltos ni sueltos.'}
                />
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
