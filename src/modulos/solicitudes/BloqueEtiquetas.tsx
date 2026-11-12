import { Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useConsulta } from '@/hooks/useConsulta'
import type { Documento, Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { destinoEtiquetasDeSolicitud } from '../documentos/etiquetas'
import {
  etiquetasAImprimir,
  etiquetasDeLosDocumentos,
  impresionesDe,
  resumirEtiquetas,
  seleccionPorOmision,
  totalDeEtiquetas,
  type SeleccionDeEtiquetas,
} from '../documentos/etiquetasDeSolicitud'
import { PanelDeSeleccionDeEtiquetas as PanelDeSeleccion } from '../documentos/SeleccionDeEtiquetas'

interface Props {
  solicitud: Pick<Solicitud, 'id' | 'codigoGenerico'>
  documentos: readonly Documento[]
}

/**
 * Las etiquetas de la solicitud: sus documentos, el cocido y la caja (normalmente uno solo de cada uno para todos). Dice cuántos
 * faltan por imprimir y abre la pantalla Etiqueta ya con lo marcado. Por omisión se marca solo lo que nunca se imprimió.
 */
export function BloqueEtiquetas({ solicitud, documentos }: Props) {
  const [elegida, setElegida] = useState<SeleccionDeEtiquetas | null>(null)
  const registros = useConsulta(() => listarTodo(servicios.contenedores), `bloque-etiquetas-cocidos:${solicitud.id}`)
  const impresiones = useConsulta(
    async () => impresionesDe(await listarTodo(servicios.historial, { filtros: { accion: 'Imprimió etiqueta' } })),
    `bloque-etiquetas-impresiones:${solicitud.id}`,
  )
  const todas = useMemo(() => etiquetasDeLosDocumentos(documentos), [documentos])
  const resumen = useMemo(
    () => resumirEtiquetas(todas, registros.datos ?? [], impresiones.datos ?? new Map()),
    [todas, registros.datos, impresiones.datos],
  )
  const seleccion = elegida ?? seleccionPorOmision(resumen)
  const aImprimir = useMemo(
    () => etiquetasAImprimir(todas, seleccion, registros.datos ?? [], impresiones.datos ?? new Map()),
    [todas, seleccion, registros.datos, impresiones.datos],
  )
  const cargando = !registros.datos || !impresiones.datos

  return (
    <section aria-labelledby="etiquetas-de-la-solicitud" className="max-w-xl space-y-3">
      <div>
        <h3 id="etiquetas-de-la-solicitud" className="text-sm font-semibold">
          Etiquetas de la solicitud
        </h3>
        <p className="text-xs text-muted-foreground">Los documentos, el cocido y la caja de esta solicitud. Se abren en la pantalla Etiqueta, listos para imprimir.</p>
      </div>
      {cargando ? (
        <p className="text-sm text-muted-foreground" role="status">
          Revisando qué etiquetas ya se imprimieron…
        </p>
      ) : (
        <>
          <PanelDeSeleccion resumen={resumen} seleccion={seleccion} alCambiar={setElegida} aImprimir={aImprimir} />
          <div className="flex justify-end">
            {totalDeEtiquetas(aImprimir) > 0 ? (
              <Button asChild>
                <Link to={rutaDe(destinoEtiquetasDeSolicitud(solicitud.codigoGenerico, seleccion))}>
                  <Printer aria-hidden />
                  Imprimir lo seleccionado
                </Link>
              </Button>
            ) : (
              <Button disabled title="No hay nada marcado para imprimir.">
                <Printer aria-hidden />
                Imprimir lo seleccionado
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
