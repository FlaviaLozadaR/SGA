import { UserCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

export interface OpcionDeResponsable {
  id: string
  /** Lo que se lee en la lista, por ejemplo «Hever Ortiz Padilla (Auxiliar)». */
  texto: string
}

interface Props {
  /** «Enviar a Control de Calidad», «Enviar a Digitalización»… */
  titulo: string
  /** Lo que se está enviando: el título del documento o la descripción de la solicitud. */
  asunto: string
  /** Qué se le pide elegir, por ejemplo «Seleccione el usuario con rol Supervisor que realizará la revisión en Control de Calidad.» */
  indicacion: string
  etiqueta: string
  opciones: readonly OpcionDeResponsable[]
  /** Quien aparece elegido al abrir, si alguno. */
  inicial?: string
  /** Por qué aparece elegido ese, por ejemplo «Preseleccionado automáticamente por haber realizado la etapa de Producción.» */
  notaDeLaEleccion?: string
  /** Un segundo dato obligatorio, por ejemplo el destino del archivo. */
  destino?: { etiqueta: string; opciones: readonly OpcionDeResponsable[] }
  textoDelBoton: string
  alConfirmar: (responsableId: string, destinoId: string) => Promise<void>
  alCerrar: () => void
}

/**
 * Ventana para pasar a la etapa siguiente eligiendo quién la hace. El responsable es obligatorio; queda registrado en el historial.
 * Sirve para cada paso del flujo (Calidad, Digitalización, Archivo): solo cambian los textos.
 */
export function DialogoEnviarAEtapa({ titulo, asunto, indicacion, etiqueta, opciones, inicial = '', notaDeLaEleccion, destino, textoDelBoton, alConfirmar, alCerrar }: Props) {
  const [elegido, setElegido] = useState(inicial)
  const [destinoElegido, setDestinoElegido] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const falta = intentado && elegido === ''
  const faltaDestino = intentado && Boolean(destino) && destinoElegido === ''

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (elegido === '' || (destino && destinoElegido === '') || enviando) return
    setEnviando(true)
    try {
      await alConfirmar(elegido, destinoElegido)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={confirmar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription className="sr-only">{indicacion}</DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{asunto}</p>
            <p className="mt-1 text-xs text-muted-foreground">{indicacion}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="enviar-responsable" className="flex items-center gap-1.5">
              <UserCheck className="size-4 text-primary" aria-hidden />
              {etiqueta} <span className="text-destructive">*</span>
            </Label>
            <select
              id="enviar-responsable"
              className={`h-10 w-full rounded-md border bg-background px-3 text-sm ${falta ? 'border-destructive' : ''}`}
              value={elegido}
              onChange={(e) => setElegido(e.target.value)}
              aria-invalid={falta ? true : undefined}
            >
              <option value="">Seleccionar…</option>
              {opciones.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.texto}
                </option>
              ))}
            </select>
            {falta && <p className="text-xs text-destructive">Elige a quién se la envías.</p>}
            {notaDeLaEleccion && elegido === inicial && inicial !== '' && <p className="text-xs text-emerald-700">{notaDeLaEleccion}</p>}
          </div>

          {destino && (
            <div className="space-y-1.5">
              <Label htmlFor="enviar-destino">
                {destino.etiqueta} <span className="text-destructive">*</span>
              </Label>
              <select
                id="enviar-destino"
                className={`h-10 w-full rounded-md border bg-background px-3 text-sm ${faltaDestino ? 'border-destructive' : ''}`}
                value={destinoElegido}
                onChange={(e) => setDestinoElegido(e.target.value)}
                aria-invalid={faltaDestino ? true : undefined}
              >
                <option value="">Seleccionar…</option>
                {destino.opciones.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.texto}
                  </option>
                ))}
              </select>
              {faltaDestino && <p className="text-xs text-destructive">Elige el destino.</p>}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? 'Enviando…' : textoDelBoton}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
