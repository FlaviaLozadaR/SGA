import { Check, Link2, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { motivoNoPuedeRegistrarEn } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ESTADOS_SOLICITUD_POR_REGISTRAR } from '../inicio/accesoRegistro'
import { columnasDelTipo, validarFilas, type ColumnaMasiva, type ContextoMasivo } from '../documentos/registroMasivo'

const NOMBRE_DEL_CONTROL: Record<ColumnaMasiva['control'], string> = {
  texto: 'Texto',
  numero: 'Número',
  entero: 'Número',
  fecha: 'Fecha',
  lista: 'Lista',
  casilla: 'Casilla',
  proveedor: 'Proveedor',
}

/** Las etapas que puede tener un documento, en el orden del flujo. Un documento nuevo empieza en Procesamiento. */
const ETAPAS_DEL_DOCUMENTO = ['Procesamiento', 'Control de Calidad', 'Digitalización', 'Archivo'] as const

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
  const [valores, setValores] = useState<Record<string, string>>({})
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const solicitudes = useMemo(
    () => (consulta.datos?.solicitudes ?? []).filter((s) => (ESTADOS_SOLICITUD_POR_REGISTRAR as readonly string[]).includes(s.estado) && motivoNoPuedeRegistrarEn(s, actor) === null),
    [consulta.datos, actor],
  )
  const solicitud = solicitudes.find((s) => s.id === solicitudId)
  const tiposDisponibles = useMemo(() => {
    if (!solicitud) return []
    const aplican = tiposDocumentales.filter((t) => tipoAplicaAGerencia(t.gerenciaIds, solicitud.gerenciaId, gerencias))
    return [...aplican].sort((a, b) => Number(solicitud.tipoDocumentalIds.includes(b.id)) - Number(solicitud.tipoDocumentalIds.includes(a.id)))
  }, [solicitud, tiposDocumentales, gerencias])
  const tipo = tiposDisponibles.find((t) => t.id === tipoId)
  const columnas = useMemo(() => columnasDelTipo(tipo, campos), [tipo, campos])
  const documentosDeLaSolicitud = (consulta.datos?.documentos ?? []).filter((d) => d.solicitudId === solicitudId && d.estado !== 'anulado')

  const contexto: ContextoMasivo | null = useMemo(
    () => (solicitud && tipo ? { solicitud, tipo, campos, proveedores, existentes: consulta.datos?.documentos ?? [] } : null),
    [solicitud, tipo, campos, proveedores, consulta.datos],
  )
  const fila = columnas.map((c) => valores[c.id] ?? '')
  const validada = useMemo(() => (contexto ? validarFilas([fila], columnas, contexto)[0] : undefined), [contexto, columnas, valores]) // eslint-disable-line react-hooks/exhaustive-deps
  const errores = validada?.errores ?? {}
  const hayErrores = Object.keys(errores).length > 0
  const vacia = validada?.vacia ?? true

  const responsable = solicitud?.responsableId ? (usuarios.find((u) => u.id === solicitud.responsableId)?.nombre ?? 'Usuario desconocido') : 'Sin asignar'

  function elegirSolicitud(id: string) {
    setSolicitudId(id)
    setTipoId('')
    limpiar()
  }
  function limpiar() {
    setValores({})
    setIntentado(false)
    setError(null)
  }
  function poner(id: string, valor: string) {
    setValores((actuales) => ({ ...actuales, [id]: valor }))
  }

  async function guardar(agregarOtro: boolean) {
    setIntentado(true)
    setError(null)
    if (!validada?.datos) return
    setGuardando(true)
    try {
      const creado = await servicios.documentos.guardar(validada.datos, actor)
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
                          <span className="font-medium">{s.codigoGenerico}</span>
                          <span className="text-muted-foreground"> · {rutaGerencia(s.gerenciaId, gerencias)}</span>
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
              <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nuevo-tipo">2. Tipo documental</Label>
                  <Select value={tipoId} onValueChange={(id) => { setTipoId(id); limpiar() }} disabled={!solicitud}>
                    <SelectTrigger id="nuevo-tipo" className={CAMPO}>
                      <SelectValue placeholder={solicitud ? 'Elige el tipo' : 'Primero elige la solicitud'} />
                    </SelectTrigger>
                    <SelectContent>
                      {tiposDisponibles.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Gerencia propietaria</Label>
                  <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 font-mono text-sm">{solicitud ? rutaGerencia(solicitud.gerenciaId, gerencias) : '—'}</div>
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

              {/* 3. Campos */}
              {tipo && (
                <div className="space-y-4 border-t pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">
                      3. Campos — {tipo.nombre} ({columnas.length})
                    </h2>
                    <span className="text-xs text-muted-foreground">Campos con * son obligatorios</span>
                  </div>
                  <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
                    {columnas.map((c) => {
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
                          ) : c.control === 'casilla' ? (
                            <label className="flex h-11 items-center gap-2 rounded-md border bg-background px-3 text-sm">
                              <input id={id} type="checkbox" checked={valores[c.id] === 'true'} onChange={(e) => poner(c.id, e.target.checked ? 'true' : 'false')} />
                              Sí
                            </label>
                          ) : (
                            <Input
                              id={id}
                              value={valores[c.id] ?? ''}
                              onChange={(e) => poner(c.id, e.target.value)}
                              aria-invalid={mensaje ? true : undefined}
                              inputMode={c.control === 'numero' || c.control === 'entero' ? 'decimal' : undefined}
                              placeholder={c.control === 'fecha' ? 'dd/mm/aaaa' : c.control === 'texto' ? `Ingrese ${c.etiqueta.toLowerCase()}` : '0'}
                              className={`h-11 ${mensaje ? 'border-destructive' : ''}`}
                            />
                          )}
                          {mensaje && <p className="text-xs text-destructive">{mensaje}</p>}
                        </div>
                      )
                    })}
                  </div>

                  {intentado && hayErrores && (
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
            <aside className="h-fit space-y-5 rounded-xl border bg-card p-6" aria-label="Estado en el flujo">
              <div>
                <h2 className="text-sm font-semibold">4. Estado en el flujo</h2>
                <p className="text-xs text-muted-foreground">La etapa se actualiza sola con el avance del documento. Uno nuevo empieza en Procesamiento.</p>
              </div>
              <ul className="space-y-2">
                {ETAPAS_DEL_DOCUMENTO.map((etapa, i) => (
                  <li
                    key={etapa}
                    aria-current={i === 0 ? 'step' : undefined}
                    className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-sm ${i === 0 ? 'border-primary bg-primary/5 font-medium text-primary' : 'text-foreground/80'}`}
                  >
                    {etapa}
                    {i === 0 && <Check className="size-4" aria-hidden />}
                  </li>
                ))}
              </ul>

              <div className="space-y-1.5 border-t pt-5">
                <Label>Responsable asignado</Label>
                <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm">{responsable}</div>
                <p className="text-xs text-muted-foreground">Es el responsable de la solicitud. Lo asigna el Colaborador.</p>
              </div>

              <dl className="space-y-1.5 border-t pt-5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Total campos configurados</dt>
                  <dd className="font-medium tabular-nums">{tipo ? columnas.length : '—'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Código de barras</dt>
                  <dd className="font-mono text-xs text-primary">Se asigna al guardar</dd>
                </div>
              </dl>
            </aside>
          </div>
        )}
      </EstadoBloque>
    </div>
  )
}
