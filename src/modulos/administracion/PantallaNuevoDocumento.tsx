import { Link2, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorDeSubtipo, SelectorDeTipo, useSelectoresDeTipo } from '@/components/comunes/SelectoresDeTipo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorConBuscador } from '@/components/comunes/SelectorConBuscador'
import { descripcionDeLaSolicitud } from '../solicitudes/descripcion'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { CasillaDestacada } from '@/components/comunes/CasillaDestacada'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { subtipoDe } from '@/lib/tiposDocumentales'
import { listarCocidos } from '../cajas/cocidos'
import { DESTINOS_DE_ARCHIVO, ESTADOS_EDITABLES, ETIQUETAS_DESTINO_DE_ARCHIVO, ETIQUETAS_ROL, esOperativo, motivoNoPuedeRegistrarEn, type CajaYContenedor, type ClaveDeCaja, type Documento, type Proveedor, cajasDelDocumento, cajasParaGuardar, siguienteCodigoBarras } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { columnasDelTipo, validarFilas, type ColumnaMasiva, type ContextoMasivo } from '../documentos/registroMasivo'
import { rutaDe } from '@/navegacion/destinos'
import { DialogoEnviarAEtapa } from './DialogoEnviarAEtapa'
import { PanelImagenDelDocumento } from './PanelImagenDelDocumento'
import { EstadoEnElFlujo } from './EstadoEnElFlujo'
import { cajaCompleta, esFisica, etapaDeLaSolicitud, exigeCajaDeTrabajo } from './etapasDelFlujo'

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
/** Lo que ya está guardado en un documento, puesto en las casillas del formulario (las fechas, dd/mm/aaaa; el proveedor, por su nombre). */
function valoresDeDocumento(documento: Documento, columnas: readonly ColumnaMasiva[], proveedores: readonly Proveedor[]): Record<string, string> {
  const valores: Record<string, string> = {}
  for (const c of columnas) {
    if (c.id === 'titulo' || c.id === 'cantidadPaginas') continue
    if (c.id.startsWith('valoresCampos.')) valores[c.id] = documento.valoresCampos[c.id.slice('valoresCampos.'.length)] ?? ''
    else if (c.id === 'proveedorId') valores[c.id] = proveedores.find((p) => p.id === documento.proveedorId)?.nombre ?? ''
    else if (c.id === 'fechaInicio' || c.id === 'fechaFinal') valores[c.id] = documento[c.id] ? formatearFecha(documento[c.id]) : ''
    else valores[c.id] = String((documento as unknown as Record<string, unknown>)[c.id] ?? '')
  }
  return valores
}

