import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_equals,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type RowSelectionState,
  type Updater,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { filtrarOpciones } from './SelectorConBuscador'
import { mensajeSinResultados, textoConteo, UNIDAD_ELEMENTOS, type UnidadTabla } from './tablaTextos'

export const funcionesTabla = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { equals: filterFn_equals },
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
})

/** El valor de cada columna varía, por eso `any` en este único tipo. */
export type ColumnaTabla<T extends RowData> = ColumnDef<typeof funcionesTabla, T, any>

const TODOS = '__todos__'

interface Seleccion<T> {
  /** Ids de las filas elegidas. */
  ids: ReadonlySet<string>
  alCambiar: (ids: Set<string>) => void
  /** Nombre de la fila para lectores de pantalla. */
  etiquetaFila: (fila: T) => string
}

interface Props<T extends RowData> {
  /** Describe la tabla para lectores de pantalla. */
  titulo: string
  datos: readonly T[]
  columnas: ColumnaTabla<T>[]
  /** Identificador estable de cada fila. Hace falta para seleccionar. */
  idFila?: (fila: T) => string
  /** Agrega una columna de casillas. */
  seleccion?: Seleccion<T>
  /** Columna con la que se abre ordenada. */
  ordenInicial?: { id: string; desc: boolean }
  tamanoPagina?: number
  /** Agrega un selector que filtra por el valor exacto de esta columna. */
  filtro?: { columnaId: string; etiqueta: string }
  /**
   * Agrega un campo de búsqueda. Cada palabra escrita tiene que aparecer en `textoDe(fila)`, sin tildes ni
   * mayúsculas y en cualquier orden. Se combina con el filtro y con la paginación. `textoDe` debe ser estable
   * entre renders (`useCallback`), porque de él depende el resultado guardado.
   */
  busqueda?: { etiqueta: string; placeholder: string; textoDe: (fila: T) => string }
  /** Cómo se llaman las filas en «X de N documentos» y en el mensaje sin resultados. */
  unidad?: UnidadTabla
  /** Clases extra para una fila, por ejemplo para marcar las que cuelgan de otra. */
  claseFila?: (fila: T) => string | undefined
  mensajeVacio: string
}

