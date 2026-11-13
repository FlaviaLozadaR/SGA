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
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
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
    soloConAvisos: parametros.get('avisos') === 'si',
  }
  const lotesVisibles = useMemo(
    () => filtrarFilasLote(filasLote, filtros),
    [filasLote, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.soloConAvisos], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const documentosVisibles = useMemo(
    () => filtrarFilasCalidad(filasDocumento, filtros),
    [filasDocumento, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.soloConAvisos], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const hayFiltros = Boolean(filtros.gerenciaIds || filtros.solicitudId || filtros.cajaId || filtros.soloConAvisos)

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
        descripcion="Cada lote tiene una sola aprobación: se publica completo, o se abre para revisar documento por documento y devolver los que lo necesiten."
      />

      {!puedeDecidir && (
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Aquí ves cómo va cada lote y cada documento. Solo un Colaborador aprueba o devuelve.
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

          <div className="flex items-center gap-2">
            <Checkbox
              id="calidad-avisos"
              checked={filtros.soloConAvisos}
              onCheckedChange={(marcado) => fijar('avisos', marcado === true ? 'si' : null)}
            />
            <Label htmlFor="calidad-avisos" className="font-normal">
              Solo los que tienen avisos de limpieza (páginas dudosas o corregidas a mano)
            </Label>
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
          <section aria-labelledby="calidad-lotes" className="space-y-3">
            <h2 id="calidad-lotes" className="text-base font-semibold">
              Lotes pendientes de aprobar
            </h2>
            <Card>
              <CardContent>
                <TablaDatos
                  titulo="Lotes pendientes de aprobar"
                  datos={lotesVisibles}
                  columnas={columnasLote}
                  idFila={(f) => f.id}
                  tamanoPagina={10}
                  busqueda={{ etiqueta: 'Buscar lotes', placeholder: 'Lote, caja, solicitud o un documento del lote…', textoDe: textoLote }}
                  unidad={{ singular: 'lote', plural: 'lotes', ninguno: 'Ningún lote' }}
                  mensajeVacio={hayFiltros ? 'Ningún lote coincide con los filtros elegidos.' : 'No hay lotes esperando a Calidad.'}
                />
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="calidad-documentos" className="space-y-3">
            <div className="space-y-1">
              <h2 id="calidad-documentos" className="text-base font-semibold">
                Documentos devueltos o sueltos
              </h2>
              <p className="text-sm text-muted-foreground">
                Los devueltos salieron de su lote y esperan la corrección de Digitalización. Los sueltos están en calidad sin pertenecer a un lote por
                aprobar, y se deciden de uno en uno.
              </p>
            </div>
            <Card>
              <CardContent>
                <TablaDatos
                  titulo="Documentos devueltos o sueltos"
                  datos={documentosVisibles}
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
        </>
      )}
    </div>
  )
}