export function PantallaNuevoDocumento() {
  const actor = useActor()
  const navegar = useNavigate()
  // Desde Operaciones se llega con la solicitud y el documento ya elegidos.
  const [parametros] = useSearchParams()
  const solicitudPedida = parametros.get('solicitud')
  const documentoPedido = parametros.get('documento')
  const { gerencias, proveedores, campos, tiposDocumentales, usuarios } = useDatosComunes()

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, cajasCreadas, contenedores] = await Promise.all([
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.documentos),
      listarTodo(servicios.cajas),
      listarTodo(servicios.contenedores),
    ])
    return { solicitudes, documentos, cajasCreadas, contenedores }
  }, 'nuevo-documento')

  const [solicitudId, setSolicitudId] = useState('')
  const [tipoId, setTipoId] = useState('')
  // Vacío = un documento nuevo; si no, el documento de la solicitud que se está completando o corrigiendo.
  const [documentoId, setDocumentoId] = useState('')
  const cargadoDe = useRef('')
  const autoElegida = useRef('')
  // La gerencia propietaria empieza siendo la de la solicitud; se puede cambiar por cualquiera de la lista.
  const [gerenciaElegida, setGerenciaElegida] = useState('')
  const [valores, setValores] = useState<Record<string, string>>({})
  // Documento físico: la caja de cada etapa.
  const [cajas, setCajas] = useState<Partial<Record<ClaveDeCaja, CajaYContenedor>>>({})
  // El destino que se eligió al enviar al Archivo: su caja y contenedor pasan a ser obligatorios.
  const [destinoPedido, setDestinoPedido] = useState<ClaveDeCaja | null>(null)
  // El folio: la cantidad de hojas físicas, que se anota en Producción.
  const [folio, setFolio] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [enviandoACalidad, setEnviandoACalidad] = useState(false)
  const [enviandoADigitalizacion, setEnviandoADigitalizacion] = useState(false)
  const [enviandoAlArchivo, setEnviandoAlArchivo] = useState(false)
  const [pestana, setPestana] = useState<'datos' | 'imagen'>('datos')
  const [error, setError] = useState<unknown>(null)

  const solicitudes = useMemo(
    // Un Auxiliar ve solo sus solicitudes (las que tiene asignadas, ya ingresadas) para hacer su propio seguimiento; el Supervisor y el Administrador ven todas.
    () =>
      (consulta.datos?.solicitudes ?? []).filter(
        (s) => s.estado !== 'cancelada' && motivoNoPuedeRegistrarEn(s, actor) === null && (actor.rol !== 'auxiliar' || s.responsableId === actor.usuarioId),
      ),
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
    const pedida = solicitudes.find((s) => s.id === solicitudPedida)
    if (pedida ?? ultima) setSolicitudId((pedida ?? ultima)!.id)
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
    () => (solicitud && tipo ? { solicitud, tipo, campos, proveedores, existentes: (consulta.datos?.documentos ?? []).filter((d) => d.id !== documentoId) } : null),
    [solicitud, tipo, campos, proveedores, consulta.datos, documentoId],
  )
  const fila = columnas.map((c) => valores[c.id] ?? '')
  const validada = useMemo(() => (contexto ? validarFilas([fila], columnas, contexto, { sinPaginas: true })[0] : undefined), [contexto, columnas, valores]) // eslint-disable-line react-hooks/exhaustive-deps
  const vacia = validada?.vacia ?? true
  // Con el formulario vacío el validador no revisa campo por campo: los obligatorios se marcan igual.
  const obligatoriasVacias = Object.fromEntries(columnas.filter((c) => c.obligatoria && c.id !== 'cantidadPaginas').map((c) => [c.id, `Completa «${c.etiqueta}».`]))
  const errores: Record<string, string> = vacia ? obligatoriasVacias : (validada?.errores ?? {})
  const hayErrores = Object.keys(errores).length > 0

  const responsable = solicitud?.responsableId ? (usuarios.find((u) => u.id === solicitud.responsableId)?.nombre ?? 'Usuario desconocido') : 'Sin asignar'

  const documentoEditado = documentosDeLaSolicitud.find((d) => d.id === documentoId)
  /** Se edita hasta Calidad; y en Control de Calidad, quien revisa (el Supervisor) corrige lo que vea mal. */
  const seEdita = (d: Documento) => ESTADOS_EDITABLES.includes(d.estado) || (d.estado === 'en_calidad' && solicitud?.estado === 'en_calidad')

  /** Elegir uno de los documentos que ya tiene la solicitud (o «nuevo»): sus datos vuelven a las casillas. */
  function elegirDocumento(id: string) {
    setPestana('datos')
    setIntentado(false)
    setError(null)
    if (id === '') {
      setDocumentoId('')
      cargadoDe.current = ''
      setValores({})
      setCajas({})
      setFolio('')
      return
    }
    const documento = documentosDeLaSolicitud.find((d) => d.id === id)
    if (!documento) return
    setDocumentoId(id)
    setGerenciaElegida(documento.gerenciaId)
    setTipoId(documento.tipoDocumentalId)
    setCajas(cajasDelDocumento(documento))
    setFolio(documento.folio ?? '')
    cargadoDe.current = ''
  }

  // Al elegir una solicitud que ya tiene documentos por completar, se abre el primero para seguir donde se quedó.
  useEffect(() => {
    if (!solicitudId || !consulta.datos || autoElegida.current === solicitudId) return
    autoElegida.current = solicitudId
    const puedeEditarse = (d: Documento) => ESTADOS_EDITABLES.includes(d.estado) || (d.estado === 'en_calidad' && solicitud?.estado === 'en_calidad')
    const pedido = documentosDeLaSolicitud.find((d) => d.id === documentoPedido && puedeEditarse(d))
    const pendiente = pedido ?? documentosDeLaSolicitud.find(puedeEditarse)
    if (pendiente) elegirDocumento(pendiente.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudId, consulta.datos])

  // Con el tipo del documento ya puesto, sus datos se cargan una sola vez.
  useEffect(() => {
    if (!documentoEditado || cargadoDe.current === documentoEditado.id || tipo?.id !== documentoEditado.tipoDocumentalId) return
    cargadoDe.current = documentoEditado.id
    setValores(valoresDeDocumento(documentoEditado, columnas, proveedores))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentoEditado, tipo, columnas])

  function elegirSolicitud(id: string) {
    setSolicitudId(id)
    setDocumentoId('')
    cargadoDe.current = ''
    autoElegida.current = ''
    setGerenciaElegida('')
    setTipoId('')
    limpiar()
  }
  function limpiar() {
    setValores({})
    setCajas({})
    setFolio('')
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
  // El código de barras: el del documento guardado o, si es nuevo, el que le tocaría.
  const codigoDeBarras = (() => {
    if (documentoEditado) return { valor: documentoEditado.codigoBarras, sugerido: false }
    try {
      return { valor: siguienteCodigoBarras((consulta.datos?.documentos ?? []).map((d) => d.codigoBarras)), sugerido: true }
    } catch {
      return null
    }
  })()
  // Las cajas ya creadas por el Supervisor y sus contenedores: de aquí se eligen.
  const opcionesDeCaja = useMemo(() => {
    const datos = consulta.datos
    if (!datos) return []
    const cocidos = listarCocidos(datos.cajasCreadas, datos.documentos, datos.contenedores)
    return datos.cajasCreadas
      .filter((c) => c.estado !== 'cerrada')
      .map((c) => ({ numero: c.numero, tipo: c.tipo, contenedores: cocidos.filter((k) => k.cajaId === c.id).map((k) => k.texto) }))
      .sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
  }, [consulta.datos])
  const exigidas: ClaveDeCaja[] = [...(exigeCajaDeTrabajo(fisico, etapaActual) ? (['trabajo'] as const) : []), ...(fisico && destinoPedido ? [destinoPedido] : [])]
  const folioValido = /^[1-9]\d*$/.test(folio.trim())
  const cajaFalta = Boolean(solicitud && (exigidas.some((clave) => !cajaCompleta(cajas[clave])) || (exigidas.includes('trabajo') && !folioValido)))

  async function guardar(agregarOtro: boolean): Promise<boolean> {
    setIntentado(true)
    setError(null)
    if (!validada?.datos || cajaFalta) return false
    setGuardando(true)
    try {
      // Si se corrige un documento que ya existe, se conserva lo que este formulario no toca (título, páginas, caja física, etc.).
      const conservado = documentoEditado
        ? {
            documentoPadreId: documentoEditado.documentoPadreId,
            codigoDocumento: documentoEditado.codigoDocumento,
            titulo: documentoEditado.titulo,
            fechaDocumento: documentoEditado.fechaDocumento,
            folio: folio.trim() || null,
            observaciones: documentoEditado.observaciones,
            version: documentoEditado.version,
            seDigitaliza: documentoEditado.seDigitaliza,
            seEscanea: documentoEditado.seEscanea,
            tema: documentoEditado.tema,
            formato: documentoEditado.formato,
            nivelSeguridad: documentoEditado.nivelSeguridad,
            cajaId: documentoEditado.cajaId,
            contenedor: documentoEditado.contenedor,
            cantidadPaginas: documentoEditado.cantidadPaginas,
            motivoDuplicado: documentoEditado.motivoDuplicado,
          }
        : {}
      const guardado = await servicios.documentos.guardar(
        { ...validada.datos, ...conservado, ...(documentoEditado ? {} : { folio: folio.trim() || null }), ...(Object.keys(cajasGuardadas.cajasPorEtapa).length > 0 || Object.keys(cajasGuardadas.contenedoresPorEtapa).length > 0 ? cajasGuardadas : {}) },
        actor,
        documentoEditado?.id,
      )
      toast.success(documentoEditado ? `Documento ${guardado.codigoBarras}: cambios guardados.` : `Documento ${guardado.codigoBarras} guardado como borrador.`)
      if (agregarOtro) {
        limpiar()
        setDocumentoId('')
        cargadoDe.current = ''
      } else {
        // Se queda en el documento guardado, para seguir completándolo.
        cargadoDe.current = guardado.id
        setDocumentoId(guardado.id)
      }
      consulta.reintentar()
      return true
    } catch (e) {
      setError(e)
      return false
    } finally {
      setGuardando(false)
    }
  }

  /** Producción → Control de Calidad: la pasa quien la trabajó (el responsable) o el Supervisor. */
  const puedeEnviarACalidad = Boolean(solicitud && documentoEditado && solicitud.estado === 'en_proceso' && (actor.rol === 'colaborador' || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)))
  const supervisores = usuarios.filter((u) => u.activo && u.roles.includes('colaborador'))

  /** Control de Calidad → Digitalización: la pasa el Supervisor que revisó. */
  const puedeEnviarADigitalizacion = Boolean(solicitud && documentoEditado && solicitud.estado === 'en_calidad' && actor.rol === 'colaborador')
  const responsablesPosibles = usuarios.filter((u) => u.activo && u.roles.some(esOperativo))
  // Quien trabajó la solicitud en Producción: lo que quedó anotado al enviarla a Calidad o, si no, quien registró el documento.
  const candidatoDeProduccion = solicitud?.responsableDeProduccionId ?? documentoEditado?.gestorId ?? ''
  const quienHizoProduccion = responsablesPosibles.some((u) => u.id === candidatoDeProduccion) ? candidatoDeProduccion : ''

  /** Digitalización → Archivo: la pasa quien digitalizó (el responsable) o el Supervisor. */
  const puedeEnviarAlArchivo = Boolean(solicitud && documentoEditado && solicitud.estado === 'en_digitalizacion' && (actor.rol === 'colaborador' || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)))
  const quienDigitaliza = responsablesPosibles.some((u) => u.id === solicitud?.responsableId) ? (solicitud?.responsableId ?? '') : ''

  async function cargarPdf(archivo: File, paginas: number | null) {
    if (!documentoEditado) return
    try {
      await servicios.documentos.cargarPdf(documentoEditado.id, { nombre: archivo.name, tamano: archivo.size, paginas }, actor)
      toast.success(`PDF cargado: ${archivo.name}.`)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cargar el PDF.')
      throw e
    }
  }

  async function continuarAlArchivo() {
    if (!(await guardar(false))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios, y la caja, el contenedor y el folio) para continuar.')
      return
    }
    if (!documentoEditado?.pdf) {
      toast.error('Carga el PDF del documento en la pestaña Imagen antes de enviarlo al Archivo.')
      setPestana('imagen')
      return
    }
    setEnviandoAlArchivo(true)
  }

  async function continuarADigitalizacion() {
    if (!(await guardar(false))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios, y la caja, el contenedor y el folio) para continuar.')
      return
    }
    setEnviandoADigitalizacion(true)
  }

  async function continuarACalidad() {
    // Primero se guardan los cambios; si falta algo obligatorio, se marca en rojo y no avanza.
    if (!(await guardar(false))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios, y la caja, el contenedor y el folio) para continuar.')
      return
    }
    setEnviandoACalidad(true)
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

      {documentoEditado && (
        <div role="tablist" aria-label="Documento" className="flex gap-1 border-b">
          {(['datos', 'imagen'] as const).map((id) => {
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pestana === id}
                onClick={() => setPestana(id)}
                className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${pestana === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                {id === 'datos' ? 'Datos del documento' : 'Imagen'}
              </button>
            )
          })}
        </div>
      )}

      {documentoEditado && pestana === 'imagen' ? (
        <PanelImagenDelDocumento
          documento={documentoEditado}
          responsable={responsable}
          enDigitalizacion={solicitud?.estado === 'en_digitalizacion'}
          puedeCargar={puedeEnviarAlArchivo}
          nombreDeQuien={(id) => usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido'}
          alCargar={cargarPdf}
        />
      ) : null}

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-96 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <div className={`grid gap-6 lg:grid-cols-[1fr_22rem] ${documentoEditado && pestana === 'imagen' ? 'hidden' : ''}`}>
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
                  <SelectorConBuscador
                    id="solicitud-de-ingreso"
                    className={CAMPO}
                    opciones={solicitudes}
                    valor={solicitudId}
                    alCambiar={(id) => elegirSolicitud(id)}
                    valorDe={(s) => s.id}
                    textoBusqueda={(s) => [s.codigoGenerico, descripcionDeLaSolicitud(s, tiposDocumentales), s.solicitante, rutaGerencia(s.gerenciaId, gerencias)].join(' ')}
                    codigoExacto={(s) => s.codigoGenerico}
                    etiqueta={(s) => `${s.codigoGenerico} — ${descripcionDeLaSolicitud(s, tiposDocumentales)}`}
                    renderOpcion={(s) => (
                      <>
                        <span className="block truncate">
                          <span className="font-mono font-medium">{s.codigoGenerico}</span>
                          <span className="text-muted-foreground"> — {descripcionDeLaSolicitud(s, tiposDocumentales)}</span>
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {s.solicitante} · {rutaGerencia(s.gerenciaId, gerencias)}
                        </span>
                      </>
                    )}
                    placeholder="Elige la solicitud"
                    placeholderBusqueda="Código, título o solicitante…"
                    etiquetaBusqueda="Buscar solicitud por código, título o solicitante"
                    etiquetaDialogo="Elegir solicitud de ingreso"
                    textoVacio="No hay solicitudes con ese código, título o solicitante."
                    pistaAcotar="Escribe más del código, el título o el solicitante para acotar."
                  />
                  <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground">
                    {solicitud ? `${ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]} · Solicita: ${solicitud.solicitante}` : 'Origen y solicitante de la solicitud'}
                  </div>
                </div>
                {solicitud && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                    <span>
                      Documentos ya vinculados a <strong className="font-mono text-primary">{solicitud.codigoGenerico}</strong>: <strong>{documentosDeLaSolicitud.length}</strong>
                    </span>
                    {documentosDeLaSolicitud.length === 0 ? (
                      <span className="font-mono text-xs text-muted-foreground">Primer documento de esta solicitud</span>
                    ) : (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground">
                        Documento
                        <select
                          aria-label="Documento de la solicitud"
                          className="h-8 max-w-64 rounded-md border bg-background px-2 font-mono text-xs text-foreground"
                          value={documentoId}
                          onChange={(e) => elegirDocumento(e.target.value)}
                        >
                          <option value="">Nuevo documento</option>
                          {documentosDeLaSolicitud.map((d) => (
                            <option key={d.id} value={d.id} disabled={!seEdita(d)}>
                              {d.codigoDocumento ?? d.codigoBarras}
                              {seEdita(d) ? '' : ' (ya no se edita)'}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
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
                  <SelectorGerencia aria-label="Gerencia propietaria" className={CAMPO} gerencias={gerencias} valor={solicitud?.gerenciaId ?? null} alCambiar={(id) => id && setGerenciaElegida(id)} deshabilitado={!solicitud} textoVacio="—" />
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
                      {guardando ? 'Guardando…' : documentoEditado ? 'Guardar cambios' : 'Guardar documento'}
                    </Button>
                    {puedeEnviarAlArchivo && (
                      <Button type="button" className="bg-sky-700 text-white hover:bg-sky-800" onClick={() => void continuarAlArchivo()} disabled={guardando}>
                        Enviar al Archivo
                      </Button>
                    )}
                    {puedeEnviarADigitalizacion && (
                      <Button type="button" className="bg-sky-700 text-white hover:bg-sky-800" onClick={() => void continuarADigitalizacion()} disabled={guardando}>
                        Continuar a Digitalización
                      </Button>
                    )}
                    {puedeEnviarACalidad && (
                      <Button type="button" className="bg-sky-700 text-white hover:bg-sky-800" onClick={() => void continuarACalidad()} disabled={guardando}>
                        Continuar a Control de Calidad
                      </Button>
                    )}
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
              alCambiarCaja={(clave, campo, valor) => setCajas((actuales) => ({ ...actuales, [clave]: { caja: '', contenedor: '', ...actuales[clave], [campo]: valor } }))}
              exigidas={exigidas}
              opcionesDeCaja={opcionesDeCaja}
              puedeCrearCajas={actor.rol === 'colaborador'}
              codigoDeBarras={codigoDeBarras}
              folio={folio}
              alCambiarFolio={setFolio}
              destinoDeArchivo={documentoEditado?.destinoDeArchivo ?? null}
              intentado={intentado}
              responsable={responsable}
              totalCampos={tipo ? delTipo.length : null}
            />
          </div>
        )}
      </EstadoBloque>
      {enviandoAlArchivo && solicitud && (
        <DialogoEnviarAEtapa
          titulo="Enviar al Archivo"
          asunto={documentoEditado?.titulo ?? descripcionDeLaSolicitud(solicitud, tiposDocumentales)}
          indicacion="Confirme o modifique el responsable que realizará la etapa de Archivo y elija el destino."
          etiqueta="Responsable asignado"
          opciones={responsablesPosibles.map((u) => ({ id: u.id, texto: `${u.nombre} (${ETIQUETAS_ROL[u.roles[0]!]})` }))}
          inicial={quienDigitaliza}
          notaDeLaEleccion="Preseleccionado automáticamente por haber realizado la etapa de Digitalización."
          destino={{ etiqueta: 'Destino del archivo', opciones: DESTINOS_DE_ARCHIVO.map((d) => ({ id: d, texto: ETIQUETAS_DESTINO_DE_ARCHIVO[d] })) }}
          textoDelBoton="Enviar al Archivo"
          alCerrar={() => setEnviandoAlArchivo(false)}
          alConfirmar={async (responsableId, destinoId) => {
            // El destino pide su propia caja y su contenedor (número de cocido): si faltan, se marcan y se vuelve a intentar.
            const clave: ClaveDeCaja = destinoId === 'AI' ? 'archivo_intermedio' : 'custodia_externa'
            if (fisico && !cajaCompleta(cajas[clave])) {
              setDestinoPedido(clave)
              setIntentado(true)
              setEnviandoAlArchivo(false)
              toast.error(`Anota la caja y el contenedor de ${destinoId === 'AI' ? 'Archivo Intermedio' : 'Custodia Externa'} (panel de la derecha) y vuelve a enviarlo.`)
              return
            }
            setDestinoPedido(clave)
            if (!(await guardar(false))) {
              setEnviandoAlArchivo(false)
              return
            }
            try {
              await servicios.solicitudes.enviarAlArchivo(solicitud.id, responsableId, destinoId as (typeof DESTINOS_DE_ARCHIVO)[number], actor)
              toast.success(`${solicitud.codigoGenerico}: enviada al Archivo.`)
              setEnviandoAlArchivo(false)
              navegar(rutaDe({ pantallaId: 'operaciones', filtros: { etapa: 'archivo' } }))
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'No se pudo enviar al Archivo.')
            }
          }}
        />
      )}
      {enviandoADigitalizacion && solicitud && (
        <DialogoEnviarAEtapa
          titulo="Enviar a Digitalización"
          asunto={documentoEditado?.titulo ?? descripcionDeLaSolicitud(solicitud, tiposDocumentales)}
          indicacion="Confirme o modifique el responsable que realizará la etapa de Digitalización."
          etiqueta="Responsable asignado"
          opciones={responsablesPosibles.map((u) => ({ id: u.id, texto: `${u.nombre} (${ETIQUETAS_ROL[u.roles[0]!]})` }))}
          inicial={quienHizoProduccion}
          notaDeLaEleccion="Preseleccionado automáticamente por haber realizado la etapa de Producción."
          textoDelBoton="Enviar a Digitalización"
          alCerrar={() => setEnviandoADigitalizacion(false)}
          alConfirmar={async (responsableId) => {
            try {
              await servicios.solicitudes.enviarADigitalizacion(solicitud.id, responsableId, actor)
              toast.success(`${solicitud.codigoGenerico}: enviada a Digitalización.`)
              setEnviandoADigitalizacion(false)
              navegar(rutaDe({ pantallaId: 'operaciones', filtros: { etapa: 'digitalizacion' } }))
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Digitalización.')
            }
          }}
        />
      )}
      {enviandoACalidad && solicitud && (
        <DialogoEnviarAEtapa
          titulo="Enviar a Control de Calidad"
          asunto={documentoEditado?.titulo ?? descripcionDeLaSolicitud(solicitud, tiposDocumentales)}
          indicacion="Seleccione el usuario con rol Supervisor que realizará la revisión en Control de Calidad."
          etiqueta="Supervisor asignado"
          opciones={supervisores.map((u) => ({ id: u.id, texto: u.nombre }))}
          textoDelBoton="Enviar a Control de Calidad"
          alCerrar={() => setEnviandoACalidad(false)}
          alConfirmar={async (supervisorId) => {
            try {
              await servicios.solicitudes.enviarACalidad(solicitud.id, supervisorId, actor)
              toast.success(`${solicitud.codigoGenerico}: enviada a Control de Calidad.`)
              setEnviandoACalidad(false)
              navegar(rutaDe({ pantallaId: 'operaciones', filtros: { etapa: 'calidad' } }))
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Control de Calidad.')
            }
          }}
        />
      )}
    </div>
  )
}
