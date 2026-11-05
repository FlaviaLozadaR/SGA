import { Link } from 'react-router-dom'
import { EstadoBloque, TarjetaBloque } from '@/components/comunes/Bloque'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { rutaDe } from '@/navegacion/destinos'
import { cargarBandeja } from './bandeja'
import type { ContextoInicio, ItemBandeja } from './tipos'

const COLUMNAS: ColumnaTabla<ItemBandeja>[] = [
  { id: 'tipo', accessorKey: 'tipo', header: 'Tipo', sortFn: 'text' },
  {
    id: 'referencia',
    accessorKey: 'referencia',
    header: 'Referencia',
    sortFn: 'alphanumeric',
    cell: ({ row }) => (
      <Link
        to={rutaDe(row.original.destino)}
        aria-label={`Abrir ${row.original.tipo.toLowerCase()} ${row.original.referencia}`}
        className="font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {row.original.referencia}
      </Link>
    ),
  },
  {
    id: 'detalle',
    accessorKey: 'detalle',
    header: 'Detalle',
    enableSorting: false,
    cell: ({ row }) => <span className="block min-w-56">{row.original.detalle}</span>,
  },
  {
    id: 'estado',
    accessorFn: (item) => item.estado.etiqueta,
    header: 'Estado',
    sortFn: 'text',
    filterFn: 'equals',
    cell: ({ row }) => <EstadoBadge etiqueta={row.original.estado.etiqueta} tono={row.original.estado.tono} />,
  },
  {
    id: 'fecha',
    accessorFn: (item) => item.fecha.slice(0, 10),
    header: 'Fecha',
    sortFn: 'text',
    cell: ({ row }) => <span className="whitespace-nowrap">{formatearFecha(row.original.fecha)}</span>,
  },
]

interface Props {
  ctx: ContextoInicio
  clave: string
  titulo: string
  mensajeVacio: string
}

export function BloqueBandeja({ ctx, clave, titulo, mensajeVacio }: Props) {
  const consulta = useConsulta(() => cargarBandeja(ctx), `bandeja:${clave}`)
  return (
    <TarjetaBloque titulo={titulo}>
      <EstadoBloque
        consulta={consulta}
        esqueleto={
          <div className="space-y-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        }
      >
        {(items) => (
          <TablaDatos
            key={clave}
            titulo={titulo}
            datos={items}
            columnas={COLUMNAS}
            ordenInicial={{ id: 'fecha', desc: false }}
            filtro={{ columnaId: 'estado', etiqueta: 'Estado' }}
            mensajeVacio={mensajeVacio}
          />
        )}
      </EstadoBloque>
    </TarjetaBloque>
  )
}
