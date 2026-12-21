import { DialogoCaja } from '@/modulos/cajas/DialogoCaja'
import type { Caja } from '@/modelo'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

/** «+ Nueva caja» desde la lista de cajas de «Nuevo documento»: la misma ventana que usa la pantalla Cajas. */
export function DialogoDeCajaNueva({ gerenciaId, alCerrar, alCrear }: { gerenciaId: string | null; alCerrar: () => void; alCrear: (caja: Caja) => void }) {
  const actor = useActor()
  const { configuracion } = useDatosComunes()
  return (
    <DialogoCaja
      caja={null}
      conDocumentos={false}
      actor={actor}
      hoy={configuracion.fechaReferencia}
      gerenciaInicial={gerenciaId}
      alCerrar={alCerrar}
      alTerminar={(creada) => {
        if (creada) alCrear(creada)
      }}
    />
  )
}
