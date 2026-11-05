import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { servicios } from '@/servicios'

const CLAVE_AVISO = 'archivo-digital.aviso'

/** Lee, una sola vez, el aviso que dejó la acción antes de recargar la página. */
export function tomarAvisoPendiente(): string | null {
  try {
    const aviso = sessionStorage.getItem(CLAVE_AVISO)
    sessionStorage.removeItem(CLAVE_AVISO)
    return aviso
  } catch {
    return null
  }
}

/** Vuelve a los datos de ejemplo iniciales. Solo existe en el mockup. */
export function BotonRestablecer() {
  const [abierto, setAbierto] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function restablecer() {
    setEnviando(true)
    await servicios.restablecerDatos()
    try {
      sessionStorage.setItem(CLAVE_AVISO, 'Se restablecieron los datos de ejemplo.')
    } catch {
      // Sin aviso: la recarga igual muestra los datos iniciales.
    }
    // Recargar garantiza que ninguna pantalla conserve datos anteriores.
    window.location.assign('/')
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label="Restablecer datos de ejemplo"
        title="Restablecer datos de ejemplo"
        onClick={() => setAbierto(true)}
      >
        <RotateCcw aria-hidden />
        <span className="hidden xl:inline">Restablecer datos de ejemplo</span>
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Restablecer los datos de ejemplo?</DialogTitle>
            <DialogDescription>
              Se perderán las solicitudes creadas y los cambios hechos en este navegador. La demo vuelve a su estado inicial.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAbierto(false)}>
              Volver
            </Button>
            <Button variant="destructive" disabled={enviando} onClick={restablecer}>
              {enviando ? 'Restableciendo…' : 'Restablecer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
