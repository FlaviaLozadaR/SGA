import { Plus, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { TONO_SOLICITUD } from '@/lib/tonos'
import type { Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { filtrarSolicitudes, leerCriterios } from './filtros'

/** Lista de Producción (lo asignado a la persona) y del usuario final (lo que pidió). */
export function PantallaMisSolicitudes() {
  const { usuario, rol } = useSesion()
  const { gerencias, usuarios } = useDatosComunes()
  const [parametros, setParametros] = useSearchParams()
  const esProduccion = rol === 'produccion'

  const consulta = useConsulta(
    () =>
      listarTodo(servicios.solicitudes, {
        filtros: esProduccion ? { responsableId: usuario.id } : { solicitanteId: usuario.id },
        orden: { campo: 'fechaRecepcion', direccion: 'desc' },
      }),
    `mis-solicitudes:${rol}:${usuario.id}`,
  )

  const criterios = useMemo(() => leerCriterios(parametros), [parametros])
  const visibles = useMemo(
    () => filtrarSolicitudes(consulta.datos ?? [], criterios, gerencias),
    [consulta.datos, criterios, gerencias],
  )

  const columnas = useMemo<ColumnaTabla<Solicitud>[]>(
    () => [
      {
        id: 'codigo',
        accessorKey: 'codigoGenerico',
        header: 'Código',
        sortFn: 'alphanumeric',
        cell: ({ row }) => (
          <Link
            to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: row.original.id } })}
            className="font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {row.original.codigoGenerico}
          </Link>
        ),
      },
      { id: 'gerencia', accessorFn: (s) => rutaGerencia(s.gerenciaId, gerencias), header: 'Gerencia', sortFn: 'text' },
      {
        id: 'fecha',
        accessorKey: 'fechaRecepcion',
        header: 'Fecha',
        sortFn: 'text',
        cell: ({ row }) => <span className="whitespace-nowrap">{formatearFecha(row.original.fechaRecepcion)}</span>,
      },
      { id: 'cantidad', accessorKey: 'cantidadDocumentos', header: 'Documentos', sortFn: 'alphanumeric' },
      {
        id: 'estado',
        accessorFn: (s) => ETIQUETAS_ESTADO_SOLICITUD[s.estado],
        header: 'Estado',
        sortFn: 'text',
        filterFn: 'equals',
        cell: ({ row }) => (
          <EstadoBadge etiqueta={ETIQUETAS_ESTADO_SOLICITUD[row.original.estado]} tono={TONO_SOLICITUD[row.original.estado]} />
        ),
      },
      {
        id: 'responsable',
        accessorFn: (s) => (esProduccion ? s.solicitante : (usuarios.find((u) => u.id === s.responsableId)?.nombre ?? 'Sin asignar')),
        header: esProduccion ? 'Solicitante' : 'Responsable',
        sortFn: 'text',
      },
    ],
    [gerencias, usuarios, esProduccion],
  )

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Mis solicitudes"
        descripcion={
          esProduccion
            ? 'Las solicitudes que Archivo Central te asignó.'
            : 'Las solicitudes que pediste, con su estado.'
        }
        acciones={
          !esProduccion && (
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                <Plus aria-hidden />
                Nueva solicitud
              </Link>
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="space-y-4">
          {criterios.estados.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">
                Filtrado por estado: {criterios.estados.map((e) => ETIQUETAS_ESTADO_SOLICITUD[e]).join(', ')}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setParametros({}, { replace: true })}>
                <X aria-hidden />
                Quitar filtro
              </Button>
            </div>
          )}
          <EstadoBloque
            consulta={consulta}
            esqueleto={
              <div className="space-y-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            }
          >
            {() => (
              <TablaDatos
                titulo="Mis solicitudes"
                datos={visibles}
                columnas={columnas}
                tamanoPagina={10}
                filtro={{ columnaId: 'estado', etiqueta: 'Estado' }}
                mensajeVacio={
                  criterios.estados.length > 0
                    ? 'No tienes solicitudes en este estado.'
                    : esProduccion
                      ? 'Todavía no tienes solicitudes asignadas.'
                      : 'Todavía no has creado solicitudes.'
                }
              />
            )}
          </EstadoBloque>
        </CardContent>
      </Card>
    </div>
  )
}
