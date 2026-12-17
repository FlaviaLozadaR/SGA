import { UserCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import type { Usuario } from '@/modelo'
import { QueDocumentosPasan, type DocumentoQuePasa } from './QueDocumentosPasan'
import { QuienesAtendieron } from './QuienesAtendieron'
import { SelectoresDeCaja } from './SelectoresDeCaja'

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
  /** En lo físico, el destino pide su caja y su contenedor: las cajas de la gerencia entre las que se elige. */
  cajasDelDestino?: readonly { numero: string; contenedores: readonly string[] }[]
  /** Lo último anotado en la solicitud: queda elegido de entrada. */
  cajaInicial?: { caja: string; contenedor: string } | undefined
  /** Al terminar Control de Calidad: entre quiénes se marca quién atendió la solicitud. */
  atendieron?: { supervisores: readonly Usuario[]; inicial: readonly string[] }
  /** Para pasar al Archivo: los documentos pendientes, por si pasan solo algunos. */
  documentos?: readonly DocumentoQuePasa[] | undefined
  textoDelBoton: string
  alConfirmar: (responsableId: string, destinoId: string, caja?: { caja: string; contenedor: string }, atendieronIds?: string[], documentoIds?: string[]) => Promise<void>
  alCerrar: () => void
}

/**
 * Ventana para pasar a la etapa siguiente eligiendo quién la hace. El responsable es obligatorio; queda registrado en el historial.
 * Sirve para cada paso del flujo (Calidad, Digitalización, Archivo): solo cambian los textos.
 */
export function DialogoEnviarAEtapa({ titulo, asunto, indicacion, etiqueta, opciones, inicial = '', notaDeLaEleccion, cajasDelDestino, cajaInicial, atendieron, documentos, textoDelBoton, alConfirmar, alCerrar }: Props) {
  const [elegido, setElegido] = useState(inicial)
  const [intentado, setIntentado] = useState(false)
  const [algunos, setAlgunos] = useState<string[] | null>(null)
  const [quienes, setQuienes] = useState<string[]>(() => [...(atendieron?.inicial ?? [])])
  const faltaQuien = intentado && Boolean(atendieron) && quienes.length === 0
  // Empieza en lo último anotado en la solicitud; se puede cambiar.
  const [elegida, setElegida] = useState<{ caja: string; contenedor: string } | null>(null)
  const caja = elegida?.caja ?? cajaInicial?.caja ?? ''
  const contenedor = elegida?.contenedor ?? cajaInicial?.contenedor ?? ''
  const [enviando, setEnviando] = useState(false)
  const falta = intentado && elegido === ''

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (elegido === '' || (cajasDelDestino && (caja === '' || contenedor === '')) || (atendieron && quienes.length === 0) || algunos?.length === 0 || enviando) return
    setEnviando(true)
    try {
      await alConfirmar(elegido, '', cajasDelDestino ? { caja, contenedor } : undefined, atendieron ? quienes : undefined, algunos ?? undefined)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <form onSubmit={confirmar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription className="sr-only">{indicacion}</DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{asunto}</p>
            <p className="mt-1 text-xs text-muted-foreground">{indicacion}</p>
          </div>

          {documentos && documentos.length > 1 && <QueDocumentosPasan documentos={documentos} elegidos={algunos} alCambiar={setAlgunos} intentado={intentado} />}

          {atendieron && <QuienesAtendieron supervisores={atendieron.supervisores} elegidos={quienes} alCambiar={setQuienes} falta={faltaQuien} />}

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

          {cajasDelDestino && (
            <SelectoresDeCaja
              idCaja="enviar-caja"
              idContenedor="enviar-contenedor"
              etiquetaCaja="Caja"
              opciones={cajasDelDestino}
              caja={caja}
              contenedor={contenedor}
              alCambiar={(nuevaCaja, nuevoContenedor) => setElegida({ caja: nuevaCaja, contenedor: nuevoContenedor })}
              intentado={intentado}
              ultima={cajaInicial}
            />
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
