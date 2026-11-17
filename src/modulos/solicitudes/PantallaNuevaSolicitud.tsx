import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Campo } from '@/components/comunes/Campo'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { Input } from '@/components/ui/input'
import { GrupoOpciones } from '@/components/comunes/GrupoOpciones'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ETIQUETAS_FORMATO_SOLICITUD, ETIQUETAS_SEGURIDAD } from '@/lib/etiquetas'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import { tipoAplicaAGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { estadoInicialPara, FORMATOS_SOLICITUD, NIVELES_SEGURIDAD, requiereUbicacion } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor, useSesion } from '@/sesion/sesion'
import { aNuevaSolicitud, crearEsquemaSolicitud, MAXIMO_OBSERVACIONES, type ValoresSolicitud } from './esquema'
import { SelectorVagon } from './SelectorVagon'

const OPCIONES_FORMATO_SOLICITUD = FORMATOS_SOLICITUD.map((f) => ({
  valor: f,
  etiqueta: ETIQUETAS_FORMATO_SOLICITUD[f],
}))

export function PantallaNuevaSolicitud() {
  const { usuario, rol } = useSesion()
  const actor = useActor()
  const { usuarios, gerencias, tiposDocumentales } = useDatosComunes()
  const navegar = useNavigate()
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null)
  const [archivos, setArchivos] = useState<File[]>([])
  const [errorArchivos, setErrorArchivos] = useState<string | null>(null)

  // Todos menos el Usuario la llenan como quien recibe: indican quién solicita y en qué vagón quedan los documentos.
  const esArchivo = rol !== 'usuario'
  // La fecha de recepción por defecto, y el límite de «no puede ser futura», son las de hoy de verdad.
  const hoy = useMemo(() => fechaLocalHoy(), [])
  const esquema = useMemo(() => crearEsquemaSolicitud({ hoy }), [hoy])

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ValoresSolicitud>({
    resolver: zodResolver(esquema),
    defaultValues: {
      fechaRecepcion: formatearFecha(hoy),
      gerenciaId: '',
      solicitante: esArchivo ? '' : usuario.nombre,
      tipoDocumentalIds: [],
      cantidadDocumentos: '',
      formato: 'fisico',
      nivelSeguridad: 'corporativa',
      ubicacionTemporal: '',
      observaciones: '',
    },
  })

  const gerenciaId = watch('gerenciaId')
  const formato = watch('formato')
  const tiposDisponibles = useMemo(
    () => (gerenciaId ? tiposDocumentales.filter((t) => tipoAplicaAGerencia(t.gerenciaIds, gerenciaId, gerencias)) : []),
    [gerenciaId, tiposDocumentales, gerencias],
  )

  async function crear(valores: ValoresSolicitud) {
    setErrorEnvio(null)
    // Quien entrega (el Usuario) sube los archivos si es digital, o indica dónde está si es físico.
    if (!esArchivo && valores.formato === 'digital' && archivos.length === 0) {
      setErrorArchivos('Carga al menos un archivo: si el documento es digital, se entrega aquí.')
      return
    }
    if (!esArchivo && valores.formato === 'fisico' && !valores.ubicacionTemporal.trim()) {
      setError('ubicacionTemporal', { message: 'Indica dónde está el documento físico.' })
      return
    }
    // Si quien solicita tiene usuario, la solicitud aparecerá en su lista.
    const buscado = normalizarTexto(valores.solicitante)
    const solicitanteId = esArchivo
      ? (usuarios.find((u) => normalizarTexto(u.nombre) === buscado)?.id ?? null)
      : usuario.id
    try {
      const creada = await servicios.solicitudes.crear(aNuevaSolicitud(valores, solicitanteId, archivos.map((a) => a.name)), actor)
      toast.success(
        estadoInicialPara(rol) === 'enviada'
          ? `Solicitud ${creada.codigoGenerico} enviada a Archivo Central.`
          : `Solicitud ${creada.codigoGenerico} creada y recibida. Ya se puede asignar.`,
      )
      // El Usuario no ve el detalle de una solicitud: vuelve a su lista de entregas.
            navegar(rutaDe(rol === 'usuario' ? { pantallaId: 'entrega-documental' } : { pantallaId: 'detalle-solicitud', parametros: { id: creada.id } }))
    } catch (error) {
      setErrorEnvio(error)
    }
  }

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo={esArchivo ? 'Nuevo documento' : 'Nueva solicitud'}
        descripcion={
          esArchivo
            ? 'Agrupa los documentos que llegan juntos. El código se genera solo y la solicitud queda recibida.'
            : 'Agrupa los documentos que vas a entregar. El código se genera solo y la solicitud se envía a Archivo Central.'
        }
      />

      <Card>
        <CardContent>
          <form onSubmit={handleSubmit(crear)} noValidate className="space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <Campo etiqueta="Código de la solicitud" ayuda="Lo asigna el sistema al guardar.">
                {(controlCampo) => <Input {...controlCampo} value="Se genera al guardar" disabled readOnly />}
              </Campo>

              {esArchivo ? (
              <Campo
                etiqueta="Fecha de recepción"
                obligatorio
                ayuda="Día/mes/año."
                error={errors.fechaRecepcion?.message}
              >
                {(controlCampo) => (
                  <Controller
                    control={control}
                    name="fechaRecepcion"
                    render={({ field }) => <CampoFechaTexto {...controlCampo} name={field.name} ref={field.ref} onBlur={field.onBlur} value={field.value} onChange={field.onChange} />}
                  />
                )}
              </Campo>
              ) : (
                <Campo etiqueta="Fecha y hora de entrega" ayuda="Se registra sola al enviar.">
                  {(controlCampo) => <Input {...controlCampo} value="Se registra al enviar" disabled readOnly />}
                </Campo>
              )}

              <Campo etiqueta="Gerencia" obligatorio error={errors.gerenciaId?.message}>
                {(controlCampo) => (
                  <Controller
                    control={control}
                    name="gerenciaId"
                    render={({ field }) => (
                      <SelectorGerencia
                        {...controlCampo}
                        gerencias={gerencias}
                        valor={field.value || null}
                        alCambiar={(id) => {
                          field.onChange(id ?? '')
                          // Los tipos dependen de la gerencia: se conservan solo los que siguen aplicando.
                          const elegidos = watch('tipoDocumentalIds').filter((tipoId) => {
                            const tipo = tiposDocumentales.find((t) => t.id === tipoId)
                            return id && tipo && tipoAplicaAGerencia(tipo.gerenciaIds, id, gerencias)
                          })
                          setValue('tipoDocumentalIds', elegidos)
                        }}
                      />
                    )}
                  />
                )}
              </Campo>

              <Campo
                etiqueta="Solicitante"
                obligatorio
                ayuda={esArchivo ? 'Si tiene usuario, verá la solicitud en su lista.' : undefined}
                error={errors.solicitante?.message}
              >
                {(controlCampo) => (
                  <>
                    <Input
                      {...controlCampo}
                      {...register('solicitante')}
                      readOnly={!esArchivo}
                      list={esArchivo ? 'personas-solicitantes' : undefined}
                      autoComplete="off"
                    />
                    {esArchivo && (
                      <datalist id="personas-solicitantes">
                        {usuarios
                          .filter((u) => u.activo)
                          .map((u) => (
                            <option key={u.id} value={u.nombre} />
                          ))}
                      </datalist>
                    )}
                  </>
                )}
              </Campo>

              <div className="md:col-span-2">
                <Campo
                  etiqueta="Tipos documentales esperados"
                  obligatorio
                  comoGrupo
                  ayuda={gerenciaId ? 'Puedes elegir varios.' : undefined}
                  error={errors.tipoDocumentalIds?.message}
                >
                  {({ id, ...controlCampo }) => (
                    <div role="group" aria-labelledby={id} {...controlCampo}>
                      {!gerenciaId && <p className="text-sm text-muted-foreground">Primero elige la gerencia.</p>}
                      {gerenciaId && tiposDisponibles.length === 0 && (
                        <p className="text-sm text-muted-foreground">Esta gerencia no tiene tipos documentales.</p>
                      )}
                      <Controller
                        control={control}
                        name="tipoDocumentalIds"
                        render={({ field }) => (
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {tiposDisponibles.map((tipo) => (
                              <label key={tipo.id} className="flex items-center gap-2 text-sm">
                                <Checkbox
                                  checked={field.value.includes(tipo.id)}
                                  onCheckedChange={(marcada) =>
                                    field.onChange(
                                      marcada === true
                                        ? [...field.value, tipo.id]
                                        : field.value.filter((elegido) => elegido !== tipo.id),
                                    )
                                  }
                                />
                                {tipo.nombre}
                              </label>
                            ))}
                          </div>
                        )}
                      />
                    </div>
                  )}
                </Campo>
              </div>

              <Campo
                etiqueta="Cantidad aproximada de documentos"
                error={errors.cantidadDocumentos?.message}
              >
                {(controlCampo) => <Input {...controlCampo} inputMode="numeric" {...register('cantidadDocumentos')} />}
              </Campo>

              <Campo etiqueta="Nivel de seguridad predominante" error={errors.nivelSeguridad?.message}>
                {(controlCampo) => (
                  <Controller
                    control={control}
                    name="nivelSeguridad"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="w-full" {...controlCampo}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {NIVELES_SEGURIDAD.map((nivel) => (
                            <SelectItem key={nivel} value={nivel}>
                              {ETIQUETAS_SEGURIDAD[nivel]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                )}
              </Campo>

              <Campo etiqueta="Formato" comoGrupo error={errors.formato?.message}>
                {({ id, ...controlCampo }) => (
                  <Controller
                    control={control}
                    name="formato"
                    render={({ field }) => (
                      <GrupoOpciones
                        aria-labelledby={id}
                        {...controlCampo}
                        opciones={OPCIONES_FORMATO_SOLICITUD}
                        valor={field.value}
                        alCambiar={field.onChange}
                        className="flex flex-wrap gap-5"
                      />
                    )}
                  />
                )}
              </Campo>

              {esArchivo && requiereUbicacion(formato) && (
                <Campo etiqueta="Ubicación temporal (vagón)" error={errors.ubicacionTemporal?.message}>
                  {(controlCampo) => (
                    <Controller
                      control={control}
                      name="ubicacionTemporal"
                      render={({ field }) => (
                        <SelectorVagon valor={field.value} alCambiar={field.onChange} control={controlCampo} />
                      )}
                    />
                  )}
                </Campo>
              )}
              {!esArchivo && formato === 'fisico' && (
                <Campo etiqueta="¿Dónde está el documento?" obligatorio ayuda="Indica su ubicación: oficina, piso o persona que lo tiene." error={errors.ubicacionTemporal?.message}>
                  {(controlCampo) => <Input {...controlCampo} autoComplete="off" {...register('ubicacionTemporal')} />}
                </Campo>
              )}
              {!esArchivo && formato === 'digital' && (
                <div className="md:col-span-2">
                  <Campo etiqueta="Archivos del documento" obligatorio ayuda="Carga aquí los archivos digitales. Puedes elegir varios." error={errorArchivos ?? undefined}>
                    {(controlCampo) => (
                      <div className="space-y-2">
                        <Input
                          {...controlCampo}
                          type="file"
                          multiple
                          onChange={(e) => {
                            setArchivos(Array.from(e.target.files ?? []))
                            setErrorArchivos(null)
                          }}
                        />
                        {archivos.length > 0 && (
                          <ul className="text-sm text-muted-foreground">
                            {archivos.map((a) => (
                              <li key={a.name}>{a.name}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </Campo>
                </div>
              )}

              <div className="md:col-span-2">
                <Campo
                  etiqueta="Observaciones"
                  ayuda={`Opcional. Hasta ${MAXIMO_OBSERVACIONES} caracteres.`}
                  error={errors.observaciones?.message}
                >
                  {(controlCampo) => <Textarea {...controlCampo} rows={3} {...register('observaciones')} />}
                </Campo>
              </div>
            </div>

            {errorEnvio !== null && <MensajeError error={errorEnvio} />}

            <div className="flex flex-wrap justify-end gap-2">
              <Button asChild variant="outline">
                <Link to="/">Volver sin guardar</Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Guardando…' : esArchivo ? 'Crear solicitud' : 'Enviar solicitud'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
