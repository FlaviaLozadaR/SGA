import { Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatearFechaHora } from '@/lib/fechas'
import { puedeEnCajas, type Caja } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

/** La marca de «caja cerrada», con quién la cerró y cuándo al pasar el cursor. */
export function MarcaCerrada({ caja }: { caja: Caja }) {
  const { usuarios } = useDatosComunes()
  if (!caja.cierre) return null
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-900"
      title={`Cerrada por ${usuarios.find((u) => u.id === caja.cierre!.porId)?.nombre ?? caja.cierre.porId} el ${formatearFechaHora(caja.cierre.fecha)}`}
    >
      <Lock className="size-3" aria-hidden />
      Cerrada
    </span>
  )
}

/** El candado de la caja: abierto o cerrado según esté. Se cierra la que ya está llena y se puede reabrir. */
export function BotonCierre({ caja, alCambiar, tamano = 'sm' }: { caja: Caja; alCambiar: () => void; tamano?: 'sm' | 'icon-sm' }) {
  const actor = useActor()
  const [guardando, setGuardando] = useState(false)
  if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) return null
  const cerrada = Boolean(caja.cierre) || caja.estado === 'cerrada'
  // Una abierta en custodia externa no se cierra desde aquí.
  const fija = !cerrada && caja.proceso === 'CE'
  const texto = cerrada ? 'Reabrir caja' : 'Cerrar caja'
  const Icono = cerrada ? Lock : LockOpen

  async function cambiar() {
    setGuardando(true)
    try {
      if (cerrada) await servicios.cajas.reabrir(caja.id, actor)
      else await servicios.cajas.marcarCerrada(caja.id, actor)
      toast.success(cerrada ? `Caja ${caja.numero} reabierta.` : `Caja ${caja.numero} cerrada.`)
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar la caja.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Button type="button" variant="outline" size={tamano} disabled={guardando || fija} title={fija ? 'Está en custodia externa: no se cierra.' : cerrada ? 'Cerrada · pulsa para reabrirla' : 'Abierta · pulsa para cerrarla'} aria-label={`${texto} ${caja.numero}`} onClick={() => void cambiar()}>
      <Icono aria-hidden />
      {tamano === 'sm' && texto}
    </Button>
  )
}
