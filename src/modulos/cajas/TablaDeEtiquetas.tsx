import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Checkbox } from '@/components/ui/checkbox'
import { formatearFecha } from '@/lib/fechas'

export interface FilaDeEtiqueta {
  id: string
  /** Cómo se nombra la fila para quien usa lector de pantalla. */
  nombre: string
  celdas: ReactNode[]
  /** Lo que se despliega debajo de la fila. */
  detalle?: ReactNode
}

interface Props {
  etiqueta: string
  columnas: { titulo: string; ancho: string }[]
  filas: FilaDeEtiqueta[]
  /** Lo que se está buscando o filtrando: al cambiar se vuelve a la primera página. */
  filtro: string
  marcadas: ReadonlySet<string>
  alMarcar: (ids: string[], marcar: boolean) => void
  abiertas?: ReadonlySet<string>
  alDesplegar?: (id: string, abrir: boolean) => void
  vacio: string
}

/** La lista para elegir qué imprimir, con el mismo aspecto que la de documentos: casillas, «Seleccionar visibles» y páginas. */
export function TablaDeEtiquetas({ etiqueta, columnas, filas, filtro, marcadas, alMarcar, abiertas, alDesplegar, vacio }: Props) {
  const paginas = usePaginas(filas, filtro)
  const desplegable = alDesplegar !== undefined

  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b px-3 py-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Checkbox
            aria-label="Seleccionar visibles"
            checked={filas.length > 0 && filas.every((f) => marcadas.has(f.id))}
            onCheckedChange={(valor) => alMarcar(filas.map((f) => f.id), valor === true)}
          />
          Seleccionar visibles
        </label>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {marcadas.size} seleccionado(s)
        </span>
      </div>
      {filas.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">{vacio}</p>
      ) : (
        <>
          <div className="max-h-[calc(100vh-22rem)] min-h-72 overflow-auto">
            <table className="w-full table-fixed text-left text-sm" aria-label={etiqueta}>
              <thead className="sticky top-0 z-20 border-b bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 bg-muted px-3 py-2">
                    <span className="sr-only">Seleccionar</span>
                  </th>
                  {desplegable && (
                    <th className="w-8 bg-muted py-2">
                      <span className="sr-only">Desplegar</span>
                    </th>
                  )}
                  {columnas.map((c) => (
                    <th key={c.titulo} className={`${c.ancho} bg-muted px-2 py-2`}>
                      {c.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginas.filas.map((fila) => {
                  const marcada = marcadas.has(fila.id)
                  const abierta = abiertas?.has(fila.id) ?? false
                  return (
                    <Fragment key={fila.id}>
                      <tr className={`cursor-pointer border-t align-top hover:bg-muted/40 ${marcada ? 'bg-primary/5' : ''}`} onClick={() => alMarcar([fila.id], !marcada)}>
                        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                          <Checkbox aria-label={`Seleccionar ${fila.nombre}`} checked={marcada} onCheckedChange={(valor) => alMarcar([fila.id], valor === true)} />
                        </td>
                        {desplegable && (
                          <td className="py-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              aria-expanded={abierta}
                              aria-label={`${abierta ? 'Ocultar' : 'Ver'} lo que tiene ${fila.nombre}`}
                              onClick={() => alDesplegar(fila.id, !abierta)}
                              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              {abierta ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                            </button>
                          </td>
                        )}
                        {fila.celdas.map((celda, i) => (
                          <td key={columnas[i]?.titulo ?? i} className="px-2 py-2 text-xs break-words">
                            {celda}
                          </td>
                        ))}
                      </tr>
                      {abierta && (
                        <tr>
                          <td colSpan={columnas.length + 2} className="px-3 pt-1 pb-3">
                            {fila.detalle}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Paginacion {...paginas} />
        </>
      )}
    </>
  )
}

/** «Sin imprimir» o la fecha en que se imprimió por última vez. */
export function EstadoDeImpresion({ fecha }: { fecha: string | null }) {
  return fecha ? (
    <span className="inline-flex items-center gap-1.5 font-medium text-primary">
      <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
      Impresa {formatearFecha(fecha.slice(0, 10))}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
      <span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
      Sin imprimir
    </span>
  )
}
