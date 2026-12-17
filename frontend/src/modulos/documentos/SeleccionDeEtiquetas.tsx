import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { EstadoDeImpresion } from '../cajas/TablaDeEtiquetas'
import {
  GRUPOS_DE_ETIQUETAS,
  NOMBRES_DE_GRUPO,
  seleccionDeTodo,
  seleccionPorOmision,
  type EstadoDeGrupo,
  type EtiquetasDeLaSolicitud,
  type GrupoDeEtiquetas,
  type SeleccionDeEtiquetas,
} from './etiquetasDeSolicitud'

export interface RenglonDeEtiqueta {
  id: string
  codigo: string
  titulo: string
  /** Fecha de la última impresión, o `null`. */
  impresa: string | null
}

interface Props {
  resumen: Record<GrupoDeEtiquetas, EstadoDeGrupo>
  seleccion: SeleccionDeEtiquetas
  alCambiar: (seleccion: SeleccionDeEtiquetas) => void
  /** Lo que se imprimiría con esta selección, para decirlo en una línea. */
  aImprimir: EtiquetasDeLaSolicitud
  /** Todo lo que tiene la solicitud, grupo por grupo. */
  renglones: Record<GrupoDeEtiquetas, RenglonDeEtiqueta[]>
}

/**
 * Lo que tiene una solicitud: documentos, cosidos y cajas. La casilla de cada grupo dice si se imprime y la flecha lo despliega o
 * lo resume, porque pueden ser muchos. Por omisión se marca solo lo que falta.
 */
export function PanelDeSeleccionDeEtiquetas({ resumen, seleccion, alCambiar, aImprimir, renglones }: Props) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<GrupoDeEtiquetas>>(() => new Set(['documentos']))
  const desplegar = (grupo: GrupoDeEtiquetas) => {
    const siguiente = new Set(abiertos)
    if (siguiente.has(grupo)) siguiente.delete(grupo)
    else siguiente.add(grupo)
    setAbiertos(siguiente)
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card" role="group" aria-label="Qué imprimir">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-3 py-1.5">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Se imprimirán <strong className="text-foreground">{aImprimir.documentos.length}</strong> documento(s),{' '}
          <strong className="text-foreground">{aImprimir.cosidos.length}</strong> cosido(s) y <strong className="text-foreground">{aImprimir.cajas.length}</strong> caja(s).
        </p>
        <span className="flex gap-1">
          <Button type="button" variant="outline" size="xs" onClick={() => alCambiar(seleccionDeTodo())}>
            Todo
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={() => alCambiar(seleccionPorOmision(resumen))}>
            Solo lo que falta
          </Button>
        </span>
      </div>
      {GRUPOS_DE_ETIQUETAS.map((grupo) => {
        const { total, sinImprimir } = resumen[grupo]
        const abierto = abiertos.has(grupo) && total > 0
        return (
          <div key={grupo} className="border-t">
            <div className="flex items-center gap-2 px-3 py-1.5">
              <Checkbox
                aria-label={`Imprimir ${NOMBRES_DE_GRUPO[grupo].toLowerCase()}`}
                checked={seleccion.grupos.includes(grupo)}
                disabled={total === 0}
                onCheckedChange={(v) =>
                  alCambiar({
                    ...seleccion,
                    grupos: GRUPOS_DE_ETIQUETAS.filter((g) => (g === grupo ? v === true : seleccion.grupos.includes(g))),
                    // Marcar algo que ya está impreso es pedir imprimirlo otra vez: se deja de limitar a lo que falta.
                    soloFaltan: v === true && sinImprimir === 0 && total > 0 ? false : seleccion.soloFaltan,
                  })
                }
              />
              <button type="button" aria-expanded={abierto} disabled={total === 0} onClick={() => desplegar(grupo)} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left">
                <span className="text-xs font-semibold">
                  {NOMBRES_DE_GRUPO[grupo]} ({total})
                  <span className="ml-2 font-normal text-muted-foreground">{total === 0 ? 'No tiene' : sinImprimir === 0 ? 'Todo impreso' : `${sinImprimir} sin imprimir`}</span>
                </span>
                {total > 0 && (abierto ? <ChevronUp className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />)}
              </button>
            </div>
            {abierto && (
              <ul className="divide-y border-t bg-muted/20">
                {renglones[grupo].map((r) => (
                  <li key={r.id} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 py-1.5 pr-3 pl-9 text-xs">
                    <span className="font-mono font-semibold text-primary">{r.codigo}</span>
                    <span className="truncate" title={r.titulo}>
                      {r.titulo}
                    </span>
                    <EstadoDeImpresion fecha={r.impresa} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}
