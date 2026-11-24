import { Link2, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorDeSubtipo, SelectorDeTipo, useSelectoresDeTipo } from '@/components/comunes/SelectoresDeTipo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorGerenciaLista } from '@/components/comunes/SelectorGerenciaLista'
import { CasillaDestacada } from '@/components/comunes/CasillaDestacada'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { tipoAplicaAGerencia } from '@/lib/gerencias'
import { subtipoDe } from '@/lib/tiposDocumentales'
import { motivoNoPuedeRegistrarEn, type EtapaDeCaja } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { columnasDelTipo, validarFilas, type ColumnaMasiva, type ContextoMasivo } from '../documentos/registroMasivo'
import { EstadoEnElFlujo } from './EstadoEnElFlujo'
import { cajaEsObligatoria, cajasParaGuardar, esFisica, etapaDeLaSolicitud } from './etapasDelFlujo'

const NOMBRE_DEL_CONTROL: Record<ColumnaMasiva['control'], string> = {
  texto: 'Texto',
  numero: 'Número',
  entero: 'Número',
  fecha: 'Fecha',
  lista: 'Lista',
  casilla: 'Casilla',
  proveedor: 'Lista',
}

/** Las etapas que puede tener un documento, en el orden del flujo. Un documento nuevo empieza en Producción. */

const CAMPO = 'h-11 w-full bg-background'

/**
 * «Nuevo documento (catalogación operativa)»: se elige la solicitud y el tipo documental, y se llenan los campos de ese tipo.
 * Usa las mismas reglas del formulario de «Crear documento» y del registro masivo. El documento queda como borrador: la caja y el
 * contenedor se eligen al revisarlo. La etapa y el responsable que se muestran a la derecha son informativos: la etapa se
 * actualiza sola según el avance, y el responsable es el de la solicitud.
 */
