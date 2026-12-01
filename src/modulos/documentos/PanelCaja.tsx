import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, useFormContext } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Campo } from '@/components/comunes/Campo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { GrupoOpciones } from '@/components/comunes/GrupoOpciones'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fechaLocalHoy } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import { puedeEnCajas, type Caja, type Usuario } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import type { ValoresFormulario } from './formulario'
import { SelectorTipoContenedor } from './SelectorTipoContenedor'

const OPCIONES_TIPO_CAJA = [
  { valor: 'temporal', etiqueta: 'Temporal' },
  { valor: 'definitiva', etiqueta: 'Definitiva' },
] as const

interface Props {
  gerenciaId: string
  cajas: readonly Caja[]
  usuarios: readonly Usuario[]
  /** Cuántos documentos hay ya en cada caja. */
  conteoPorCaja: ReadonlyMap<string, number>
  descripcionSugerida: string
  alCrearCaja: (caja: Caja) => void
}

const esquemaCaja = z.object({
  ubicacion: z.string().trim().min(1, 'Indica la ubicación de la caja.'),
})

type ValoresCaja = z.infer<typeof esquemaCaja>

/** Caja y contenedor del documento, en la misma pantalla del registro. */
export function PanelCaja({ gerenciaId, cajas, usuarios, conteoPorCaja, descripcionSugerida, alCrearCaja }: Props) {
  const { control, watch, setValue, formState } = useFormContext<ValoresFormulario>()
  const { configuracion } = useDatosComunes()
  const actor = useActor()
  const puedeCrear = puedeEnCajas('crear', actor.rol, actor.esReemplazo)
  const [creando, setCreando] = useState(false)
  const tipoCaja = watch('tipoCaja')
  const cajaElegida = watch('cajaId')

  // Solo cajas abiertas de esta gerencia, y la que ya tiene el documento aunque ya no esté abierta.
  const disponibles = cajas.filter((c) => c.gerenciaId === gerenciaId && c.tipo === tipoCaja && (c.estado === 'abierta' || c.id === cajaElegida))
  const nombreDe = (id: string | null) => usuarios.find((u) => u.id === id)?.nombre ?? 'Sin responsable'

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">Caja y contenedor</h2>
        </CardTitle>
        <p className="text-sm text-muted-foreground">Dónde se guarda el documento. Se define aquí mismo, sin pasos aparte.</p>
      </CardHeader>
      <CardContent className="space-y-5">
        <Campo etiqueta="Tipo de caja" obligatorio comoGrupo>
          {({ id }) => (
            <Controller
              control={control}
              name="tipoCaja"
              render={({ field }) => (
                <GrupoOpciones
                  aria-labelledby={id}
                  opciones={OPCIONES_TIPO_CAJA}
                  valor={field.value}
                  alCambiar={(valor) => {
                    field.onChange(valor)
                    // Una caja de otro tipo ya no sirve: se vuelve a elegir.
                    const actual = cajas.find((c) => c.id === cajaElegida)
                    if (actual && actual.tipo !== valor) setValue('cajaId', '')
                  }}
                  className="flex flex-wrap gap-5"
                />
              )}
            />
          )}
        </Campo>

        <Campo
          etiqueta="Caja"
          obligatorio
          comoGrupo
          error={formState.errors.cajaId?.message}
          ayuda={`Cajas ${tipoCaja === 'temporal' ? 'temporales' : 'definitivas'} abiertas de esta gerencia.`}
        >
          {({ id, ...controlCampo }) => (
            <div className="space-y-2">
              <Controller
                control={control}
                name="cajaId"
                render={({ field }) => (
                  <RadioGroup aria-labelledby={id} {...controlCampo} value={field.value} onValueChange={field.onChange} className="gap-2">
                    {disponibles.map((caja) => {
                      const cantidad = conteoPorCaja.get(caja.id) ?? 0
                      return (
                        <label
                          key={caja.id}
                          className={cn(
                            'flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors hover:bg-muted/50',
                            field.value === caja.id && 'border-primary bg-accent/40',
                          )}
                        >
                          <RadioGroupItem value={caja.id} className="mt-0.5" data-clave="cajaId" />
                          <span className="min-w-0">
                            <span className="font-medium tabular-nums">{caja.numero}</span>
                            <span className="text-muted-foreground"> · {caja.ubicacion}</span>
                            <span className="block text-xs text-muted-foreground">
                              {caja.descripcion || 'Sin descripción'} · {nombreDe(caja.responsableId)} ·{' '}
                              {cantidad === 1 ? '1 documento' : `${cantidad} documentos`}
                              {caja.codigoAnterior && ` · Código anterior ${caja.codigoAnterior}`}
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </RadioGroup>
                )}
              />
              {disponibles.length === 0 && (
                <p className="text-sm text-muted-foreground">No hay cajas {tipoCaja === 'temporal' ? 'temporales' : 'definitivas'} abiertas de esta gerencia. {puedeCrear ? 'Crea una nueva.' : 'Pídele al Supervisor que la cree.'}</p>
              )}
              {/* Sin cajas que elegir, este botón es a donde va el foco si falta la caja. */}
              {puedeCrear && (
                <Button type="button" variant="outline" size="sm" data-clave={disponibles.length === 0 ? 'cajaId' : undefined} onClick={() => setCreando(true)}>
                  <Plus aria-hidden />
                  Crear caja nueva
                </Button>
              )}
            </div>
          )}
        </Campo>

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Tipo de contenedor" obligatorio error={formState.errors.tipoContenedor?.message}>
            {(controlCampo) => (
              <Controller
                control={control}
                name="tipoContenedor"
                render={({ field }) => (
                  <SelectorTipoContenedor opciones={configuracion.tiposContenedor} valor={field.value} alCambiar={field.onChange} controlCampo={controlCampo} />
                )}
              />
            )}
          </Campo>
          <Controller
            control={control}
            name="numeroContenedor"
            render={({ field }) => (
              <Campo etiqueta="Número del contenedor" obligatorio error={formState.errors.numeroContenedor?.message}>
                {(controlCampo) => <Input {...controlCampo} {...field} data-clave="numeroContenedor" autoComplete="off" placeholder="Ej.: 03" />}
              </Campo>
            )}
          />
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">
          El contenedor es una referencia dentro de la caja (cosido, carpeta, anillado, sobre, CD…); no es un estante.
        </p>
      </CardContent>

      {creando && (
        <DialogoNuevaCaja
          gerenciaId={gerenciaId}
          tipo={tipoCaja}
          descripcionSugerida={descripcionSugerida}
          alCerrar={() => setCreando(false)}
          alCrear={(caja) => {
            alCrearCaja(caja)
            // Si en el diálogo se cambió el tipo o la gerencia, el documento queda con los de la caja: deben coincidir.
            if (caja.tipo !== tipoCaja) setValue('tipoCaja', caja.tipo, { shouldDirty: true })
            if (caja.gerenciaId !== gerenciaId) setValue('gerenciaId', caja.gerenciaId, { shouldDirty: true, shouldValidate: true })
            setValue('cajaId', caja.id, { shouldValidate: true, shouldDirty: true })
            setCreando(false)
          }}
        />
      )}
    </Card>
  )
}

interface PropsDialogo {
  gerenciaId: string
  tipo: 'temporal' | 'definitiva'
  descripcionSugerida: string
  alCerrar: () => void
  alCrear: (caja: Caja) => void
}

function DialogoNuevaCaja({ gerenciaId, tipo, descripcionSugerida, alCerrar, alCrear }: PropsDialogo) {
  const actor = useActor()
  const { configuracion, gerencias } = useDatosComunes()
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null)
  // Tipo y gerencia vienen del documento que se está registrando, pero se pueden cambiar aquí.
  const [tipoElegido, setTipoElegido] = useState<Caja['tipo']>(tipo)
  const [gerenciaElegida, setGerenciaElegida] = useState(gerenciaId)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ValoresCaja>({
    resolver: zodResolver(esquemaCaja),
    defaultValues: { ubicacion: tipo === 'temporal' ? (configuracion.ubicacionesTemporales[0] ?? '') : '' },
  })

  async function crear(valores: ValoresCaja) {
    setErrorEnvio(null)
    if (!gerenciaElegida) {
      setErrorEnvio(new Error('Elige la gerencia de la caja.'))
      return
    }
    try {
      const caja = await servicios.cajas.crear(
        {
          tipo: tipoElegido,
          gerenciaId: gerenciaElegida,
          ubicacion: valores.ubicacion,
          codigoAnterior: null,
          precinto1: null,
          precinto2: null,
          // La descripción se arma sola con la gerencia y la solicitud; si la gerencia cambió, se deja vacía.
          descripcion: gerenciaElegida === gerenciaId ? descripcionSugerida : '',
          // La fecha de recepción es la de hoy: no se pide.
          fechaRecepcion: fechaLocalHoy(),
        },
        actor,
      )
      toast.success(`Caja ${caja.numero} creada y elegida.`)
      alCrear(caja)
    } catch (error) {
      setErrorEnvio(error)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(evento) => {
            // El diálogo vive dentro del formulario del documento: su envío no debe llegar hasta allá.
            evento.stopPropagation()
            void handleSubmit(crear)(evento)
          }}
        >
          <DialogHeader>
            <DialogTitle>Crear caja</DialogTitle>
            <DialogDescription>El número de 9 dígitos lo asigna el sistema al guardar. La fecha de recepción es la de hoy.</DialogDescription>
          </DialogHeader>
          <Campo etiqueta="Tipo" obligatorio>
            {(controlCampo) => (
              <Select
                value={tipoElegido}
                onValueChange={(valor) => {
                  setTipoElegido(valor as Caja['tipo'])
                  // La ubicación sugerida cambia con el tipo: un vagón para la temporal, nada para la definitiva.
                  setValue('ubicacion', valor === 'temporal' ? (configuracion.ubicacionesTemporales[0] ?? '') : '')
                }}
              >
                <SelectTrigger className="w-full" {...controlCampo}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="temporal">Temporal</SelectItem>
                  <SelectItem value="definitiva">Definitiva</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Campo>
          <Campo etiqueta="Gerencia" obligatorio ayuda="La del documento; se puede cambiar. La caja y sus documentos son de la misma gerencia.">
            {(controlCampo) => (
              <Select value={gerenciaElegida} onValueChange={setGerenciaElegida}>
                <SelectTrigger className="w-full" {...controlCampo}>
                  <SelectValue placeholder="Elegir gerencia…" />
                </SelectTrigger>
                <SelectContent>
                  {gerencias.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.codigo} · {g.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Campo>
          <Campo etiqueta="Ubicación" obligatorio error={errors.ubicacion?.message} ayuda={tipoElegido === 'temporal' ? 'Por ejemplo, un vagón.' : 'Por ejemplo, pasillo y estante en Archivo Central.'}>
            {(controlCampo) => (
              <>
                <Input {...controlCampo} list="ubicaciones-caja" autoComplete="off" {...register('ubicacion')} />
                {tipoElegido === 'temporal' && (
                  <datalist id="ubicaciones-caja">
                    {configuracion.ubicacionesTemporales.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                )}
              </>
            )}
          </Campo>
          {errorEnvio !== null && <MensajeError error={errorEnvio} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Volver
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creando…' : 'Crear caja'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
