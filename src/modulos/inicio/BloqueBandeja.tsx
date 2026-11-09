import { EstadoBloque, TarjetaBloque } from '@/components/comunes/Bloque'
import { EnlaceTabla } from '@/components/comunes/EnlaceTabla'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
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
      <EnlaceTabla
        ruta={rutaDe(row.original.destino)}
        etiqueta={`Abrir ${row.original.tipo.toLowerCase()} ${row.original.referencia}`}
      >
        {row.original.referencia}
      </EnlaceTabla>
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
    header: 'Desde',
    sortFn: 'text',
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {row.original.devuelto && <span className="text-muted-foreground">Devuelto el </span>}
        {formatearFecha(row.original.fecha)}
      </span>
    ),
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
        esqueleto={<EsqueletoFilas />}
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
