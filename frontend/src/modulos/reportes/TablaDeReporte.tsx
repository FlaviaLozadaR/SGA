import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, FileSpreadsheet, Printer, Search, Sigma, SlidersHorizontal, Table2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { normalizarTexto } from '@/lib/texto'
import { formatearEntero } from '@/lib/numeros'
import { COLUMNA_POR_ID, ordenarFilas, textoDeCelda, totalDeFolios, type Columna, type ColumnaId, type Disposicion, type FilaDeReporte } from './reporte'

interface Props {
  filas: FilaDeReporte[]
  totalDeLaBase: number
  disposiciones: Disposicion[]
  disposicion: Disposicion
  alElegirDisposicion: (id: string) => void
  alModificarDisposicion: () => void
  alVolver: () => void
  alExportar: (filas: FilaDeReporte[]) => void
}

/** Segunda pantalla de Reportes: la tabla con las columnas de la disposición elegida. */
export function TablaDeReporte({ filas, totalDeLaBase, disposiciones, disposicion, alElegirDisposicion, alModificarDisposicion, alVolver, alExportar }: Props) {
  const [filtroRapido, setFiltroRapido] = useState('')
  const [orden, setOrden] = useState<{ columna: ColumnaId; sentido: 'asc' | 'desc' }>(disposicion.orden ?? { columna: 'documentCode', sentido: 'asc' })
  const [porPagina, setPorPagina] = useState(50)
  const [pagina, setPagina] = useState(1)
  // Si se cambia de disposición, se usa el orden con que se guardó.
  const [ultima, setUltima] = useState(disposicion)
  if (ultima !== disposicion) {
    setUltima(disposicion)
    if (disposicion.orden) setOrden(disposicion.orden)
  }

  const columnas = useMemo(() => disposicion.columnas.map((id) => COLUMNA_POR_ID.get(id)).filter((c): c is Columna => Boolean(c)), [disposicion.columnas])

  const visibles = useMemo(() => {
    const t = normalizarTexto(filtroRapido.trim())
    const base = t ? filas.filter((f) => normalizarTexto(Object.values(f).join(' ')).includes(t)) : filas
    return ordenarFilas(base, orden.columna, orden.sentido)
  }, [filas, filtroRapido, orden])

  const totalDePaginas = porPagina === -1 ? 1 : Math.max(1, Math.ceil(visibles.length / porPagina))
  const paginaActual = Math.min(pagina, totalDePaginas)
  const deEstaPagina = porPagina === -1 ? visibles : visibles.slice((paginaActual - 1) * porPagina, paginaActual * porPagina)
  const folios = totalDeFolios(visibles)
  const primero = deEstaPagina.length === 0 ? 0 : porPagina === -1 ? 1 : (paginaActual - 1) * porPagina + 1
  const ultimo = porPagina === -1 ? visibles.length : Math.min(paginaActual * porPagina, visibles.length)

  const ordenarPor = (columna: ColumnaId) => setOrden((o) => (o.columna === columna ? { columna, sentido: o.sentido === 'asc' ? 'desc' : 'asc' } : { columna, sentido: 'asc' }))

  return (
    <section className="overflow-hidden rounded-xl border bg-card print:border-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={alVolver} title="Volver a la pantalla de selección">
            <ArrowLeft className="size-4 text-primary" aria-hidden /> Criterios de selección
          </Button>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            Reporte de documentos
            <span className="rounded border bg-muted px-2 py-0.5 font-mono text-[11px] font-normal text-muted-foreground">{formatearEntero(visibles.length)} registros</span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-xs font-medium text-muted-foreground sm:inline">Layout:</span>
          <Select value={disposicion.id} onValueChange={alElegirDisposicion}>
            <SelectTrigger aria-label="Layout" className="h-8 w-56 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {disposiciones.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.nombre}
                  {d.porDefecto ? ' (por defecto)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" onClick={alModificarDisposicion} title="Elegir y ordenar las columnas del reporte">
            <SlidersHorizontal className="size-4" aria-hidden /> Modificar layout
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => alExportar(visibles)} title="Descargar los registros y las columnas activas para Excel (CSV)">
            <FileSpreadsheet className="size-4 text-primary" aria-hidden /> Exportar Excel
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          <Button type="button" variant={orden.sentido === 'asc' ? 'secondary' : 'outline'} size="icon-sm" aria-label="Orden ascendente" title="Orden ascendente" onClick={() => setOrden((o) => ({ ...o, sentido: 'asc' }))}>
            <ArrowUp className="size-4" aria-hidden />
          </Button>
          <Button type="button" variant={orden.sentido === 'desc' ? 'secondary' : 'outline'} size="icon-sm" aria-label="Orden descendente" title="Orden descendente" onClick={() => setOrden((o) => ({ ...o, sentido: 'desc' }))}>
            <ArrowDown className="size-4" aria-hidden />
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden />
          <Button type="button" variant="outline" size="icon-sm" aria-label="Imprimir" title="Imprimir / vista preliminar" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
          </Button>
          <span className="ml-2 inline-flex items-center gap-1 rounded border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            <Sigma className="size-3 text-primary" aria-hidden />
            {formatearEntero(visibles.length)} documentos{folios > 0 && ` · ${formatearEntero(folios)} folios`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute top-2 left-2.5 size-3.5 text-muted-foreground" aria-hidden />
            <Input
              value={filtroRapido}
              onChange={(e) => {
                setFiltroRapido(e.target.value)
                setPagina(1)
              }}
              aria-label="Filtro rápido en la tabla"
              placeholder="Filtro rápido en tabla…"
              className="h-7 w-48 pr-7 pl-8 text-xs sm:w-64"
            />
            {filtroRapido && (
              <button type="button" aria-label="Quitar el filtro rápido" onClick={() => setFiltroRapido('')} className="absolute top-2 right-2 text-muted-foreground hover:text-foreground">
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
          <Select
            value={String(porPagina)}
            onValueChange={(v) => {
              setPorPagina(Number(v))
              setPagina(1)
            }}
          >
            <SelectTrigger aria-label="Filas por página" className="h-7 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">25 / pág</SelectItem>
              <SelectItem value="50">50 / pág</SelectItem>
              <SelectItem value="100">100 / pág</SelectItem>
              <SelectItem value="-1">Ver todos</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="max-h-[68vh] min-h-[380px] overflow-auto print:max-h-none">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b-2 bg-muted font-semibold select-none">
            <tr>
              <th className="w-12 border-r px-3 py-2.5 text-center font-mono text-[10px] text-muted-foreground">N°</th>
              {columnas.map((c) => {
                const activa = orden.columna === c.id
                return (
                  <th key={c.id} style={{ minWidth: c.ancho }} className="group cursor-pointer border-r px-3 py-2.5 hover:bg-muted-foreground/10" onClick={() => ordenarPor(c.id)} title={`Ordenar por ${c.etiqueta}`} aria-sort={activa ? (orden.sentido === 'asc' ? 'ascending' : 'descending') : 'none'}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate">{c.encabezado}</span>
                      {activa ? orden.sentido === 'asc' ? <ArrowUp className="size-3 shrink-0 text-primary" aria-hidden /> : <ArrowDown className="size-3 shrink-0 text-primary" aria-hidden /> : <ArrowUpDown className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />}
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y">
            {deEstaPagina.map((fila, i) => (
              <tr key={fila.id} className="hover:bg-muted/40">
                <td className="border-r bg-muted/30 px-3 py-2 text-center font-mono text-[11px] text-muted-foreground">{porPagina === -1 ? i + 1 : (paginaActual - 1) * porPagina + i + 1}</td>
                {columnas.map((c) => {
                  const texto = textoDeCelda(c, fila)
                  return (
                    <td key={c.id} className={`border-r px-3 py-2 align-middle ${c.alinear === 'center' ? 'text-center' : c.alinear === 'right' ? 'text-right' : 'text-left'} ${c.codigo ? 'font-mono text-[11px]' : ''}`}>
                      <span title={texto} className={`block max-w-sm truncate ${c.color ? `font-medium ${c.color(fila[c.id])}` : ''}`}>
                        {texto}
                      </span>
                    </td>
                  )
                })}
              </tr>
            ))}
            {deEstaPagina.length === 0 && (
              <tr>
                <td colSpan={columnas.length + 1} className="py-12 text-center text-sm text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <Table2 className="size-8" aria-hidden />
                    <p className="font-medium text-foreground">No se encontraron registros con los criterios actuales.</p>
                    <button type="button" onClick={alVolver} className="text-xs font-medium text-primary hover:underline">
                      Modificar criterios de selección
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3 text-xs print:hidden">
        <p className="font-mono text-muted-foreground">
          Mostrando <strong className="text-foreground">{primero === 0 ? '0' : `${primero} - ${ultimo}`}</strong> de <strong className="text-foreground">{formatearEntero(visibles.length)}</strong> documentos (total de la base: {formatearEntero(totalDeLaBase)})
        </p>
        {porPagina !== -1 && totalDePaginas > 1 && (
          <div className="flex items-center gap-1">
            <Button type="button" variant="outline" size="sm" disabled={paginaActual === 1} onClick={() => setPagina(paginaActual - 1)}>
              Anterior
            </Button>
            <span className="px-2 font-mono">
              Página <strong>{paginaActual}</strong> de {totalDePaginas}
            </span>
            <Button type="button" variant="outline" size="sm" disabled={paginaActual === totalDePaginas} onClick={() => setPagina(paginaActual + 1)}>
              Siguiente
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