export function PantallaNuevoDocumento() {
  const actor = useActor()
  const navegar = useNavigate()
  const { gerencias, proveedores, campos, tiposDocumentales, usuarios } = useDatosComunes()

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos)])
    return { solicitudes, documentos }
  }, 'nuevo-documento')

  const [solicitudId, setSolicitudId] = useState('')
  const [tipoId, setTipoId] = useState('')
  // La gerencia propietaria empieza siendo la de la solicitud; se puede cambiar por cualquiera de la lista.
  const [gerenciaElegida, setGerenciaElegida] = useState('')
  const [valores, setValores] = useState<Record<string, string>>({})
  // Documento físico: la caja de cada etapa.
  const [cajas, setCajas] = useState<Partial<Record<EtapaDeCaja, string>>>({})
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const solicitudes = useMemo(
    () => (consulta.datos?.solicitudes ?? []).filter((s) => s.estado !== 'cancelada' && motivoNoPuedeRegistrarEn(s, actor) === null),
    [consulta.datos, actor],
  )
  const solicitudBase = solicitudes.find((s) => s.id === solicitudId)
  const solicitud = useMemo(() => (solicitudBase ? { ...solicitudBase, gerenciaId: gerenciaElegida || solicitudBase.gerenciaId } : undefined), [solicitudBase, gerenciaElegida])
  // Al entrar, ya viene elegida la última solicitud recibida; después se puede cambiar.
  const eligioPorDefecto = useRef(false)
  useEffect(() => {
    if (eligioPorDefecto.current || solicitudes.length === 0) return
    eligioPorDefecto.current = true
    const ultima = [...solicitudes].sort((a, b) => b.fechaRecepcion.localeCompare(a.fechaRecepcion) || b.codigoGenerico.localeCompare(a.codigoGenerico))[0]
    if (ultima) setSolicitudId(ultima.id)
  }, [solicitudes])
  const tiposDisponibles = useMemo(() => {
    if (!solicitud) return []
    const aplican = tiposDocumentales.filter((t) => tipoAplicaAGerencia(t.gerenciaIds, solicitud.gerenciaId, gerencias))
    // Siempre en el orden del SGA, sin subir primero los que pidió la solicitud.
    return aplican
  }, [solicitud, tiposDocumentales, gerencias])
  // Con una solicitud elegida, el tipo documental empieza en el primero de la lista (Administración Tributaria); se puede cambiar.
  useEffect(() => {
    if (tipoId === '' && tiposDisponibles[0]) setTipoId(tiposDisponibles[0].id)
  }, [tipoId, tiposDisponibles])
  const tipo = tiposDisponibles.find((t) => t.id === tipoId)
  const selectoresDeTipo = useSelectoresDeTipo(tiposDisponibles, tipoId, (id) => {
    setTipoId(id)
    limpiar()
  })
  const columnas = useMemo(() => columnasDelTipo(tipo, campos), [tipo, campos])
  // El título lo arma el sistema y las páginas se cuentan al adjuntar el archivo: aquí solo se llenan los campos del tipo y las observaciones.
  const delTipo = columnas.filter((c) => c.id !== 'titulo' && c.id !== 'cantidadPaginas')
  const documentosDeLaSolicitud = (consulta.datos?.documentos ?? []).filter((d) => d.solicitudId === solicitudId && d.estado !== 'anulado')

  const contexto: ContextoMasivo | null = useMemo(
    () => (solicitud && tipo ? { solicitud, tipo, campos, proveedores, existentes: consulta.datos?.documentos ?? [] } : null),
    [solicitud, tipo, campos, proveedores, consulta.datos],
  )
  const fila = columnas.map((c) => valores[c.id] ?? '')
  const validada = useMemo(() => (contexto ? validarFilas([fila], columnas, contexto, { sinPaginas: true })[0] : undefined), [contexto, columnas, valores]) // eslint-disable-line react-hooks/exhaustive-deps
  const vacia = validada?.vacia ?? true
  // Con el formulario vacío el validador no revisa campo por campo: los obligatorios se marcan igual.
  const obligatoriasVacias = Object.fromEntries(columnas.filter((c) => c.obligatoria && c.id !== 'cantidadPaginas').map((c) => [c.id, `Completa «${c.etiqueta}».`]))
  const errores: Record<string, string> = vacia ? obligatoriasVacias : (validada?.errores ?? {})
  const hayErrores = Object.keys(errores).length > 0

  const responsable = solicitud?.responsableId ? (usuarios.find((u) => u.id === solicitud.responsableId)?.nombre ?? 'Usuario desconocido') : 'Sin asignar'

  function elegirSolicitud(id: string) {
    setSolicitudId(id)
    setGerenciaElegida('')
    setTipoId('')
    limpiar()
  }
  function limpiar() {
    setValores({})
    setCajas({})
    setIntentado(false)
    setError(null)
  }
  function poner(id: string, valor: string) {
    setValores((actuales) => ({ ...actuales, [id]: valor }))
  }

  const enCalidad = useMemo(() => new Set((consulta.datos?.documentos ?? []).filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)), [consulta.datos])
  const etapaActual = solicitud ? etapaDeLaSolicitud(solicitud, enCalidad) : null
  const fisico = solicitud ? esFisica(solicitud) : false
  const cajasGuardadas = cajasParaGuardar(cajas)
  // En un documento físico, la caja de la etapa actual es obligatoria: ahí está el papel hoy.
  const cajaFalta = Boolean(solicitud && etapaActual && cajaEsObligatoria(fisico, etapaActual, etapaActual) && (cajas[etapaActual as EtapaDeCaja] ?? '').trim() === '')

  async function guardar(agregarOtro: boolean) {
    setIntentado(true)
    setError(null)
    if (!validada?.datos || cajaFalta) return
    setGuardando(true)
    try {
      const creado = await servicios.documentos.guardar({ ...validada.datos, ...(Object.keys(cajasGuardadas).length > 0 ? { cajasPorEtapa: cajasGuardadas } : {}) }, actor)
      toast.success(`Documento ${creado.codigoBarras} guardado como borrador.`)
      if (agregarOtro) {
        limpiar()
        consulta.reintentar()
      } else {
        navegar(rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: validada.datos.solicitudId } }))
      }
    } catch (e) {
      setError(e)
    } finally {
      setGuardando(false)
    }
  }

  const faltantes: string[] = []
  if (!solicitud) faltantes.push(solicitudes.length === 0 && consulta.datos ? 'No hay solicitudes por registrar: una solicitud aparece aquí cuando está asignada o en proceso.' : 'Elige la solicitud de ingreso.')
  else if (!tipo) faltantes.push('Elige el tipo documental.')

  /** Un campo del formulario, con su control según el tipo de dato. */
  const renderCampo = (c: (typeof columnas)[number]) => {
                      const mensaje = intentado ? errores[c.id] : undefined
                      const id = `campo-${c.id}`
                      return (
                        <div key={c.id} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <Label htmlFor={id}>
                              {c.etiqueta}
                              {c.obligatoria && <span className="text-destructive"> *</span>}
                            </Label>
                            <span className="text-xs text-muted-foreground">{NOMBRE_DEL_CONTROL[c.control]}</span>
                          </div>
                          {c.control === 'lista' || c.control === 'proveedor' ? (
                            <Select value={valores[c.id] ?? ''} onValueChange={(v) => poner(c.id, v)}>
                              <SelectTrigger id={id} aria-invalid={mensaje ? true : undefined} className={`${CAMPO} ${mensaje ? 'border-destructive' : ''}`}>
                                <SelectValue placeholder={`Seleccione ${c.etiqueta}…`} />
                              </SelectTrigger>
                              <SelectContent>
                                {(c.control === 'proveedor' ? proveedores.map((p) => p.nombre) : c.opciones).map((o) => (
                                  <SelectItem key={o} value={o}>
                                    {o}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : c.control === 'fecha' ? (
                            <CampoFechaTexto id={id} value={valores[c.id] ?? ''} onChange={(texto) => poner(c.id, texto)} aria-invalid={mensaje ? true : undefined} className={`h-11 ${mensaje ? 'border-destructive' : ''}`} />
                          ) : c.control === 'casilla' ? (
                            <CasillaDestacada id={id} marcada={valores[c.id] === 'true'} alCambiar={(marcada) => poner(c.id, marcada ? 'true' : 'false')} conError={Boolean(mensaje)} />
                          ) : (
                            <Input
                              id={id}
                              value={valores[c.id] ?? ''}
                              onChange={(e) => poner(c.id, e.target.value)}
                              aria-invalid={mensaje ? true : undefined}
                              autoComplete="off"
                              type={c.control === 'numero' || c.control === 'entero' ? 'number' : 'text'}
                              step={c.control === 'entero' ? 1 : 'any'}
                              min={c.control === 'numero' || c.control === 'entero' ? 0 : undefined}
                              placeholder={c.control === 'texto' ? `Ingrese ${c.etiqueta.toLowerCase()}` : '0'}
                              className={`h-11 ${mensaje ? 'border-destructive' : ''}`}
                            />
                          )}
                          {mensaje && <p className="text-xs text-destructive">{mensaje}</p>}
                        </div>
                      )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Nuevo documento (catalogación operativa)
        </h1>
        <p className="text-sm text-muted-foreground">Una misma solicitud de ingreso puede contener varios tipos documentales. Selecciona la solicitud y el tipo documental.</p>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-96 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
            <section className="space-y-6 rounded-xl border bg-card p-6" aria-label="Datos del documento">
              {/* 1. Trazabilidad */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Link2 className="size-4 text-primary" aria-hidden />
                    1. Trazabilidad — Código de solicitud de ingreso
                  </h2>
                  <span className="text-xs text-muted-foreground">Relación 1 solicitud : N documentos</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select value={solicitudId} onValueChange={elegirSolicitud}>
                    <SelectTrigger aria-label="Solicitud de ingreso" className={CAMPO}>
                      <SelectValue placeholder="Elige la solicitud" />
                    </SelectTrigger>
                    <SelectContent>
                      {solicitudes.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          <span className="font-mono font-medium">{s.codigoGenerico}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground">
                    {solicitud ? `${ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]} · Solicita: ${solicitud.solicitante}` : 'Origen y solicitante de la solicitud'}
                  </div>
                </div>
                {solicitud && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <span>
                      Documentos ya vinculados a <strong className="font-mono text-primary">{solicitud.codigoGenerico}</strong>: <strong>{documentosDeLaSolicitud.length}</strong>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {documentosDeLaSolicitud.length === 0 ? 'Primer documento de esta solicitud' : documentosDeLaSolicitud.slice(0, 3).map((d) => d.codigoBarras).join(' · ')}
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Tipo documental y gerencia */}
              <div className="grid gap-4 border-t pt-5 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="nuevo-tipo">2. Tipo documental</Label>
                  <SelectorDeTipo selectores={selectoresDeTipo} id="nuevo-tipo" className={CAMPO} deshabilitado={!solicitud} textoVacio={solicitud ? 'Elige el tipo' : 'Primero elige la solicitud'} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nuevo-subtipo">Subtipo documental</Label>
                  <SelectorDeSubtipo selectores={selectoresDeTipo} id="nuevo-subtipo" className={CAMPO} deshabilitado={!solicitud} />
                </div>
                <div className="space-y-1.5">
                  <Label>Gerencia propietaria</Label>
                  <SelectorGerenciaLista aria-label="Gerencia propietaria" className={CAMPO} gerencias={gerencias} valor={solicitud?.gerenciaId ?? null} alCambiar={setGerenciaElegida} deshabilitado={!solicitud} textoVacio="—" />
                </div>
              </div>

              {faltantes.length > 0 && (
                <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <div>
                    <p className="font-medium">Para llenar el documento falta:</p>
                    <ul className="mt-1 list-disc pl-5">
                      {faltantes.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* 3. Campos de Búsqueda: solo los propios del subtipo */}
              {tipo && (
                <div className="space-y-4 border-t pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">
                      3. Campos de Búsqueda — {subtipoDe(tipo)} ({delTipo.length})
                    </h2>
                  </div>
                  {delTipo.length === 0 && <p className="text-sm text-muted-foreground">Este tipo documental todavía no tiene campos propios.</p>}
                  <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
                    {delTipo.map(renderCampo)}
                  </div>

                  {intentado && (hayErrores || cajaFalta) && (
                    <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                      <p>No se puede guardar todavía: corrige los campos marcados.</p>
                    </div>
                  )}
                  {intentado && vacia && !hayErrores && <p className="text-sm text-destructive">Llena al menos un campo del documento.</p>}
                  {error != null && <MensajeError error={error} />}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                    <Button type="button" variant="outline" onClick={limpiar} disabled={guardando}>
                      Limpiar
                    </Button>
                    <Button type="button" variant="outline" className="border-primary text-primary" onClick={() => void guardar(true)} disabled={guardando}>
                      Guardar y agregar otro
                    </Button>
                    <Button type="button" onClick={() => void guardar(false)} disabled={guardando}>
                      {guardando ? 'Guardando…' : 'Guardar documento'}
                    </Button>
                  </div>
                </div>
              )}
            </section>

            {/* 4. Estado en el flujo y responsable */}
            <EstadoEnElFlujo
              codigoSolicitud={solicitud?.codigoGenerico ?? null}
              etapaActual={etapaActual}
              fisico={fisico}
              cajas={cajas}
              alCambiarCaja={(etapa, valor) => setCajas((actuales) => ({ ...actuales, [etapa]: valor }))}
              intentado={intentado}
              responsable={responsable}
              totalCampos={tipo ? delTipo.length : null}
            />
          </div>
        )}
      </EstadoBloque>
    </div>
  )
}
