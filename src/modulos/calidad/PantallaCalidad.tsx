import { AlertTriangle, ClipboardCheck, Eye } from 'lucide-react'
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
import { idsConSubareas } from '@/lib/gerencias'
import { puedeDecidirCalidad } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { construirFilasCalidad, filtrarFilasCalidad, textoBusquedaFilaCalidad, type FilaCalidad, type FiltrosCalidad } from './filas'

const rutaRevision = (id: string) => rutaDe({ pantallaId: 'revision-calidad', parametros: { id } })

export function PantallaCalidad() {
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const puedeDecidir = puedeDecidirCalidad(actor)
  const [parametros, setParametros] = useSearchParams()

  const consulta = useConsulta(async () => {
    const [documentos, paginas, solicitudes, cajas] = await Promise.all([
      listarTodo(servicios.documentos, { filtros: { estado: 'en_calidad' } }),
      listarTodo(servicios.paginas),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
    ])
    return { documentos, paginas, solicitudes, cajas }
  }, 'calidad:cola')

  const nombreGerencia = useMemo(() => {
    const nombres = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => nombres.get(id) ?? id
  }, [gerencias])

  const filas = useMemo(() => (consulta.datos ? construirFilasCalidad(consulta.datos) : []), [consulta.datos])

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
  const visibles = useMemo(
    () => filtrarFilasCalidad(filas, filtros),
    [filas, filtros.gerenciaIds, filtros.solicitudId, filtros.cajaId, filtros.soloConAvisos], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const hayFiltros = Boolean(filtros.gerenciaIds || filtros.solicitudId || filtros.cajaId || filtros.soloConAvisos)
  const conAvisos = filas.filter((f) => f.marcas.conAvisos).length

  const solicitudesDeLaCola = useMemo(() => {
    const ids = new Set(filas.map((f) => f.solicitudId))
    return (consulta.datos?.solicitudes ?? []).filter((s) => ids.has(s.id))
  }, [filas, consulta.datos])
  const cajasDeLaCola = useMemo(() => {
    const ids = new Set(filas.map((f) => f.cajaId))
    return (consulta.datos?.cajas ?? []).filter((c) => ids.has(c.id))
  }, [filas, consulta.datos])

  const columnas = useMemo<ColumnaTabla<FilaCalidad>[]>(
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
        id: 'avisos',
        accessorFn: (f) => f.prioridad,
        header: 'Qué revisar',
        cell: ({ row }) => <Avisos fila={row.original} />,
      },
      {
        id: 'paginas',
        accessorFn: (f) => f.marcas.conteo?.escaneadas ?? 0,
        header: 'Páginas',
        cell: ({ row }) => {
          const { conteo } = row.original.marcas
          const registradas = row.original.documento.cantidadPaginas
          if (!conteo) return <span className="text-xs text-muted-foreground">Registro: {registradas} págs.</span>
          return (
            <p className="text-xs tabular-nums text-muted-foreground">
              {conteo.escaneadas} escaneadas · {registradas} registradas
            </p>
          )
        },
      },
      {
        id: 'acciones',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <Button asChild size="sm" variant={row.original.marcas.conAvisos ? 'default' : 'outline'}>
            <Link to={rutaRevision(row.original.id)}>
              {puedeDecidir ? <ClipboardCheck aria-hidden /> : <Eye aria-hidden />}
              {puedeDecidir ? 'Revisar' : 'Ver'}
              <span className="sr-only"> el documento {row.original.documento.codigoBarras}</span>
            </Link>
          </Button>
        ),
      },
    ],
    [puedeDecidir],
  )

  const textoDe = useCallback((fila: FilaCalidad) => textoBusquedaFilaCalidad(fila, nombreGerencia), [nombreGerencia])

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Control de calidad"
        descripcion="Los documentos ya limpios esperan aquí una sola decisión: aprobar y publicar, o devolver a Digitalización con el motivo."
      />

      {!puedeDecidir && (
        <p className="rounded-lg border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Aquí ves cómo va cada documento. Solo Calidad aprueba o devuelve.
        </p>
      )}

      <Card>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {consulta.datos
              ? `${filas.length} ${filas.length === 1 ? 'documento espera' : 'documentos esperan'} revisión` +
                (conAvisos > 0 ? `; ${conAvisos} con avisos de limpieza van primero.` : '.')
              : 'Cargando…'}
          </p>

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
              titulo="Documentos en calidad"
              datos={visibles}
              columnas={columnas}
              idFila={(f) => f.id}
              tamanoPagina={10}
              busqueda={{ etiqueta: 'Buscar', placeholder: 'Código, título, pedido, solicitud, caja…', textoDe }}
              unidad={{ singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }}
              mensajeVacio={
                hayFiltros
                  ? 'Ningún documento coincide con los filtros elegidos.'
                  : 'No hay documentos esperando a Calidad. Aparecen aquí cuando Digitalización termina de limpiarlos.'
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/** Lo que Calidad debe mirar con más atención en este documento. */
function Avisos({ fila }: { fila: FilaCalidad }) {
  const { dudosas, corregidas, conAvisos, conteo } = fila.marcas
  if (!conAvisos && (!conteo || conteo.coincide)) {
    return <span className="text-xs text-muted-foreground">Sin avisos</span>
  }
  return (
    <div className="min-w-40 space-y-1 text-xs">
      {conAvisos && <EstadoBadge etiqueta="Con avisos de limpieza" tono="atencion" />}
      {dudosas.length > 0 && (
        <p className="text-amber-900">
          {dudosas.length === 1 ? 'Página dudosa' : 'Páginas dudosas'}: {dudosas.join(', ')}
        </p>
      )}
      {corregidas.length > 0 && (
        <p className="text-muted-foreground">
          {corregidas.length === 1 ? 'Corregida a mano' : 'Corregidas a mano'}: {corregidas.join(', ')}
        </p>
      )}
      {conteo && !conteo.coincide && (
        <p className="flex items-start gap-1 text-amber-900">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {conteo.aviso}
        </p>
      )}
    </div>
  )
}
