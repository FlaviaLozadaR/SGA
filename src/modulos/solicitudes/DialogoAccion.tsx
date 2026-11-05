import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Campo } from '@/components/comunes/Campo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { requiereUbicacion, type AccionSolicitud, type Solicitud } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

export type AccionConDialogo = Extract<AccionSolicitud, 'recibir' | 'asignar' | 'cambiar_ubicacion' | 'cancelar'>

export interface PeticionAccion {
  accion: AccionConDialogo
  solicitudes: Solicitud[]
  /** El control desde el que se abrió: recibe el foco si se vuelve sin cambiar nada. */
  origen?: HTMLElement | null
}

interface Props {
  peticion: PeticionAccion
  alCerrar: () => void
  /** Se llama tras aplicar el cambio, para refrescar la pantalla. */
  alTerminar: () => void
}

function nombrar(solicitudes: readonly Solicitud[]): string {
  const [primera] = solicitudes
  return solicitudes.length === 1 && primera ? primera.codigoGenerico : `${solicitudes.length} solicitudes`
}

const TITULOS: Record<AccionConDialogo, string> = {
  recibir: 'Recibir',
  asignar: 'Asignar responsable de',
  cambiar_ubicacion: 'Cambiar el vagón de',
  cancelar: 'Cancelar',
}

const DESCRIPCIONES: Record<AccionConDialogo, string> = {
  recibir: 'Confirma que los documentos llegaron a Archivo Central e indica en qué vagón quedan.',
  asignar: 'Al asignarla, la solicitud pasa a la lista de la persona elegida en Producción.',
  cambiar_ubicacion: 'Indica el vagón donde están ahora los documentos.',
  cancelar: 'Esta acción no se puede deshacer. La solicitud queda registrada como cancelada, con su motivo.',
}

const ETIQUETAS_ENVIAR: Record<AccionConDialogo, string> = {
  recibir: 'Confirmar recepción',
  asignar: 'Asignar',
  cambiar_ubicacion: 'Cambiar vagón',
  cancelar: 'Cancelar solicitud',
}

/** Formulario breve de cada acción sobre una o varias solicitudes. */
export function DialogoAccion({ peticion, alCerrar, alTerminar }: Props) {
  const { accion, solicitudes, origen } = peticion
  const aplicado = useRef(false)
  const actor = useActor()
  const { usuarios, configuracion } = useDatosComunes()
  const [valor, setValor] = useState('')
  const [errorCampo, setErrorCampo] = useState<string>()
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null)
  const [enviando, setEnviando] = useState(false)

  const personasProduccion = usuarios.filter((u) => u.activo && u.roles.includes('produccion'))
  const nombre = nombrar(solicitudes)
  const pideVagon =
    accion === 'cambiar_ubicacion' || (accion === 'recibir' && solicitudes.some((s) => requiereUbicacion(s.formato)))

  function validar(): string | undefined {
    if (accion === 'asignar' && !valor) return 'Elige a la persona responsable.'
    if (pideVagon && !valor) return 'Elige el vagón.'
    if (accion === 'cancelar' && !valor.trim()) return 'Escribe el motivo de la cancelación.'
    return undefined
  }

  async function aplicar(): Promise<string> {
    const ids = solicitudes.map((s) => s.id)
    const varias = solicitudes.length > 1
    switch (accion) {
      case 'recibir':
        await servicios.solicitudes.recibir(ids, { ubicacionTemporal: valor || null }, actor)
        return `${nombre}: ${varias ? 'recibidas' : 'recibida'}${valor ? ` en ${valor}` : ''}. Ya se puede asignar.`
      case 'asignar': {
        await servicios.solicitudes.asignar(ids, valor, actor)
        const persona = usuarios.find((u) => u.id === valor)?.nombre
        return `${nombre}: ${varias ? 'asignadas' : 'asignada'} a ${persona}. Ya aparece en su lista de Producción.`
      }
      case 'cambiar_ubicacion':
        await servicios.solicitudes.cambiarUbicacion(ids, valor, actor)
        return `${nombre}: ubicación cambiada a ${valor}.`
      case 'cancelar':
        await servicios.solicitudes.cancelar(ids[0] as string, valor, actor)
        return `${nombre}: cancelada. El motivo quedó en el historial.`
    }
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    const problema = validar()
    setErrorCampo(problema)
    if (problema) return
    setEnviando(true)
    setErrorEnvio(null)
    try {
      toast.success(await aplicar())
      aplicado.current = true
      alTerminar()
      alCerrar()
    } catch (error) {
      setErrorEnvio(error)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent
        onCloseAutoFocus={(evento) => {
          // Tras aplicar el cambio, el control de origen puede quedar deshabilitado o desaparecer.
          evento.preventDefault()
          const destino = !aplicado.current && origen?.isConnected ? origen : document.querySelector<HTMLElement>('main h1')
          destino?.focus()
        }}
      >
        <form onSubmit={enviar} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>
              {TITULOS[accion]} {nombre}
            </DialogTitle>
            <DialogDescription>{DESCRIPCIONES[accion]}</DialogDescription>
          </DialogHeader>

          {accion === 'asignar' && (
            <Campo etiqueta="Persona de Producción" obligatorio error={errorCampo}>
              {(control) => (
                <Select value={valor} onValueChange={setValor}>
                  <SelectTrigger className="w-full" {...control}>
                    <SelectValue placeholder="Elige a una persona" />
                  </SelectTrigger>
                  <SelectContent>
                    {personasProduccion.map((persona) => (
                      <SelectItem key={persona.id} value={persona.id}>
                        {persona.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Campo>
          )}

          {pideVagon && (
            <Campo etiqueta="Vagón" obligatorio error={errorCampo}>
              {(control) => (
                <Select value={valor} onValueChange={setValor}>
                  <SelectTrigger className="w-full" {...control}>
                    <SelectValue placeholder="Elige un vagón" />
                  </SelectTrigger>
                  <SelectContent>
                    {configuracion.ubicacionesTemporales.map((ubicacion) => (
                      <SelectItem key={ubicacion} value={ubicacion}>
                        {ubicacion}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Campo>
          )}

          {accion === 'cancelar' && (
            <Campo etiqueta="Motivo de la cancelación" obligatorio error={errorCampo}>
              {(control) => <Textarea {...control} value={valor} rows={3} onChange={(e) => setValor(e.target.value)} />}
            </Campo>
          )}

          {errorEnvio !== null && <MensajeError error={errorEnvio} />}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Volver
            </Button>
            <Button type="submit" variant={accion === 'cancelar' ? 'destructive' : 'default'} disabled={enviando}>
              {enviando ? 'Guardando…' : ETIQUETAS_ENVIAR[accion]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
