import { EnlaceTabla } from '@/components/comunes/EnlaceTabla'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import type { ColumnaTabla } from '@/components/comunes/TablaDatos'
import { ETIQUETAS_ESTADO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { TONO_SOLICITUD } from '@/lib/tonos'
import type { Gerencia, Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'

/** Columnas que comparten las listas de solicitudes. */
export const COLUMNA_CODIGO: ColumnaTabla<Solicitud> = {
  id: 'codigo',
  accessorKey: 'codigoGenerico',
  header: 'Código',
  sortFn: 'alphanumeric',
  cell: ({ row }) => (
    <EnlaceTabla ruta={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: row.original.id } })}>
      {row.original.codigoGenerico}
    </EnlaceTabla>
  ),
}

export const COLUMNA_FECHA: ColumnaTabla<Solicitud> = {
  id: 'fecha',
  accessorKey: 'fechaRecepcion',
  header: 'Fecha',
  sortFn: 'text',
  cell: ({ row }) => <span className="whitespace-nowrap">{formatearFecha(row.original.fechaRecepcion)}</span>,
}

export const COLUMNA_ESTADO: ColumnaTabla<Solicitud> = {
  id: 'estado',
  accessorFn: (s) => ETIQUETAS_ESTADO_SOLICITUD[s.estado],
  header: 'Estado',
  sortFn: 'text',
  filterFn: 'equals',
  cell: ({ row }) => (
    <EstadoBadge etiqueta={ETIQUETAS_ESTADO_SOLICITUD[row.original.estado]} tono={TONO_SOLICITUD[row.original.estado]} />
  ),
}

export function columnaGerencia(gerencias: readonly Gerencia[]): ColumnaTabla<Solicitud> {
  return { id: 'gerencia', accessorFn: (s) => rutaGerencia(s.gerenciaId, gerencias), header: 'Gerencia', sortFn: 'text' }
}
