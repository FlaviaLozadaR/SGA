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

/** Cerrar una caja que ya está llena, o reabrirla para seguir llenándola. */
export function BotonCierre({ caja, alCambiar, tamano = 'sm' }: { caja: Caja; alCambiar: () => void; tamano?: 'sm' | 'icon-sm' }) {
  const actor = useActor()
  const [guardando, setGuardando] = useState(false)
  // Las históricas y las que ya están en custodia externa no se tocan.
  if (!puedeEnCajas('modificar', actor.rol) || caja.estado === 'cerrada' || caja.proceso === 'CE') return null
  const cerrada = Boolean(caja.cierre)
  const texto = cerrada ? 'Reabrir caja' : 'Cerrar caja'
  const Icono = cerrada ? LockOpen : Lock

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
    <Button type="button" variant="outline" size={tamano} className="bg-white" disabled={guardando} title={texto} aria-label={`${texto} ${caja.numero}`} onClick={() => void cambiar()}>
      <Icono aria-hidden />
      {tamano === 'sm' && texto}
    </Button>
  )
}
