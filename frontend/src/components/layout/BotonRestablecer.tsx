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

/** Vuelve a los datos iniciales (sin solicitudes ni documentos). Solo existe en el mockup. */
export function BotonRestablecer() {
  const [abierto, setAbierto] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function restablecer() {
    setEnviando(true)
    await servicios.restablecerDatos()
    try {
      sessionStorage.setItem(CLAVE_AVISO, 'Se restablecieron los datos.')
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
        aria-label="Restablecer datos"
        title="Restablecer datos"
        onClick={() => setAbierto(true)}
      >
        <RotateCcw aria-hidden />
        <span className="hidden xl:inline">Restablecer datos</span>
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Restablecer los datos?</DialogTitle>
            <DialogDescription>
              Se perderán las solicitudes, los documentos y los cambios hechos en este navegador. Queda solo la configuración inicial (personas, roles, gerencias y tipos documentales).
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
