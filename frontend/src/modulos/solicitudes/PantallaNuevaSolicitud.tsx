import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, FileText, Inbox, UploadCloud } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Campo } from '@/components/comunes/Campo'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ETIQUETAS_PRIORIDAD } from '@/lib/etiquetas'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import { estadoInicialPara, PRIORIDADES_SOLICITUD } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor, useSesion } from '@/sesion/sesion'
import { aNuevaSolicitud, crearEsquemaSolicitud, MAXIMO_OBSERVACIONES, type ValoresSolicitud } from './esquema'

const TIPOS_DE_ENTREGA = [
  { valor: 'digital', etiqueta: 'Entrega digital', icono: Inbox },
  { valor: 'fisico', etiqueta: 'Entrega física', icono: FileText },
] as const

/** Solo se aceptan PDF. */
const esPdf = (archivo: File) => archivo.name.toLowerCase().endsWith('.pdf') || archivo.type === 'application/pdf'

export function PantallaNuevaSolicitud() {
  const { usuario, rol } = useSesion()
  const actor = useActor()
  const { gerencias } = useDatosComunes()
  const navegar = useNavigate()
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null)
  const [archivos, setArchivos] = useState<File[]>([])
  const [errorArchivos, setErrorArchivos] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)

  const hoy = useMemo(() => fechaLocalHoy(), [])
  const esquema = useMemo(() => crearEsquemaSolicitud({ hoy }), [hoy])

  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ValoresSolicitud>({
    resolver: zodResolver(esquema),
    // La fecha de recepción, el solicitante y el nivel de seguridad no se piden: se completan solos.
    defaultValues: {
      fechaRecepcion: formatearFecha(hoy),
      gerenciaId: '',
      solicitante: usuario.nombre,
      tipoDocumentalIds: [],
      cantidadDocumentos: '',
      formato: 'digital',
      nivelSeguridad: 'corporativa',
      prioridad: 'estandar',
      ubicacionTemporal: '',
      observaciones: '',
    },
  })

  const formato = watch('formato')

  function agregarArchivos(nuevos: File[]) {
    if (nuevos.length === 0) return
    const pdf = nuevos.filter(esPdf)
    setErrorArchivos(pdf.length < nuevos.length ? 'Solo se admiten archivos PDF. Convierte los demás a PDF antes de subirlos.' : null)
    setArchivos((previos) => [...previos, ...pdf.filter((n) => !previos.some((p) => p.name === n.name))])
  }

  async function crear(valores: ValoresSolicitud) {
    setErrorEnvio(null)
    if (valores.formato === 'digital' && archivos.length === 0) {
      setErrorArchivos('Carga al menos un archivo PDF: si la entrega es digital, se hace aquí.')
      return
    }
    if (valores.formato === 'fisico') {
      if (!valores.ubicacionTemporal.trim()) {
        setError('ubicacionTemporal', { message: 'Indica la estación de trabajo o ubicación de los documentos.' })
        return
      }
      if (!valores.cantidadDocumentos.trim()) {
        setError('cantidadDocumentos', { message: 'Indica cuántos documentos entregas.' })
        return
      }
    }
    // En una entrega digital cada archivo es un documento. La fecha de recepción es siempre la de este momento.
    const completos: ValoresSolicitud = {
      ...valores,
      fechaRecepcion: formatearFecha(fechaLocalHoy()),
      ubicacionTemporal: valores.formato === 'fisico' ? valores.ubicacionTemporal : '',
      cantidadDocumentos: valores.formato === 'digital' ? String(archivos.length) : valores.cantidadDocumentos,
    }
    try {
      const creada = await servicios.solicitudes.crear(aNuevaSolicitud(completos, usuario.id, archivos.map((a) => a.name)), actor)
      toast.success(
        estadoInicialPara(rol, valores.formato) === 'enviada'
          ? `Solicitud ${creada.codigoGenerico} enviada a Archivo Central.`
          : `Solicitud ${creada.codigoGenerico} creada y recibida. Ya se puede asignar.`,
      )
      // El Usuario no ve el detalle de una solicitud: vuelve a su lista de entregas.
      navegar(rutaDe({ pantallaId: 'entrega-documental' }))
    } catch (error) {
      setErrorEnvio(error)
    }
  }

  // El código que recibirá la próxima solicitud: el año y el número que sigue al más alto que existe.
  const [codigoAGenerar, setCodigoAGenerar] = useState<string | null>(null)
  useEffect(() => {
    let vigente = true
    void listarTodo(servicios.solicitudes).then((todas) => {
      const anio = fechaLocalHoy().slice(0, 4)
      const numeros = todas.map((x) => {
        const c = /^(?:SOL-)?(\d{4})-(\d{4})$/.exec(x.codigoGenerico)
        return c?.[1] === anio ? Number(c[2]) : 0
      })
      if (vigente) setCodigoAGenerar(`${anio}-${String(Math.max(0, ...numeros) + 1).padStart(4, '0')}`)
    })
    return () => {
      vigente = false
    }
  }, [])

  // Vuelve a la pantalla de la que se vino (Entrega documental, Inicio…); si se abrió directo, a Entrega documental.
  const volver = () => {
    const desdeOtraPantalla = typeof window.history.state?.idx === 'number' && window.history.state.idx > 0
    if (desdeOtraPantalla) navegar(-1)
    else navegar(rutaDe({ pantallaId: 'entrega-documental' }))
  }

  return (
    <div className="space-y-6">
      <Button type="button" variant="ghost" size="sm" className="-ml-2 -mb-3 self-start" onClick={volver}>
        <ArrowLeft aria-hidden />
        Volver
      </Button>
      <EncabezadoPagina
        titulo="Nueva entrega"
        descripcion="Elige cómo llegan los documentos. El código y la fecha se generan solos al registrar."
        acciones={
          <div className="rounded-lg border bg-card px-4 py-2 font-mono text-xs text-muted-foreground">
            Código a generar: <span className="font-semibold text-primary">{codigoAGenerar ?? '…'}</span>
          </div>
        }
      />

      <Card>
        <CardContent>
          <form onSubmit={handleSubmit(crear)} noValidate className="space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <Campo etiqueta="Tipo de entrega" comoGrupo error={errors.formato?.message}>
                  {({ id, ...controlCampo }) => (
                    <Controller
                      control={control}
                      name="formato"
                      render={({ field }) => (
                        <div role="radiogroup" aria-labelledby={id} {...controlCampo} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                          {TIPOS_DE_ENTREGA.map(({ valor, etiqueta, icono: Icono }) => (
                            <button
                              key={valor}
                              type="button"
                              role="radio"
                              aria-checked={field.value === valor}
                              onClick={() => field.onChange(valor)}
                              className={cn(
                                'flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                field.value === valor ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              <Icono className="size-4" aria-hidden />
                              {etiqueta}
                            </button>
                          ))}
                        </div>
                      )}
                    />
                  )}
                </Campo>
              </div>

              <Campo etiqueta="Gerencia propietaria" obligatorio error={errors.gerenciaId?.message}>
                {(controlCampo) => (
                  <Controller
                    control={control}
                    name="gerenciaId"
                    render={({ field }) => (
                      <SelectorGerencia {...controlCampo} gerencias={gerencias} valor={field.value || null} alCambiar={(id) => field.onChange(id ?? '')} />
                    )}
                  />
                )}
              </Campo>

              <Campo etiqueta="Prioridad de atención" error={errors.prioridad?.message}>
                {(controlCampo) => (
                  <Controller
                    control={control}
                    name="prioridad"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="w-full" {...controlCampo}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRIORIDADES_SOLICITUD.map((prioridad) => (
                            <SelectItem key={prioridad} value={prioridad}>
                              {ETIQUETAS_PRIORIDAD[prioridad]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                )}
              </Campo>

              <div className="md:col-span-2">
                <Campo etiqueta="Descripción breve de la documentación" ayuda={`Opcional. Hasta ${MAXIMO_OBSERVACIONES} caracteres.`} error={errors.observaciones?.message}>
                  {(controlCampo) => (
                    <Textarea
                      {...controlCampo}
                      rows={3}
                      placeholder={formato === 'digital' ? 'Ej. Expediente completo de cierre de obra civil Bloque Norte…' : 'Ej. 2 archivadores de palanca con contratos originales firmados…'}
                      {...register('observaciones')}
                    />
                  )}
                </Campo>
              </div>

              {formato === 'digital' && (
                <div className="md:col-span-2">
                  <Campo etiqueta="Carga de archivos digitales" obligatorio ayuda="Solo se admiten archivos PDF." error={errorArchivos ?? undefined}>
                    {(controlCampo) => (
                      <div className="space-y-3">
                        <label
                          htmlFor={controlCampo.id}
                          onDragOver={(e) => {
                            e.preventDefault()
                            setArrastrando(true)
                          }}
                          onDragLeave={() => setArrastrando(false)}
                          onDrop={(e) => {
                            e.preventDefault()
                            setArrastrando(false)
                            agregarArchivos(Array.from(e.dataTransfer.files))
                          }}
                          className={cn(
                            'flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors',
                            arrastrando ? 'border-primary bg-primary/5' : 'border-primary/40 hover:border-primary hover:bg-primary/5',
                          )}
                        >
                          <UploadCloud className="size-7 text-primary" aria-hidden />
                          <span className="text-sm font-medium">Arrastra los archivos aquí o selecciónalos desde tu equipo</span>
                          <span className="text-xs text-muted-foreground">Formato admitido: PDF</span>
                        </label>
                        <input
                          {...controlCampo}
                          type="file"
                          multiple
                          accept=".pdf,application/pdf"
                          className="sr-only"
                          onChange={(e) => {
                            agregarArchivos(Array.from(e.target.files ?? []))
                            e.target.value = ''
                          }}
                        />
                        {archivos.length > 0 && (
                          <ul className="divide-y rounded-lg border text-sm" aria-label="Archivos elegidos">
                            {archivos.map((a) => (
                              <li key={a.name} className="flex items-center gap-3 px-3 py-2">
                                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                <span className="min-w-0 flex-1 truncate">{a.name}</span>
                                <button
                                  type="button"
                                  className="shrink-0 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                                  onClick={() => setArchivos((previos) => previos.filter((p) => p.name !== a.name))}
                                >
                                  Quitar<span className="sr-only"> {a.name}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </Campo>
                </div>
              )}

              {formato === 'fisico' && (
                <>
                  <p className="rounded-lg bg-primary/5 px-3 py-2.5 text-sm text-muted-foreground md:col-span-2">
                    Indica la estación de trabajo exacta. Un colaborador de Archivo pasará a recolectar la documentación física para su procesamiento y digitalización.
                  </p>
                  <Campo etiqueta="Estación de trabajo / ubicación" obligatorio error={errors.ubicacionTemporal?.message}>
                    {(controlCampo) => <Input {...controlCampo} autoComplete="off" placeholder="Ej. Edif. Central · Piso 3 · Estación 14" {...register('ubicacionTemporal')} />}
                  </Campo>
                  <Campo etiqueta="Cantidad de documentos" obligatorio error={errors.cantidadDocumentos?.message}>
                    {(controlCampo) => {
                      const campo = register('cantidadDocumentos')
                      // Solo entran números: lo demás se descarta al escribir o pegar.
                      return (
                        <Input
                          {...controlCampo}
                          inputMode="numeric"
                          {...campo}
                          onChange={(e) => {
                            e.target.value = e.target.value.replace(/\D/g, '')
                            void campo.onChange(e)
                          }}
                        />
                      )
                    }}
                  </Campo>
                </>
              )}
            </div>

            {errorEnvio !== null && <MensajeError error={errorEnvio} />}

            <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
              <Button asChild variant="outline">
                <Link to="/">Cancelar</Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Guardando…' : 'Registrar'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
