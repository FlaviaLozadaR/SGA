import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { formatearFecha } from '@/lib/fechas'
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

interface Props {
  resumen: Record<GrupoDeEtiquetas, EstadoDeGrupo>
  seleccion: SeleccionDeEtiquetas
  alCambiar: (seleccion: SeleccionDeEtiquetas) => void
  /** Lo que se imprimiría con esta selección, para decirlo en una línea. */
  aImprimir: EtiquetasDeLaSolicitud
}

/**
 * Qué imprimir de una solicitud: documentos, cocidos y cajas, cada grupo con cuántos hay y cuántos faltan por imprimir. Por omisión
 * se marca solo lo que falta. Lo usan el detalle de la solicitud y la pantalla Etiqueta.
 */
export function PanelDeSeleccionDeEtiquetas({ resumen, seleccion, alCambiar, aImprimir }: Props) {
  return (
    <div className="space-y-3 rounded-md border p-3" role="group" aria-label="Qué imprimir">
      <p className="text-sm font-medium">Qué imprimir</p>
      {GRUPOS_DE_ETIQUETAS.map((grupo) => {
        const { total, sinImprimir, ultima } = resumen[grupo]
        return (
          <label key={grupo} className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={seleccion.grupos.includes(grupo)}
              disabled={total === 0}
              onCheckedChange={(v) =>
                alCambiar({ ...seleccion, grupos: GRUPOS_DE_ETIQUETAS.filter((g) => (g === grupo ? v === true : seleccion.grupos.includes(g))) })
              }
              className="mt-0.5"
            />
            <span>
              {NOMBRES_DE_GRUPO[grupo]} ({total})
              <span className="block text-xs text-muted-foreground">
                {total === 0
                  ? 'Esta solicitud no tiene.'
                  : sinImprimir === 0
                    ? `Todo impreso${ultima ? ` (el ${formatearFecha(ultima.slice(0, 10))})` : ''}`
                    : `${sinImprimir} sin imprimir de ${total}`}
              </span>
            </span>
          </label>
        )
      })}
      <label className="flex items-start gap-2 border-t pt-3 text-sm">
        <Checkbox checked={seleccion.soloFaltan} onCheckedChange={(v) => alCambiar({ ...seleccion, soloFaltan: v === true })} className="mt-0.5" />
        <span>
          Solo lo que falta imprimir
          <span className="block text-xs text-muted-foreground">Si lo desmarcas, se imprime todo lo marcado aunque ya se haya impreso.</span>
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => alCambiar(seleccionDeTodo())}>
          Todo
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => alCambiar(seleccionPorOmision(resumen))}>
          Solo lo que falta
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Se imprimirán {aImprimir.documentos.length} documento(s), {aImprimir.cocidos.length} cocido(s) y {aImprimir.cajas.length} caja(s).
      </p>
      {(resumen.cocidos.total > 1 || resumen.cajas.total > 1) && (
        <p className="text-xs text-amber-900">
          Esta solicitud usa {resumen.cajas.total} {resumen.cajas.total === 1 ? 'caja' : 'cajas'} y {resumen.cocidos.total}{' '}
          {resumen.cocidos.total === 1 ? 'cocido' : 'cocidos'}; normalmente es una caja y un cocido.
        </p>
      )}
    </div>
  )
}
