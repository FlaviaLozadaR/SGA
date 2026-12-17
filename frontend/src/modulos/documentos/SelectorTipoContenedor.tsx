import { ListPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import type { PropsControl } from '@/components/comunes/Campo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { servicios } from '@/servicios'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { estaEnLaLista, leerLaLista, OPCION_OTRO, problemaDeLaListaDeContenedores, textoDeLaLista } from '@/modelo/reglas/tiposContenedor'

/** El valor interno de «Otro…» en el selector. No puede chocar con un tipo real. */
const VALOR_OTRO = '__otro__'

interface Props {
  /** Los tipos de la lista. */
  opciones: readonly string[]
  valor: string
  alCambiar: (valor: string) => void
  /** Atributos de accesibilidad que da `Campo` (id, aria-invalid, aria-describedby). */
  controlCampo: PropsControl
}

/**
 * El selector del tipo de contenedor: la lista, «Otro…» para escribir un tipo nuevo y, al lado, el icono para editar la lista.
 * Un tipo que ya no está en la lista (por ejemplo «Carpeta» en un documento viejo) se sigue mostrando mientras ese documento lo use.
 */
export function SelectorTipoContenedor({ opciones, valor, alCambiar, controlCampo }: Props) {
  const [escribiendo, setEscribiendo] = useState(false)
  const [editando, setEditando] = useState(false)
  // Si lo que se escribe ya está en la lista (porque se agregó al guardar), se vuelve al selector normal.
  const modoOtro = escribiendo && !estaEnLaLista(opciones, valor)
  const fueraDeLaLista = valor.trim() !== '' && !modoOtro && !estaEnLaLista(opciones, valor)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Select
          value={modoOtro ? VALOR_OTRO : valor}
          onValueChange={(elegido) => {
            if (elegido === VALOR_OTRO) {
              setEscribiendo(true)
              alCambiar('')
            } else {
              setEscribiendo(false)
              alCambiar(elegido)
            }
          }}
        >
          <SelectTrigger className="w-full" {...controlCampo} data-clave="tipoContenedor">
            <SelectValue placeholder="Elige un tipo" />
          </SelectTrigger>
          <SelectContent>
            {opciones.map((tipo) => (
              <SelectItem key={tipo} value={tipo}>
                {tipo}
              </SelectItem>
            ))}
            {fueraDeLaLista && <SelectItem value={valor}>{valor} (ya no está en la lista)</SelectItem>}
            <SelectItem value={VALOR_OTRO}>{OPCION_OTRO}</SelectItem>
          </SelectContent>
        </Select>
        <Button type="button" size="icon" variant="outline" aria-label="Editar lista de tipos de contenedor" title="Editar lista" onClick={() => setEditando(true)}>
          <ListPlus aria-hidden />
        </Button>
      </div>

      {modoOtro && (
        <div className="space-y-1.5">
          <Label htmlFor="tipo-contenedor-nuevo" className="text-xs font-normal text-muted-foreground">
            Nombre del tipo de contenedor
          </Label>
          <Input
            id="tipo-contenedor-nuevo"
            autoComplete="off"
            maxLength={30}
            placeholder="Ej.: Archivador"
            value={valor}
            onChange={(e) => alCambiar(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Al guardar el documento, este nombre se agrega a la lista para los próximos.</p>
        </div>
      )}

      {editando && <DialogoLista opciones={opciones} alCerrar={() => setEditando(false)} />}
    </div>
  )
}

function DialogoLista({ opciones, alCerrar }: { opciones: readonly string[]; alCerrar: () => void }) {
  const actor = useActor()
  const recargar = useRecargarDatosComunes()
  const [texto, setTexto] = useState(textoDeLaLista(opciones))
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = problemaDeLaListaDeContenedores(leerLaLista(texto))

  async function enviar(evento: FormEvent) {
    // Esta ventana está dentro del formulario del documento: que su envío no lo guarde también.
    evento.preventDefault()
    evento.stopPropagation()
    setIntentado(true)
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.tiposContenedor.reemplazar(texto, actor)
      toast.success('Lista de tipos de contenedor actualizada.')
      recargar()
      alCerrar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <form onSubmit={(evento) => void enviar(evento)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Modifique los valores de la lista</DialogTitle>
            <DialogDescription>
              Tipos de contenedor. Separa los valores con punto y coma. «Cosido» no se puede quitar. Los documentos ya guardados no cambian: si quitas o
              renombras un valor, los que lo usan lo siguen mostrando.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="editar-lista-contenedores">Valores</Label>
            <Textarea id="editar-lista-contenedores" rows={4} value={texto} aria-invalid={intentado && !!problema} onChange={(e) => setTexto(e.target.value)} />
            {intentado && problema && <p className="text-sm text-destructive">{problema}</p>}
          </div>
          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