export function TablaDatos<T extends RowData>({
  titulo,
  datos,
  columnas,
  idFila,
  seleccion,
  ordenInicial,
  tamanoPagina = 6,
  filtro,
  busqueda,
  unidad = UNIDAD_ELEMENTOS,
  claseFila,
  mensajeVacio,
}: Props<T>) {
  const idFiltro = useId()
  const idBusqueda = useId()
  const [consulta, setConsulta] = useState('')
  const textoDe = busqueda?.textoDe
  // La búsqueda va primero; el filtro de estado y la paginación trabajan sobre lo que queda.
  const filas = useMemo(
    () => (textoDe && consulta.trim() !== '' ? filtrarOpciones(datos, consulta, textoDe) : [...datos]),
    [datos, consulta, textoDe],
  )
  const estadoSeleccion = useMemo<RowSelectionState>(
    () => Object.fromEntries([...(seleccion?.ids ?? [])].map((id) => [id, true])),
    [seleccion?.ids],
  )

  const tabla = useTable({
    features: funcionesTabla,
    columns: columnas,
    data: filas,
    ...(idFila ? { getRowId: idFila } : {}),
    initialState: {
      sorting: ordenInicial ? [ordenInicial] : [],
      pagination: { pageIndex: 0, pageSize: tamanoPagina },
    },
    state: { rowSelection: estadoSeleccion },
    onRowSelectionChange: (cambio: Updater<RowSelectionState>) => {
      if (!seleccion) return
      const nuevo = typeof cambio === 'function' ? cambio(estadoSeleccion) : cambio
      seleccion.alCambiar(new Set(Object.keys(nuevo).filter((id) => nuevo[id])))
    },
  })

  const columnaFiltro = filtro ? tabla.getColumn(filtro.columnaId) : undefined
  const valorFiltro = (columnaFiltro?.getFilterValue() as string | undefined) ?? TODOS
  const opciones = useMemo(() => {
    if (!filtro) return []
    const valores = tabla.getCoreRowModel().rows.map((fila) => String(fila.getValue(filtro.columnaId)))
    // El valor elegido se conserva aunque la búsqueda deje sin filas con ese valor, para poder verlo y quitarlo.
    if (valorFiltro !== TODOS) valores.push(valorFiltro)
    return [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'))
  }, [filtro, tabla, filas, valorFiltro])

  const filasVisibles = tabla.getRowModel().rows
  const totalFiltrado = tabla.getFilteredRowModel().rows.length
  const { pageIndex } = tabla.state.pagination
  const paginas = Math.max(tabla.getPageCount(), 1)
  const hayFiltro = valorFiltro !== TODOS
  const hayBusqueda = consulta.trim() !== ''
  const buscar = (texto: string) => {
    setConsulta(texto)
    tabla.setPageIndex(0)
  }
  const quitarFiltros = () => {
    buscar('')
    columnaFiltro?.setFilterValue(undefined)
  }
  const columnasTotales = columnas.length + (seleccion ? 1 : 0)
  const todaLaPagina = tabla.getIsAllPageRowsSelected()
  const parteDeLaPagina = tabla.getIsSomePageRowsSelected()

  return (
    <div className="space-y-3">
      {(busqueda || filtro) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {busqueda && (
            <div role="search" aria-label={busqueda.etiqueta} className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
              <label htmlFor={idBusqueda} className="text-sm text-muted-foreground">
                {busqueda.etiqueta}
              </label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  id={idBusqueda}
                  type="search"
                  value={consulta}
                  onChange={(e) => buscar(e.target.value)}
                  placeholder={busqueda.placeholder}
                  autoComplete="off"
                  className="h-8 pl-8"
                />
              </div>
            </div>
          )}
          {filtro && (
            <div className="flex items-center gap-2">
              <label htmlFor={idFiltro} className="text-sm text-muted-foreground">
                {filtro.etiqueta}
              </label>
              <Select
                value={valorFiltro}
                onValueChange={(valor) => columnaFiltro?.setFilterValue(valor === TODOS ? undefined : valor)}
              >
                <SelectTrigger id={idFiltro} size="sm" className="w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {opciones.map((opcion) => (
                    <SelectItem key={opcion} value={opcion}>
                      {opcion}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}

      <Table>
        <caption className="sr-only">{titulo}</caption>
        <TableHeader>
          {tabla.getHeaderGroups().map((grupo) => (
            <TableRow key={grupo.id}>
              {seleccion && (
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Seleccionar todas las filas de esta página"
                    checked={todaLaPagina ? true : parteDeLaPagina ? 'indeterminate' : false}
                    disabled={filasVisibles.length === 0}
                    onCheckedChange={(marcada) => tabla.toggleAllPageRowsSelected(marcada === true)}
                  />
                </TableHead>
              )}
              {grupo.headers.map((encabezado) => {
                const orden = encabezado.column.getIsSorted()
                const contenido = <tabla.FlexRender header={encabezado} />
                return (
                  <TableHead
                    key={encabezado.id}
                    aria-sort={orden === 'asc' ? 'ascending' : orden === 'desc' ? 'descending' : undefined}
                  >
                    {encabezado.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={encabezado.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 rounded-sm hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {contenido}
                        {orden === 'asc' && <ArrowUp className="size-3.5" aria-hidden />}
                        {orden === 'desc' && <ArrowDown className="size-3.5" aria-hidden />}
                        {!orden && <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />}
                      </button>
                    ) : (
                      contenido
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {filasVisibles.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columnasTotales} className="py-8 text-center whitespace-normal text-muted-foreground">
                <p>
                  {mensajeSinResultados({
                    consulta,
                    filtro: hayFiltro ? valorFiltro : '',
                    unidad,
                    mensajeVacio,
                  })}
                </p>
                {(hayBusqueda || hayFiltro) && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={quitarFiltros}>
                    Quitar búsqueda y filtros
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ) : (
            filasVisibles.map((fila) => (
              <TableRow key={fila.id} data-state={fila.getIsSelected() ? 'selected' : undefined} className={claseFila?.(fila.original)}>
                {seleccion && (
                  <TableCell>
                    <Checkbox
                      aria-label={`Seleccionar ${seleccion.etiquetaFila(fila.original)}`}
                      checked={fila.getIsSelected()}
                      onCheckedChange={(marcada) => fila.toggleSelected(marcada === true)}
                    />
                  </TableCell>
                )}
                {fila.getAllCells().map((celda) => (
                  <TableCell key={celda.id} className="whitespace-normal">
                    <tabla.FlexRender cell={celda} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p aria-live="polite">
          {textoConteo(datos.length, totalFiltrado, unidad, hayBusqueda || hayFiltro)} · Página {pageIndex + 1} de {paginas}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => tabla.previousPage()} disabled={!tabla.getCanPreviousPage()}>
            Anterior
          </Button>
          <Button variant="outline" size="sm" onClick={() => tabla.nextPage()} disabled={!tabla.getCanNextPage()}>
            Siguiente
          </Button>
        </div>
      </div>
    </div>
  )
}
