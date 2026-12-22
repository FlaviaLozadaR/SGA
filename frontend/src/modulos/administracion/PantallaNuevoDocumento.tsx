import { Check, ChevronDown, FileText, Files, HardDrive, Link2, Plus, Printer, ScanLine, TriangleAlert, Undo2, Eye, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConPdf } from '@/components/comunes/ConPdf'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorDeSubtipo, SelectorDeTipo, useSelectoresDeTipo } from '@/components/comunes/SelectoresDeTipo'
import { MensajeError } from '@/components/comunes/MensajeError'
import { SelectorConBuscador } from '@/components/comunes/SelectorConBuscador'
import { descripcionDeLaSolicitud } from '../solicitudes/descripcion'
import { CasillaDestacada } from '@/components/comunes/CasillaDestacada'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { subtipoDe } from '@/lib/tiposDocumentales'
import { normalizarTexto } from '@/lib/texto'
import { BotonVolver } from '@/components/comunes/BotonVolver'
import { listarCocidos } from '../cajas/cocidos'
import { DialogoImprimirEtiquetas } from '../cajas/DialogoImprimirEtiquetas'
import { ordenarPorFamilia } from '../solicitudes/familiaDeDocumentos'
import { guardarArchivoDelRegistro, obtenerArchivoDelRegistro } from '../documentos/archivoDelRegistro'
import { descriptoresDelTipo } from '../documentos/campos'
import { sugerenciasDelOcr } from '../documentos/sugerencias'
import { LectorOcrDelDocumento, type LecturaAplicada } from './LectorOcrDelDocumento'
import type { ResultadoOcr } from '@/servicios'
import { exigePdf, textoSinResponsable, ETIQUETAS_ROL, esOperativo, motivoNoPermitidoDocumento, motivoNoPuedeRegistrarEn, type CajaYContenedor, type ClaveDeAnotacion, ETAPAS_DE_TRABAJO, cajasDeCadaEtapa, type Documento, type Proveedor, cajasParaGuardar, siguienteCodigoBarras, compartidoDeLaSolicitud, esArchivoFinal, ETIQUETAS_PROCESO_DE_CAJA, motivoCajaDeOtraGerencia, puedeEnCajas, esSupervisor, motivoCantidadIncompleta, folioDeLosPdf, motivoSinCupo, puede, solicitudSegunDocumento, etapaDeEnvioDe, type EtapaDeEnvio } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { descartarBorrador, guardarBorrador, leerBorrador } from './borradorDeDocumento'
import { columnasDelTipo, validarFilas, type ColumnaMasiva, type ContextoMasivo } from '../documentos/registroMasivo'
import { rutaDe } from '@/navegacion/destinos'
import { DialogoDevolverSolicitud } from './DialogoDevolverSolicitud'
import { CantidadDeDocumentos } from './CantidadDeDocumentos'
import { DialogoDeEnvio, ENVIOS } from './DialogoDeEnvio'
import { DialogoEnviarAEtapa } from './DialogoEnviarAEtapa'
import { ObservacionesDeEtapa } from '../solicitudes/ObservacionesDeEtapa'
import { ultimaCajaAnotada } from './SelectoresDeCaja'
import { HistorialDeTratamiento } from '../cajas/PanelLogDocumento'
import { COLOR_ETAPA, ETAPAS } from '../inicio/etapas'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PanelImagenDelDocumento } from './PanelImagenDelDocumento'
import { EstadoEnElFlujo } from './EstadoEnElFlujo'
import { EstadoEnElFlujoOcr } from './EstadoEnElFlujoOcr'
import { cajaCompleta, esFisica, etapaDeLaSolicitud, exigeCajaDeTrabajo } from '@/modelo/reglas/etapasDelFlujo'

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
 * Usa las mismas reglas del formulario de «Crear documento». El documento queda como borrador: la caja y el
 * contenedor se eligen al revisarlo. La etapa y el responsable que se muestran a la derecha son informativos: la etapa se
 * actualiza sola según el avance, y el responsable es el de la solicitud.
 */
/** Lo que ya está guardado en un documento, puesto en las casillas del formulario (las fechas, dd/mm/aaaa; el proveedor, por su nombre). */
function valoresDeDocumento(documento: Documento, columnas: readonly ColumnaMasiva[], proveedores: readonly Proveedor[]): Record<string, string> {
  const valores: Record<string, string> = {}
  for (const c of columnas) {
    if (c.id === 'cantidadPaginas') continue
    if (c.id.startsWith('valoresCampos.')) valores[c.id] = documento.valoresCampos[c.id.slice('valoresCampos.'.length)] ?? ''
    else if (c.id === 'proveedorId') valores[c.id] = proveedores.find((p) => p.id === documento.proveedorId)?.nombre ?? ''
    else if (c.id === 'fechaInicio' || c.id === 'fechaFinal') valores[c.id] = documento[c.id] ? formatearFecha(documento[c.id]) : ''
    else valores[c.id] = String((documento as unknown as Record<string, unknown>)[c.id] ?? '')
  }
  return valores
}

const ENVIOS_ETAPA: Record<EtapaDeEnvio, string> = { en_proceso: 'Producción', en_calidad: 'Control de Calidad', en_digitalizacion: 'Digitalización', completada: 'Archivo' }

export function PantallaNuevoDocumento() {
  const actor = useActor()
  // Desde Operaciones se llega con la solicitud y el documento ya elegidos.
  const [parametros] = useSearchParams()
  const solicitudPedida = parametros.get('solicitud')
  const documentoPedido = parametros.get('documento')
  // De qué pantalla se llegó, para poder volver a ella.
  const desde = parametros.get('desde')
  const pestanaDeOrigen = parametros.get('pestana')
  const prestamoDeOrigen = parametros.get('prestamo')
  // La misma pantalla, con la lectura OCR: se sube el archivo y sus datos llegan a las casillas.
  const ocrPedido = parametros.get('ocr') === '1'
  const [conOcr, setConOcr] = useState(ocrPedido)
  useEffect(() => setConOcr(ocrPedido), [ocrPedido])
  // Con el OCR a la vista, la lista de documentos de la solicitud se esconde para dejar sitio al visor y al formulario.
  const [listaAbierta, setListaAbierta] = useState(false)
  const [archivoOcr, setArchivoOcr] = useState<File | null>(null)
  // Solo manda el tipo que la persona eligió; el que viene puesto de entrada lo puede cambiar la lectura.
  const [tipoDeLaPersona, setTipoDeLaPersona] = useState(false)
  // Lo que puso la última lectura: al subir otro archivo se reemplaza, pero lo que la persona cambió se queda.
  const puestoPorOcr = useRef<Record<string, string>>({})
  // Con qué seguridad leyó el OCR cada campo: «confiable» o «revisar». Sirve para marcarlos en el formulario.
  const [nivelesOcr, setNivelesOcr] = useState<Record<string, 'confiable' | 'revisar'>>({})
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
  const [valores, setValores] = useState<Record<string, string>>({})
  // Documento físico: la caja de cada etapa.
  const [cajas, setCajas] = useState<Partial<Record<ClaveDeAnotacion, CajaYContenedor>>>({})
  // El folio: la cantidad de documentos de la solicitud. Como la caja, es el mismo para todos.
  const [folio, setFolio] = useState('')
  // La caja, el contenedor y el folio solo se exigen al querer pasar de etapa, no al guardar.
  const [avanzando, setAvanzando] = useState(false)
  const compartidoDe = useRef('')
  // En lo digital el folio sale solo (la cantidad de documentos); aquí queda lo que se escriba para corregirlo. `null`: sin tocar.
  const [folioDigital, setFolioDigital] = useState<string | null>(null)
  // La casilla «Verificación de Control de Calidad conforme»: una sola, de toda la solicitud.
  const [conforme, setConforme] = useState(false)
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [enviandoACalidad, setEnviandoACalidad] = useState(false)
  const [enviandoADigitalizacion, setEnviandoADigitalizacion] = useState(false)
  const [enviandoAlArchivo, setEnviandoAlArchivo] = useState(false)
  const [terminandoIngreso, setTerminandoIngreso] = useState(false)
  const [devolviendo, setDevolviendo] = useState(false)
  const [imprimiendo, setImprimiendo] = useState(false)
  const [pestana, setPestana] = useState<'datos' | 'imagen' | 'historial'>(parametros.get('ver') === 'imagen' ? 'imagen' : 'datos')
  const [error, setError] = useState<unknown>(null)

  const solicitudes = useMemo(
    // Un Auxiliar ve solo sus solicitudes (las que tiene asignadas, ya ingresadas) para hacer su propio seguimiento; el Supervisor y el Administrador ven todas.
    () =>
      (consulta.datos?.solicitudes ?? []).filter(
        (s) => s.id === solicitudPedida || (s.estado !== 'cancelada' && motivoNoPuedeRegistrarEn(s, actor) === null && (actor.rol !== 'auxiliar' || s.responsableId === actor.usuarioId || (s.repartida && consulta.datos!.documentos.some((d) => d.solicitudId === s.id && d.responsableDeEtapaId === actor.usuarioId)))),
      ),
    [consulta.datos, actor, solicitudPedida],
  )
  const solicitudBase = solicitudes.find((s) => s.id === solicitudId)
  // Todos los documentos de una solicitud son de su gerencia: una caja no puede mezclar gerencias.
  // En una repartida, la etapa y el responsable son los del documento abierto.
  const solicitud = solicitudBase && solicitudSegunDocumento(solicitudBase, consulta.datos?.documentos.find((d) => d.id === documentoId && d.solicitudId === solicitudId))
  // Lo escrito sin guardar se conserva aunque se actualice la página. Solo cuenta lo que la persona tocó.
  const tocado = useRef(false)
  const descartar = () => {
    tocado.current = false
    descartarBorrador(actor.usuarioId)
  }
  // Al entrar, ya viene elegida la última solicitud recibida; después se puede cambiar.
  const eligioPorDefecto = useRef(false)
  useEffect(() => {
    if (eligioPorDefecto.current || solicitudes.length === 0) return
    eligioPorDefecto.current = true
    // Si quedó algo escrito sin guardar en esta misma dirección, se vuelve a donde estaba.
    const borrador = leerBorrador(actor.usuarioId, window.location.search)
    const documentos = consulta.datos?.documentos ?? []
    if (borrador && solicitudes.some((s) => s.id === borrador.solicitudId) && (borrador.documentoId === '' || documentos.some((d) => d.id === borrador.documentoId))) {
      tocado.current = true
      // Se marcan como ya cargados, para que lo guardado antes no pise lo escrito.
      autoElegida.current = borrador.solicitudId
      cargadoDe.current = borrador.documentoId
      compartidoDe.current = `${borrador.solicitudId}:${documentos.find((d) => d.id === borrador.documentoId)?.estado === 'publicado' ? borrador.documentoId : ''}`
      setSolicitudId(borrador.solicitudId)
      setDocumentoId(borrador.documentoId)
      setTipoId(borrador.tipoId)
      setTipoDeLaPersona(borrador.tipoDeLaPersona)
      setValores(borrador.valores)
      setCajas(borrador.cajas)
      setFolio(borrador.folio)
      setFolioDigital(borrador.folioDigital)
      toast.info('Se recuperó lo que no habías guardado.')
      return
    }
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
  useEffect(() => {
    if (!tocado.current || !solicitudId) return
    guardarBorrador(actor.usuarioId, { direccion: window.location.search, solicitudId, documentoId, tipoId, tipoDeLaPersona, valores, cajas, folio, folioDigital })
  }, [actor.usuarioId, solicitudId, documentoId, tipoId, tipoDeLaPersona, valores, cajas, folio, folioDigital])
  const selectoresDeTipo = useSelectoresDeTipo(tiposDisponibles, tipoId, (id) => {
    tocado.current = true
    setTipoDeLaPersona(true)
    setTipoId(id)
    const descripcion = valores.titulo
    limpiar()
    // La descripción no depende del tipo: se queda.
    if (descripcion) setValores({ titulo: descripcion })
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

  const responsable = solicitud?.responsableId ? (usuarios.find((u) => u.id === solicitud.responsableId)?.nombre ?? 'Usuario desconocido') : solicitud ? textoSinResponsable(solicitud) : 'Sin asignar'

  const documentoEditado = documentosDeLaSolicitud.find((d) => d.id === documentoId)
  /** Se edita hasta Calidad; y en Control de Calidad, quien revisa (el Supervisor) corrige lo que vea mal. */
  const seEdita = (d: Documento) => Boolean(solicitudBase) && motivoNoPermitidoDocumento(d, solicitudBase!, actor) === null
  // Si el documento abierto no se puede cambiar, se dice por qué: nunca se abre otro en su lugar.
  const motivoSoloLectura = solicitudBase && documentoEditado ? motivoNoPermitidoDocumento(documentoEditado, solicitudBase, actor) : null

  /** Elegir uno de los documentos que ya tiene la solicitud (o «nuevo»): sus datos vuelven a las casillas. */
  function elegirDocumento(id: string) {
    descartar()
    setPestana('datos')
    setIntentado(false)
    setError(null)
    setArchivoOcr(null)
    if (conOcr && id !== '') void obtenerArchivoDelRegistro(id).then((archivo) => archivo && setArchivoOcr(archivo))
    if (id === '') {
      setDocumentoId('')
      cargadoDe.current = ''
      setValores({})
      return
    }
    const documento = documentosDeLaSolicitud.find((d) => d.id === id)
    if (!documento) return
    setDocumentoId(id)
    setTipoId(documento.tipoDocumentalId)
    cargadoDe.current = ''
  }

  // Al elegir una solicitud que ya tiene documentos por completar, se abre el primero para seguir donde se quedó.
  useEffect(() => {
    if (!solicitudId || !consulta.datos || autoElegida.current === solicitudId) return
    autoElegida.current = solicitudId
    const pedido = documentosDeLaSolicitud.find((d) => d.id === documentoPedido)
    // Con OCR se viene a cargar un documento nuevo: no se abre uno que ya existe.
    // Quien solo mira ve el primero.
    const pendiente = pedido ?? (conOcr ? undefined : (documentosDeLaSolicitud.find(seEdita) ?? documentosDeLaSolicitud[0]))
    if (pendiente) elegirDocumento(pendiente.id)
    // Desde la lista de PDF de Seguimiento se viene a ver la imagen.
    if (pendiente && parametros.get('ver') === 'imagen') setPestana('imagen')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudId, consulta.datos])

  // Con el tipo del documento ya puesto, sus datos se cargan una sola vez.
  useEffect(() => {
    if (!documentoEditado || cargadoDe.current === documentoEditado.id || tipo?.id !== documentoEditado.tipoDocumentalId) return
    cargadoDe.current = documentoEditado.id
    setValores(valoresDeDocumento(documentoEditado, columnas, proveedores))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentoEditado, tipo, columnas])

  // Lo que la solicitud ya tiene anotado (caja, contenedor y folio) aparece al elegirla.
  // Si parte de la solicitud ya pasó al Archivo, cada lado muestra lo suyo: el que pasó, su caja; los pendientes, la de ellos.
  const pendientes = documentosDeLaSolicitud.filter((d) => d.estado !== 'publicado')
  /** Su tipo y el formato dicen si el PDF es obligatorio. */
  const faltaPdf = (d: { tipoDocumentalId: string } | undefined) => exigePdf(tiposDocumentales.find((t) => t.id === d?.tipoDocumentalId), solicitud?.formato ?? 'fisico')
  const yaPaso = documentoEditado?.estado === 'publicado' && solicitudBase?.estado !== 'completada'
  useEffect(() => {
    const suyo = documentoEditado?.estado === 'publicado' ? documentoEditado : undefined
    const clave = `${solicitudId}:${suyo?.id ?? ''}`
    if (!solicitudId || !consulta.datos || compartidoDe.current === clave) return
    compartidoDe.current = clave
    const base = suyo ? [suyo] : pendientes.length > 0 ? pendientes : documentosDeLaSolicitud
    const compartido = compartidoDeLaSolicitud(base)
    setCajas({ ...compartido.cajas, ...cajasDeCadaEtapa(base) })
    setFolio(compartido.folio ?? '')
    setFolioDigital(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solicitudId, consulta.datos, documentoId])

  function elegirSolicitud(id: string) {
    descartar()
    setSolicitudId(id)
    setDocumentoId('')
    cargadoDe.current = ''
    autoElegida.current = ''
    setTipoId('')
    setTipoDeLaPersona(false)
    setArchivoOcr(null)
    compartidoDe.current = ''
    setCajas({})
    setFolio('')
    limpiar()
  }
  function limpiar() {
    puestoPorOcr.current = {}
    setValores({})
    setAvanzando(false)
    setIntentado(false)
    setError(null)
  }
  /** «Usar OCR»: abre la lectura del archivo. Es para un documento nuevo: si había uno abierto, se pasa a uno nuevo. */
  function activarOcr() {
    if (documentoEditado) elegirDocumento('')
    setConOcr(true)
  }
  /** Se deja de usar el OCR: lo que la lectura ya puso en las casillas se queda. */
  function dejarElOcr() {
    setConOcr(false)
    setArchivoOcr(null)
    puestoPorOcr.current = {}
  }
  function poner(id: string, valor: string) {
    tocado.current = true
    setValores((actuales) => ({ ...actuales, [id]: valor }))
  }

  const enCalidad = useMemo(() => new Set((consulta.datos?.documentos ?? []).filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)), [consulta.datos])
  const etapaActual = solicitud ? (yaPaso ? 'archivo' : etapaDeLaSolicitud(solicitud, solicitud.repartida ? new Set<string>() : enCalidad)) : null
  const fisico = solicitud ? esFisica(solicitud) : false
  // La etapa de trabajo actual empieza con la última caja anotada; se puede dejar o cambiar. Lo que quede es «donde está hoy».
  const etapaDeTrabajo = ETAPAS_DE_TRABAJO.find((e) => e === etapaActual)
  // Lo físico anota caja, contenedor y folio en cada una de sus etapas; lo digital no usa caja.
  const etapaConCaja = fisico ? etapaDeTrabajo : undefined
  // Solo valen las cajas de la gerencia del registro: si lo anotado antes es de otra, no se muestra ni se guarda.
  const cajasPropias = (Object.entries(cajas) as [ClaveDeAnotacion, CajaYContenedor][]).filter(
    ([, valor]) => !motivoCajaDeOtraGerencia(consulta.datos?.cajasCreadas ?? [], [valor.caja], solicitudBase?.gerenciaId ?? ''),
  )
  const cajasDeLaGerencia: Partial<Record<ClaveDeAnotacion, CajaYContenedor>> = Object.fromEntries(cajasPropias)
  const deEstaEtapa = etapaConCaja ? (cajasDeLaGerencia[etapaConCaja] ?? cajasDeLaGerencia.trabajo) : undefined
  const cajasVisibles: Partial<Record<ClaveDeAnotacion, CajaYContenedor>> = etapaConCaja && deEstaEtapa ? { ...cajasDeLaGerencia, [etapaConCaja]: deEstaEtapa, trabajo: deEstaEtapa } : cajasDeLaGerencia
  const cajasGuardadas = cajasParaGuardar(cajasVisibles)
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
      .filter((c) => c.estado !== 'cerrada' && !c.cierre && c.gerenciaId === solicitudBase?.gerenciaId)
      .map((c) => ({
        numero: c.numero,
        contenedores: cocidos.filter((k) => k.cajaId === c.id).map((k) => k.texto),
        detalle: `${ETIQUETAS_PROCESO_DE_CAJA[c.proceso]}${c.ubicacion ? ` · Ubicación ${c.ubicacion}` : ''}`,
      }))
      .sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
  }, [consulta.datos, solicitudBase?.gerenciaId])
  // Lo físico anota el folio en cada etapa; en lo digital es la cantidad de documentos y no se escribe.
  const pideFolio = exigeCajaDeTrabajo(fisico, etapaActual)
  const exigidas: ClaveDeAnotacion[] = pideFolio && etapaConCaja ? [etapaConCaja] : []
  // Con PDF cargados el folio es la suma de sus páginas y, en las físicas, no se escribe.
  const folioDePaginas = folioDeLosPdf(documentosDeLaSolicitud)
  const folioValido = /^[1-9]\d*$/.test((folioDePaginas ?? folio).trim())
  const folioAutomatico = String(documentosDeLaSolicitud.length)
  const folioDeLoDigital = folioDigital ?? solicitudBase?.folioCorregido ?? folioDePaginas ?? folioAutomatico
  const cajaFalta = Boolean(solicitud && (exigidas.some((clave) => !cajaCompleta(cajasVisibles[clave])) || (pideFolio && !folioValido)))

  const [buscado, setBuscado] = useState('')
  const documentosVisibles = documentosDeLaSolicitud.filter((d) => normalizarTexto(`${d.codigoDocumento ?? ''} ${d.codigoBarras} ${d.titulo}`).includes(normalizarTexto(buscado)))
  const faltaDescripcion = (valores.titulo ?? '').trim() === ''
  /** Con la entrega completa no se agregan documentos: solo se corrigen los que ya están. */
  const sinCupo = solicitudBase && !documentoEditado ? motivoSinCupo(solicitudBase, documentosDeLaSolicitud.length) : null

  // Etiquetas: solo de lo físico, y solo de lo ya registrado (el código de barras se asigna al guardar).
  const paraEtiquetar = ordenarPorFamilia(documentosDeLaSolicitud.filter((d) => d.formato === 'fisico'))
  const botonImprimir = solicitudBase?.formato === 'fisico' && (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Imprimir etiquetas"
      onClick={() => setImprimiendo(true)}
      disabled={paraEtiquetar.length === 0}
      title={paraEtiquetar.length === 0 ? 'Guarda un documento para poder imprimir su etiqueta.' : 'Imprimir etiquetas'}
    >
      <Printer aria-hidden />
    </Button>
  )
  // Enviar solo algunos: se marcan en la lista y van juntos los que están en la misma etapa.
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set())
  const [enviandoMarcados, setEnviandoMarcados] = useState(false)
  useEffect(() => setMarcados(new Set()), [solicitudId])
  const etapaParaEnviar = (d: Documento): EtapaDeEnvio | null => {
    const etapa = etapaDeEnvioDe(d)
    if (!solicitudBase || !etapa || !ENVIOS[etapa]) return null
    const suya = solicitudSegunDocumento(solicitudBase, d)
    // Lo que sigue en Ingreso todavía no se envía.
    if (etapa === 'en_proceso' && !solicitudBase.repartida && solicitudBase.estado !== 'en_proceso') return null
    if (esSupervisor(actor.rol)) return etapa
    return etapa !== 'en_calidad' && actor.rol === 'auxiliar' && suya.responsableId === actor.usuarioId ? etapa : null
  }
  const documentosMarcados = documentosDeLaSolicitud.filter((d) => marcados.has(d.id) && etapaParaEnviar(d))
  const etapaMarcada = documentosMarcados[0] ? etapaParaEnviar(documentosMarcados[0]) : null
  const marcables = documentosVisibles.filter((d) => {
    const etapa = etapaParaEnviar(d)
    return etapa && (!etapaMarcada || etapa === etapaMarcada)
  })
  const todosMarcados = marcables.length > 0 && marcables.every((d) => marcados.has(d.id))
  const alternarMarcado = (id: string) =>
    setMarcados((antes) => {
      const despues = new Set(antes)
      if (!despues.delete(id)) despues.add(id)
      return despues
    })
  /** Marcar todos: los de la misma etapa que ya está marcada o, si no hay ninguno, los de la etapa del primero. */
  const marcarTodos = () => {
    if (todosMarcados) return setMarcados(new Set())
    const etapa = etapaMarcada ?? (marcables[0] ? etapaParaEnviar(marcables[0]) : null)
    setMarcados(new Set(marcables.filter((d) => etapaParaEnviar(d) === etapa).map((d) => d.id)))
  }
  /** Sin la cantidad exacta de documentos no se pasa de etapa: lo avisa antes de abrir la ventana de envío. */
  async function faltaLaCantidad(): Promise<boolean> {
    if (!solicitudBase) return false
    const registrados = (await listarTodo(servicios.documentos)).filter((d) => d.solicitudId === solicitudBase.id && d.estado !== 'anulado').length
    const motivo = motivoCantidadIncompleta(solicitudBase, registrados)
    if (motivo) toast.error(motivo)
    return motivo !== null
  }
  async function enviarMarcados() {
    // Lo que se esté editando se guarda antes, para que no quede atrás.
    if (documentoEditado && marcados.has(documentoEditado.id) && !motivoSoloLectura && !(await guardar(false, true))) {
      return void toast.error('Completa lo marcado en rojo antes de enviar.')
    }
    if (await faltaLaCantidad()) return
    setEnviandoMarcados(true)
  }
  const enControlDeCalidad = solicitud?.estado === 'en_calidad'
  /** El Supervisor verifica la solicitud completa, una sola vez. */
  const verificando = enControlDeCalidad && esSupervisor(actor.rol)
  const verificacion = solicitud?.verificacionDeCalidad ?? null
  useEffect(() => setConforme(Boolean(verificacion)), [solicitudId, verificacion?.fecha]) // eslint-disable-line react-hooks/exhaustive-deps

  async function guardar(agregarOtro: boolean, paraAvanzar = false): Promise<boolean> {
    setIntentado(true)
    setAvanzando(paraAvanzar)
    setError(null)
    if (!validada?.datos || faltaDescripcion || (paraAvanzar && cajaFalta)) return false
    setGuardando(true)
    try {
      // Si se corrige un documento que ya existe, se conserva lo que este formulario no toca (título, páginas, caja física, etc.).
      const conservado = documentoEditado
        ? {
            documentoPadreId: documentoEditado.documentoPadreId,
            codigoDocumento: documentoEditado.codigoDocumento,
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
      // El archivo se queda en este computador, para que Digitalización lo tome sin volver a subirlo.
      if (conOcr && archivoOcr) await guardarArchivoDelRegistro(guardado.id, archivoOcr).catch(() => toast.error('El documento se guardó, pero no se pudo conservar el archivo.'))
      // Digital: si el folio se escribió a mano, queda anotado; igual a la cuenta (o vacío), vuelve a ser automático.
      if (solicitud && !fisico && folioDigital !== null) {
        const cantidad = folioDePaginas ?? String(documentosDeLaSolicitud.length + (documentoEditado ? 0 : 1))
        const escrito = folioDigital.trim()
        await servicios.solicitudes.corregirFolio(solicitud.id, escrito === '' || escrito === cantidad ? null : escrito, actor)
        setFolioDigital(null)
      }
      // Ya está guardado: no queda nada que recuperar.
      descartar()
      toast.success(documentoEditado ? `Documento ${guardado.codigoBarras}: cambios guardados.` : `Documento ${guardado.codigoBarras} guardado como borrador.`)
      if (agregarOtro) {
        limpiar()
        setDocumentoId('')
        setArchivoOcr(null)
        cargadoDe.current = ''
      } else {
        // Se queda en el documento guardado, para seguir completándolo.
        cargadoDe.current = guardado.id
        setDocumentoId(guardado.id)
      }
      if (verificando && solicitud && conforme !== Boolean(verificacion)) await servicios.solicitudes.verificarCalidad(solicitud.id, conforme, actor)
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
  const puedeEnviarACalidad = Boolean(solicitud && documentoEditado && solicitud.estado === 'en_proceso' && (esSupervisor(actor.rol) || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)))
  const supervisores = usuarios.filter((u) => u.activo && u.roles.includes('colaborador'))

  /** Control de Calidad → Digitalización: la pasa el Supervisor que revisó. */
  const puedeEnviarADigitalizacion = Boolean(solicitud && documentoEditado && solicitud.estado === 'en_calidad' && esSupervisor(actor.rol))
  const responsablesPosibles = usuarios.filter((u) => u.activo && u.roles.some(esOperativo))
  // Quien trabajó la solicitud en Producción: lo que quedó anotado al enviarla a Calidad o, si no, quien registró el documento.
  const candidatoDeProduccion = solicitud?.responsableDeProduccionId ?? documentoEditado?.gestorId ?? ''
  const quienHizoProduccion = responsablesPosibles.some((u) => u.id === candidatoDeProduccion) ? candidatoDeProduccion : ''

  /** Digitalización → Archivo: la pasa quien digitalizó (el responsable) o el Supervisor. */
  const puedeEnviarAlArchivo = Boolean(solicitud && documentoEditado && !yaPaso && solicitud.estado === 'en_digitalizacion' && (esSupervisor(actor.rol) || (actor.rol === 'auxiliar' && solicitud.responsableId === actor.usuarioId)))
  const quienDigitaliza = responsablesPosibles.some((u) => u.id === solicitud?.responsableId) ? (solicitud?.responsableId ?? '') : ''

  async function cargarPdf(documento: Documento, archivo: File, paginas: number | null) {
    const cargado = await servicios.documentos.cargarPdf(documento.id, { nombre: archivo.name, tamano: archivo.size, paginas }, actor)
    consulta.reintentar()
    return cargado
  }

  async function quitarPdf(documento: Documento) {
    await servicios.documentos.quitarPdf(documento.id, actor)
    consulta.reintentar()
  }

  async function continuarAlArchivo() {
    if (!(await guardar(false, true))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios y lo que pide la etapa en el panel de la derecha) para continuar.')
      return
    }
    // Con varios documentos pendientes pueden pasar otros: la ventana dice a cuáles les falta el PDF.
    if (pendientes.length <= 1 && !documentoEditado?.pdf && faltaPdf(documentoEditado)) {
      toast.error('Carga el PDF del documento en la pestaña Imagen antes de enviarlo al Archivo.')
      setPestana('imagen')
      return
    }
    if (await faltaLaCantidad()) return
    setEnviandoAlArchivo(true)
  }

  async function continuarADigitalizacion() {
    if (!(await guardar(false, true))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios y lo que pide la etapa en el panel de la derecha) para continuar.')
      return
    }
    if (!conforme) {
      toast.error('Marca la verificación de Control de Calidad antes de continuar.')
      return
    }
    if (await faltaLaCantidad()) return
    setEnviandoADigitalizacion(true)
  }

  async function continuarACalidad() {
    // Primero se guardan los cambios; si falta algo obligatorio, se marca en rojo y no avanza.
    if (!(await guardar(false, true))) {
      toast.error('Completa lo marcado en rojo (campos obligatorios y lo que pide la etapa en el panel de la derecha) para continuar.')
      return
    }
    if (await faltaLaCantidad()) return
    setEnviandoACalidad(true)
  }

  /** Pone en las casillas lo que se leyó. Lo que la persona ya escribió no se pisa. */
  function aplicarLectura(resultado: ResultadoOcr): LecturaAplicada {
    tocado.current = true
    const reconocido = tiposDisponibles.find((t) => t.id === resultado.tipoDocumentalId)
    const usado = tipoDeLaPersona ? tipo : (reconocido ?? tipo)
    const descriptores = descriptoresDelTipo(usado, campos)
    const { porClave, sinAplicar } = sugerenciasDelOcr(resultado, descriptores, proveedores)
    const cambioDeTipo = Boolean(usado && usado.id !== tipoId)
    if (usado && cambioDeTipo) setTipoId(usado.id)
    const anterior = puestoPorOcr.current
    const nuevos: Record<string, string> = {}
    puestoPorOcr.current = nuevos
    setNivelesOcr(Object.fromEntries(Object.values(porClave).flatMap((s) => (s ? [[s.clave, s.nivel === 'revisar' ? 'revisar' : 'confiable'] as const] : []))))
    setValores((actuales) => {
      const siguientes: Record<string, string> = cambioDeTipo ? (actuales.titulo ? { titulo: actuales.titulo } : {}) : { ...actuales }
      for (const [clave, valor] of Object.entries(anterior)) if (siguientes[clave] === valor) delete siguientes[clave]
      for (const sugerencia of Object.values(porClave)) {
        if (!sugerencia || (siguientes[sugerencia.clave] ?? '').trim() !== '') continue
        // El proveedor se elige por su nombre.
        const valor = descriptores.find((d) => d.clave === sugerencia.clave)?.control === 'proveedor' ? (proveedores.find((p) => p.id === sugerencia.valor)?.nombre ?? '') : sugerencia.valor
        siguientes[sugerencia.clave] = valor
        nuevos[sugerencia.clave] = valor
      }
      if (resultado.paginas.length > 0 && !Number(siguientes.cantidadPaginas)) {
        siguientes.cantidadPaginas = String(resultado.paginas.length)
        nuevos.cantidadPaginas = siguientes.cantidadPaginas
      }
      return siguientes
    })
    return { sugerencias: porClave, sinAplicar, etiquetas: Object.fromEntries(descriptores.map((d) => [d.clave, d.etiqueta])) }
  }

  /** Ingreso dura hasta que se decide terminarlo, con los documentos que se hayan registrado. */
  const enIngreso = Boolean(solicitud && (solicitud.estado === 'recibida' || solicitud.estado === 'asignada'))
  const puedeTerminarIngreso = enIngreso && documentosDeLaSolicitud.length > 0 && puede('registrar_documentos', actor.rol)
  /** En Control de Calidad, con demasiados errores el Supervisor devuelve la solicitud completa. */
  const puedeDevolver = solicitud?.estado === 'en_calidad' && esSupervisor(actor.rol)

  async function pedirTerminarIngreso() {
    // Lo que se esté editando se guarda primero; algo escrito y sin guardar no se deja atrás.
    if (documentoEditado && !motivoSoloLectura) {
      if (!(await guardar(false, true))) return void toast.error('Completa lo marcado en rojo antes de terminar el ingreso.')
    } else if (!documentoEditado && Object.values(valores).some((v) => v.trim() !== '')) {
      return void toast.error('Tienes un documento sin guardar: guárdalo o pulsa «Limpiar» antes de terminar el ingreso.')
    }
    if (await faltaLaCantidad()) return
    setTerminandoIngreso(true)
  }

  async function terminarIngreso() {
    if (!solicitud) return
    try {
      await servicios.solicitudes.comenzarRegistro(solicitud.id, actor)
      toast.success(`${solicitud.codigoGenerico} pasó a Producción.`)
      setTerminandoIngreso(false)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo pasar a Producción.')
    }
  }

  const faltantes: string[] = []
  if (!solicitud) faltantes.push(solicitudes.length === 0 && consulta.datos ? 'No hay solicitudes por registrar: una solicitud aparece aquí cuando está asignada o en proceso.' : 'Elige la solicitud de ingreso.')
  else if (!tipo) faltantes.push('Elige el tipo documental.')

  /** Si el OCR llenó este campo y nadie lo ha cambiado: cómo lo leyó. Al editarlo, la marca se va. */
  const marcaDeOcr = (clave: string): 'confiable' | 'revisar' | null => (clave in puestoPorOcr.current && valores[clave] === puestoPorOcr.current[clave] ? (nivelesOcr[clave] ?? 'confiable') : null)
  const claseDeMarca = (marca: 'confiable' | 'revisar' | null) =>
    marca === 'revisar' ? '-m-2 rounded-lg border-l-4 border-amber-500 bg-amber-50/80 p-2' : marca === 'confiable' ? '-m-2 rounded-lg border-l-4 border-emerald-500 bg-emerald-50/80 p-2' : ''
  const etiquetaDeMarca = (marca: 'confiable' | 'revisar' | null) =>
    marca ? (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${marca === 'revisar' ? 'bg-amber-200 text-amber-950' : 'bg-emerald-200 text-emerald-950'}`}>
        <ScanLine className="size-3" aria-hidden />
        {marca === 'revisar' ? 'OCR · revisar' : 'OCR'}
      </span>
    ) : null

  /** Un campo del formulario, con su control según el tipo de dato. */
  const renderCampo = (c: (typeof columnas)[number]) => {
                      const mensaje = intentado ? errores[c.id] : undefined
                      const id = `campo-${c.id}`
                      const marca = marcaDeOcr(c.id)
                      return (
                        <div key={c.id} className={`space-y-1.5 ${claseDeMarca(marca)}`} data-ocr={marca ?? undefined}>
                          <div className="flex items-baseline justify-between gap-2">
                            <Label htmlFor={id}>
                              {c.etiqueta}
                              {c.obligatoria && <span className="text-destructive"> *</span>}
                            </Label>
                            <span className="flex items-center gap-2">
                              {etiquetaDeMarca(marca)}
                              <span className="text-xs text-muted-foreground">{NOMBRE_DEL_CONTROL[c.control]}</span>
                            </span>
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

  const ocrDividido = conOcr && pestana === 'datos'
  const bloqueDelDocumento = (
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-96 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <div className={`grid grid-cols-1 gap-6 ${ocrDividido ? '' : listaAbierta ? 'lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[18rem_minmax(0,1fr)_22rem]' : 'lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[2.5rem_minmax(0,1fr)_22rem]'} ${pestana !== 'datos' ? 'hidden' : ''}`}>
            {/* Los documentos de la solicitud, a un lado: el recuadro mide lo que ocupan y, si pasan del alto de las otras secciones, se desplazan. */}
            {ocrDividido && (
              <button
                type="button"
                aria-expanded={listaAbierta}
                onClick={() => setListaAbierta(!listaAbierta)}
                className="flex w-full items-center justify-between rounded-xl border bg-card px-4 py-2.5 text-sm font-semibold hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span>Documentos de la solicitud ({documentosDeLaSolicitud.length})</span>
                <ChevronDown className={`size-4 transition-transform ${listaAbierta ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            )}
            {/* La lista empieza plegada, para que el formulario se vea más grande. Abierta, el mismo icono queda al lado de su título. */}
            <div className={ocrDividido ? 'contents' : 'relative flex min-w-0 flex-col lg:col-span-2 2xl:col-span-1'}>
            {!ocrDividido && (
              <button
                type="button"
                aria-expanded={listaAbierta}
                aria-label={`${listaAbierta ? 'Ocultar' : 'Mostrar'} los documentos de la solicitud (${documentosDeLaSolicitud.length})`}
                title={listaAbierta ? 'Ocultar los documentos' : 'Mostrar los documentos de la solicitud'}
                onClick={() => setListaAbierta(!listaAbierta)}
                className={`grid size-10 shrink-0 place-items-center self-start rounded-lg border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${listaAbierta ? 'absolute top-3 left-3 z-10 border-primary/40 bg-primary/10' : 'bg-card hover:bg-muted/40'}`}
              >
                <Files className="size-5 text-primary" aria-hidden />
              </button>
            )}
            <div className={!listaAbierta ? 'hidden' : ocrDividido ? 'min-w-0' : 'min-w-0 2xl:relative 2xl:min-h-80 2xl:flex-1'}>
              <section className={`flex max-h-80 flex-col overflow-hidden rounded-xl border bg-card text-sm ${ocrDividido ? '' : '2xl:absolute 2xl:inset-x-0 2xl:top-0 2xl:max-h-full'}`} aria-label="Documentos de la solicitud">
                <div className="space-y-2 border-b p-4">
                  <p className={ocrDividido ? undefined : 'min-h-10 pl-11'}>
                    Documentos ya vinculados{solicitud ? <> a <strong className="font-mono text-primary">{solicitud.codigoGenerico}</strong></> : null}: <strong>{documentosDeLaSolicitud.length}</strong>
                  </p>
                  {solicitud?.estado === 'en_digitalizacion' && pendientes.length < documentosDeLaSolicitud.length && (
                    <p className="text-xs text-muted-foreground">
                      {documentosDeLaSolicitud.length - pendientes.length} de {documentosDeLaSolicitud.length} ya pasaron al Archivo.
                    </p>
                  )}
                  {solicitud && documentosDeLaSolicitud.length > 0 && documentoId !== '' && !enControlDeCalidad && solicitud.estado !== 'completada' && (
                    <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => { limpiar(); elegirDocumento('') }}>
                      <Plus aria-hidden />
                      Nuevo documento
                    </Button>
                  )}
                  {marcables.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="size-4 accent-primary" checked={todosMarcados} onChange={marcarTodos} />
                        Marcar todos
                      </label>
                      <span className="tabular-nums text-muted-foreground">{documentosMarcados.length} marcados</span>
                    </div>
                  )}
                  {etapaMarcada && (
                    <Button type="button" size="sm" className="w-full" onClick={() => void enviarMarcados()}>
                      Enviar {documentosMarcados.length} a {ENVIOS[etapaMarcada]!.destino}
                    </Button>
                  )}
                  {documentosDeLaSolicitud.length > 0 && (
                    <Input type="search" aria-label="Buscar en los documentos de la solicitud" placeholder="Buscar código o descripción…" className="h-9" value={buscado} onChange={(e) => setBuscado(e.target.value)} />
                  )}
                </div>
                {documentosDeLaSolicitud.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">{solicitud ? 'Primer documento de esta solicitud.' : 'Elige la solicitud para ver sus documentos.'}</p>
                ) : (
                  <ul className="min-h-0 flex-1 divide-y overflow-y-auto" aria-label="Documentos registrados en esta solicitud">
                    {documentosVisibles.map((d) => (
                      <li key={d.id} className={`flex border-l-4 ${d.id === documentoId ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-muted/60'}`}>
                        {etapaParaEnviar(d) && (
                          <input
                            type="checkbox"
                            className="mt-3 ml-3 size-4 shrink-0 accent-primary"
                            aria-label={`Marcar ${d.codigoDocumento ?? d.codigoBarras} para enviar`}
                            checked={marcados.has(d.id)}
                            disabled={Boolean(etapaMarcada) && etapaParaEnviar(d) !== etapaMarcada}
                            onChange={() => alternarMarcado(d.id)}
                          />
                        )}
                        <button
                          type="button"
                          aria-current={d.id === documentoId ? 'true' : undefined}
                          onClick={() => elegirDocumento(d.id)}
                          className="block w-full space-y-0.5 px-4 py-2.5 text-left"
                        >
                          <span className="block font-mono text-xs font-semibold text-primary">
                            {d.codigoDocumento ?? d.codigoBarras}
                            {d.pdf && <ConPdf />}
                          </span>
                          {d.estado === 'publicado' && solicitud?.estado !== 'completada' && (
                            <span className="inline-block rounded bg-emerald-100 px-1.5 text-[11px] font-medium text-emerald-900">{esArchivoFinal(d) ? 'Archivo Final' : 'Archivo Intermedio'}</span>
                          )}
                          <span className="line-clamp-2 text-[13px] leading-snug">{d.titulo}</span>
                          {solicitudBase?.repartida && etapaDeEnvioDe(d) && <span className="inline-block rounded bg-sky-100 px-1.5 text-[11px] font-medium text-sky-900">{ENVIOS_ETAPA[etapaDeEnvioDe(d)!]}</span>}
                        </button>
                      </li>
                    ))}
                    {documentosVisibles.length === 0 && <li className="p-4 text-xs text-muted-foreground">Ningún documento coincide.</li>}
                  </ul>
                )}
              </section>
            </div>
            </div>
            <section className="min-w-0 space-y-6 rounded-xl border bg-card p-6 self-start" aria-label="Datos del documento">
              {motivoSoloLectura && (
                <div className="flex justify-end">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                    <Eye className="size-4" aria-hidden />
                    Lectura
                  </span>
                </div>
              )}
              {/* 1. Trazabilidad */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Link2 className="size-4 text-primary" aria-hidden />
                    1. Trazabilidad — Código de solicitud de ingreso
                  </h2>
                  <span className="text-xs text-muted-foreground">Relación 1 solicitud : N documentos</span>
                </div>
                <div className="grid grid-cols-1 gap-3">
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
                  <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                    {solicitud ? (
                      <>
                        {solicitud.formato === 'digital' ? <HardDrive className="size-4 shrink-0 text-sky-700" aria-hidden /> : <FileText className="size-4 shrink-0 text-primary" aria-hidden />}
                        <span className={`font-medium ${COLOR_ORIGEN[solicitud.formato]}`}>{ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}</span>
                        <span aria-hidden>·</span>
                        <span>
                          Solicita: <span className="font-medium text-foreground">{solicitud.solicitante}</span>
                        </span>
                        <CantidadDeDocumentos key={solicitud.id} solicitud={solicitud} registrados={documentosDeLaSolicitud.length} alCambiar={consulta.reintentar} />
                      </>
                    ) : (
                      'Origen y solicitante de la solicitud'
                    )}
                  </div>
                </div>
              </div>

              {solicitud?.estado === 'en_proceso' && solicitud.devolucionDeCalidad && (
                <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <p>
                    <strong>Control de Calidad devolvió esta solicitud</strong> ({usuarios.find((u) => u.id === solicitud.devolucionDeCalidad!.porId)?.nombre ?? 'Supervisor'}): {solicitud.devolucionDeCalidad.motivo}
                  </p>
                </div>
              )}

              {/* 2. Tipo documental y gerencia */}
              <Bloqueable lectura={Boolean(motivoSoloLectura)}>
              <div className="grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-3">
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
                  <div className="flex h-11 items-center rounded-md border bg-muted/40 px-3 text-sm" title="Es la gerencia de la solicitud: todos sus documentos y su caja son de la misma">
                    {solicitud ? rutaGerencia(solicitud.gerenciaId, gerencias) : '—'}
                  </div>
                </div>
              </div>
              </Bloqueable>

              <Bloqueable lectura={Boolean(motivoSoloLectura)}>
              <div className={`space-y-1.5 ${claseDeMarca(marcaDeOcr('titulo'))}`} data-ocr={marcaDeOcr('titulo') ?? undefined}>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="descripcion-del-documento">
                    Descripción del documento <span className="text-destructive">*</span>
                  </Label>
                  {etiquetaDeMarca(marcaDeOcr('titulo'))}
                </div>
                <Input
                  id="descripcion-del-documento"
                  value={valores.titulo ?? ''}
                  onChange={(e) => poner('titulo', e.target.value)}
                  maxLength={200}
                  autoComplete="off"
                  disabled={!solicitud || Boolean(motivoSoloLectura)}
                  placeholder="Ej. Asiento contable de proveedores, octubre"
                  aria-invalid={intentado && faltaDescripcion ? true : undefined}
                  className={`h-11 ${intentado && faltaDescripcion ? 'border-destructive' : ''}`}
                />
                {intentado && faltaDescripcion && <p className="text-xs text-destructive">Escribe una descripción del documento.</p>}
              </div>
              </Bloqueable>

              {faltantes.length > 0 && (
                <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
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

              {/* Lo que ya pasó al Archivo se anuncia arriba con «Lectura»; aquí solo se explica cuando es por otra razón. */}
              {motivoSoloLectura && documentoEditado?.estado !== 'publicado' && (
                <p role="status" className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {motivoSoloLectura}
                </p>
              )}

              {/* 3. Campos de Búsqueda: solo los propios del subtipo */}
              <Bloqueable lectura={Boolean(motivoSoloLectura)}>
              {tipo && (
                <fieldset disabled={Boolean(motivoSoloLectura)} className="min-w-0 space-y-4 border-t pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">
                      3. Campos de Búsqueda — {subtipoDe(tipo)} ({delTipo.length})
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      Los campos con <span className="text-destructive">*</span> son obligatorios
                    </span>
                  </div>
                  {delTipo.length === 0 && <p className="text-sm text-muted-foreground">Este tipo documental todavía no tiene campos propios.</p>}
                  <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
                    {delTipo.map(renderCampo)}
                  </div>

                  {intentado && (hayErrores || faltaDescripcion || (avanzando && cajaFalta)) && (
                    <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                      <p>No se puede guardar todavía: corrige los campos marcados.</p>
                    </div>
                  )}
                  {intentado && vacia && !hayErrores && <p className="text-sm text-destructive">Llena al menos un campo del documento.</p>}
                  {error != null && <MensajeError error={error} />}
                  {sinCupo && (
                    <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      {sinCupo}
                    </p>
                  )}

                  {verificando && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
                      <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={conforme} onChange={(e) => setConforme(e.target.checked)} />
                      <span className="space-y-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          Verificación de Control de Calidad conforme
                          {verificacion && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
                              <Check className="size-3" aria-hidden />
                              Verificado
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {verificacion
                            ? `La verificó ${usuarios.find((u) => u.id === verificacion.porId)?.nombre ?? 'un Supervisor'}.`
                            : `Marca la casilla para certificar que la solicitud completa (${documentosDeLaSolicitud.length} ${documentosDeLaSolicitud.length === 1 ? 'documento' : 'documentos'}) está conforme, y pulsa «Guardar cambios» o «Continuar».`}
                        </span>
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                    {!motivoSoloLectura && botonImprimir}
                    {!enControlDeCalidad && (
                      <>
                        <Button type="button" variant="outline" onClick={() => { limpiar(); descartar() }} disabled={guardando}>
                          Limpiar
                        </Button>
                        <Button type="button" variant="outline" className="border-primary text-primary" onClick={() => void guardar(true)} disabled={guardando || Boolean(sinCupo)}>
                          Guardar y agregar otro
                        </Button>
                      </>
                    )}
                    {puedeDevolver && (
                      <Button type="button" variant="outline" className="border-destructive text-destructive" onClick={() => setDevolviendo(true)} disabled={guardando}>
                        <Undo2 aria-hidden />
                        Devolver al Auxiliar
                      </Button>
                    )}
                    <Button type="button" onClick={() => void guardar(false)} disabled={guardando || Boolean(sinCupo)}>
                      {guardando ? 'Guardando…' : documentoEditado ? 'Guardar cambios' : 'Guardar documento'}
                    </Button>
                    {puedeTerminarIngreso && (
                      <Button type="button" className="bg-sky-700 text-white hover:bg-sky-800" onClick={() => void pedirTerminarIngreso()} disabled={guardando}>
                        Terminar ingreso y pasar a Producción
                      </Button>
                    )}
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
                </fieldset>
              )}
              </Bloqueable>
              {/* En modo lectura el formulario no responde: imprimir las etiquetas sigue disponible, aparte. */}
              {motivoSoloLectura && botonImprimir && <div className="flex justify-end">{botonImprimir}</div>}
              {imprimiendo && <DialogoImprimirEtiquetas documentos={paraEtiquetar} alCerrar={() => setImprimiendo(false)} />}
            </section>

            {/* 4. Estado en el flujo y responsable */}
            <div className="min-w-0 self-start">
            {(() => {
              const Panel = ocrDividido ? EstadoEnElFlujoOcr : EstadoEnElFlujo
              return (
            <Panel
              codigoSolicitud={solicitud?.codigoGenerico ?? null}
              etapaActual={etapaActual}
              fisico={fisico}
              cajas={cajasVisibles}
              alCambiarCaja={(clave, campo, valor) =>
                {
                tocado.current = true
                setCajas((actuales) => ({ ...actuales, [clave]: { caja: '', contenedor: '', ...(actuales[clave] ?? (clave === etapaDeTrabajo ? actuales.trabajo : undefined)), [campo]: valor } }))
                }
              }
              exigidas={exigidas}
              opcionesDeCaja={opcionesDeCaja}
              puedeCrearCajas={puedeEnCajas('crear', actor.rol, actor.esReemplazo)}
              gerenciaDeLaSolicitud={solicitudBase?.gerenciaId ?? null}
              alCrearCaja={() => consulta.reintentar()}
              codigoDeBarras={codigoDeBarras}
              folio={solicitud && !fisico ? folioDeLoDigital : (folioDePaginas ?? folio)}
              pdfDelFolio={folioDePaginas ? { conPdf: documentosDeLaSolicitud.filter((d) => d.pdf).length, total: documentosDeLaSolicitud.length } : null}
              alCambiarFolio={(valor: string) => {
                tocado.current = true
                if (solicitud && !fisico) setFolioDigital(valor)
                else setFolio(valor)
              }}
              destinoDeArchivo={documentoEditado?.estado === 'publicado' ? (esArchivoFinal(documentoEditado) ? 'CE' : 'AI') : null}
              intentado={intentado && avanzando}
              totalDocumentos={documentosDeLaSolicitud.length}
              responsable={responsable}
              totalCampos={tipo ? delTipo.length : null}
            />
              )
            })()}
            </div>
          </div>
        )}
      </EstadoBloque>
  )

  return (
    <div className="space-y-6">
      {desde === 'operaciones' && <BotonVolver a={rutaDe({ pantallaId: 'operaciones', filtros: pestanaDeOrigen ? { etapa: pestanaDeOrigen } : {} })}>Volver a Operaciones</BotonVolver>}
      {desde === 'prestamos' && <BotonVolver a={rutaDe({ pantallaId: 'prestamos', filtros: prestamoDeOrigen ? { prestamo: prestamoDeOrigen } : {} })}>Volver a Préstamos</BotonVolver>}
      {desde === 'archivo' && <BotonVolver a={rutaDe({ pantallaId: 'archivo-final' })}>Volver a Archivo Final</BotonVolver>}
      {desde === 'entrega' && <BotonVolver a={rutaDe({ pantallaId: 'entrega-documental' })}>Volver a Entrega documental</BotonVolver>}
      {desde === 'busqueda' && <BotonVolver a={rutaDe({ pantallaId: 'busqueda-repositorio' })}>Volver a Búsqueda</BotonVolver>}
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          {conOcr ? 'Nuevo documento con lectura OCR' : 'Nuevo documento (catalogación operativa)'}
        </h1>
        <p className="text-sm text-muted-foreground">Una misma solicitud de ingreso puede contener varios tipos documentales. Selecciona la solicitud y el tipo documental.</p>
      </div>

      {(
        <div className="flex flex-wrap items-end justify-between gap-3 border-b">
        <div role="tablist" aria-label="Documento" className="flex gap-1">
          {(['datos', 'imagen', 'historial'] as const).map((id) => {
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={pestana === id}
                onClick={() => setPestana(id)}
                className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium transition-colors ${pestana === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                {id === 'datos' ? 'Datos del documento' : id === 'imagen' ? 'Imagen' : 'Historial de Tratamiento'}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 pb-2">
          {pestana === 'datos' && !motivoSoloLectura && (
            <Button type="button" variant={conOcr ? 'secondary' : 'outline'} size="sm" onClick={conOcr ? dejarElOcr : activarOcr}>
              {conOcr ? <X aria-hidden /> : <ScanLine aria-hidden />}
              {conOcr ? 'Dejar de usar OCR' : 'Usar OCR'}
            </Button>
          )}
          {solicitud && <ObservacionesDeEtapa key={solicitud.id} solicitudId={solicitud.id} />}
        </div>
        </div>
      )}

      {pestana === 'historial' && (documentoEditado ? <HistorialDeTratamiento
        documento={documentoEditado}
        solicitud={solicitud?.codigoGenerico.replace(/^SOL-/, '') ?? ''}
        etapa={ETAPAS.find((e) => e.id === (etapaActual === 'produccion' ? 'procesamiento' : etapaActual))?.titulo.replace(/^\d+\.\s*/, '') ?? 'Archivo'}
        colorEtapa={etapaActual ? (COLOR_ETAPA[(etapaActual === 'produccion' ? 'procesamiento' : etapaActual) as keyof typeof COLOR_ETAPA] ?? '') : ''}
        gerencia={rutaGerencia(documentoEditado.gerenciaId, gerencias).replace(/\s*\/\s*/g, '/')}
        solicitante={solicitud?.solicitante ?? '—'}
        iconoEtapa={ETAPAS.find((e) => e.id === (etapaActual === 'produccion' ? 'procesamiento' : etapaActual))?.icono ?? FileText}
        descripcion={solicitud ? descripcionDeLaSolicitud(solicitud, tiposDocumentales) : ''}
        colorOrigen={COLOR_ORIGEN[documentoEditado.formato]}
        responsable={responsable}
        fechaIngreso={solicitud ? formatearFecha(solicitud.fechaRecepcion) : '—'}
      /> : <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Guarda o abre un documento para ver su historial.</p>)}

      {pestana === 'imagen' && !documentoEditado && <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Guarda o abre un documento para ver y cargar su imagen.</p>}

      {documentoEditado && pestana === 'imagen' ? (
        <PanelImagenDelDocumento
          key={documentoEditado.solicitudId}
          documento={documentoEditado}
          responsable={responsable}
          enDigitalizacion={solicitud?.estado === 'en_digitalizacion'}
          puedeCargar={puedeEnviarAlArchivo}
          nombreDeQuien={(id) => usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido'}
          documentosQueAdmiten={documentosDeLaSolicitud.filter((d) => d.estado === 'por_digitalizar' || d.estado === 'en_digitalizacion')}
          alCargar={cargarPdf}
          alQuitar={quitarPdf}
          alTranscribir={consulta.reintentar}
          documentos={documentosDeLaSolicitud}
          alElegir={(id) => {
            elegirDocumento(id)
            setPestana('imagen')
          }}
        />
      ) : null}

      {ocrDividido ? (
        // Con el OCR activado: el archivo, a la izquierda y fijo; el formulario, a la derecha. En pantallas angostas se apilan.
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <div className="min-w-0 xl:sticky xl:top-2 xl:max-h-[calc(100vh-1rem)] xl:overflow-y-auto">
        <LectorOcrDelDocumento
          archivo={archivoOcr}
          alElegirArchivo={setArchivoOcr}
          tipoElegido={tipoDeLaPersona || documentoEditado ? tipoId || null : null}
          proveedores={proveedores}
          alLeer={aplicarLectura}
          deshabilitado={!solicitud || Boolean(motivoSoloLectura)}
        />
          </div>
          <div className="min-w-0">{bloqueDelDocumento}</div>
        </div>
      ) : (
        bloqueDelDocumento
      )}
      {terminandoIngreso && solicitud && (
        <Dialog open onOpenChange={(abierto) => !abierto && setTerminandoIngreso(false)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>¿Terminar el ingreso de {solicitud.codigoGenerico}?</DialogTitle>
              <DialogDescription>
                Pasa a Producción con {documentosDeLaSolicitud.length} {documentosDeLaSolicitud.length === 1 ? 'documento registrado' : 'documentos registrados'}.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTerminandoIngreso(false)}>
                Seguir registrando
              </Button>
              <Button type="button" onClick={() => void terminarIngreso()}>
                Pasar a Producción
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {enviandoMarcados && solicitudBase && etapaMarcada && (
        <DialogoDeEnvio
          solicitud={solicitudBase}
          etapa={etapaMarcada}
          documentos={documentosMarcados}
          algunos
          alCerrar={() => setEnviandoMarcados(false)}
          alEnviar={() => {
            setEnviandoMarcados(false)
            setMarcados(new Set())
            compartidoDe.current = ''
            consulta.reintentar()
          }}
        />
      )}
      {devolviendo && solicitud && (
        <DialogoDevolverSolicitud solicitud={solicitud} totalDocumentos={documentosDeLaSolicitud.length} supervisores={supervisores} actor={actor} alCerrar={() => setDevolviendo(false)} alTerminar={() => consulta.reintentar()} />
      )}
      {enviandoAlArchivo && solicitud && (
        <DialogoEnviarAEtapa
          titulo="Enviar al Archivo"
          asunto={documentoEditado?.titulo ?? descripcionDeLaSolicitud(solicitud, tiposDocumentales)}
          indicacion="Confirme o modifique el responsable que realizará la etapa de Archivo. Pasa a Archivo Intermedio."
          etiqueta="Responsable asignado"
          opciones={responsablesPosibles.map((u) => ({ id: u.id, texto: `${u.nombre} (${ETIQUETAS_ROL[u.roles[0]!]})` }))}
          inicial={quienDigitaliza}
          notaDeLaEleccion="Preseleccionado automáticamente por haber realizado la etapa de Digitalización."
          cajasDelDestino={fisico ? opcionesDeCaja : undefined}
          cajaInicial={[ultimaCajaAnotada(documentosDeLaSolicitud), cajasVisibles.trabajo].find((c) => c && opcionesDeCaja.some((o) => o.numero === c.caja))}
          documentos={pendientes.map((d) => ({ id: d.id, codigo: d.codigoDocumento ?? d.codigoBarras, titulo: d.titulo, ...(!d.pdf && faltaPdf(d) ? { falta: 'Falta cargar el PDF' } : {}) }))}
          textoDelBoton="Enviar al Archivo"
          alCerrar={() => setEnviandoAlArchivo(false)}
          alConfirmar={async (responsableId, _destino, caja, _atendieron, documentoIds) => {
            if (!(await guardar(false, true))) {
              setEnviandoAlArchivo(false)
              return
            }
            try {
              const despues = await servicios.solicitudes.enviarAlArchivo(solicitud.id, responsableId, 'AI', actor, caja, documentoIds)
              toast.success(
                despues.estado === 'completada'
                  ? `${solicitud.codigoGenerico}: enviada al Archivo.`
                  : `${solicitud.codigoGenerico}: pasaron ${documentoIds!.length} al Archivo; quedan ${pendientes.length - documentoIds!.length} en Digitalización.`,
              )
              setEnviandoAlArchivo(false)
              consulta.reintentar()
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
          atendieron={{ supervisores, inicial: supervisores.some((u) => u.id === actor.usuarioId) ? [actor.usuarioId] : [] }}
          textoDelBoton="Enviar a Digitalización"
          alCerrar={() => setEnviandoADigitalizacion(false)}
          alConfirmar={async (responsableId, _destino, _caja, atendieronIds) => {
            try {
              await servicios.solicitudes.enviarADigitalizacion(solicitud.id, responsableId, actor, atendieronIds)
              toast.success(`${solicitud.codigoGenerico}: enviada a Digitalización.`)
              setEnviandoADigitalizacion(false)
              consulta.reintentar()
            } catch (e) {
              toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Digitalización.')
            }
          }}
        />
      )}
      {enviandoACalidad && solicitud && (
        <Dialog open onOpenChange={(abierto) => !abierto && setEnviandoACalidad(false)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Enviar a Control de Calidad</DialogTitle>
              <DialogDescription>
                {solicitud.codigoGenerico} pasa a Control de Calidad sin un responsable: la pueden revisar los Supervisores. Al terminar, anotan quién la atendió.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEnviandoACalidad(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={async () => {
                  try {
                    await servicios.solicitudes.enviarACalidad(solicitud.id, actor)
                    toast.success(`${solicitud.codigoGenerico}: enviada a Control de Calidad.`)
                    setEnviandoACalidad(false)
                    consulta.reintentar()
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Control de Calidad.')
                  }
                }}
              >
                Enviar a Control de Calidad
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

/** En modo lectura, lo de adentro no responde y tocarlo avisa por qué. */
function Bloqueable({ lectura, children }: { lectura: boolean; children: React.ReactNode }) {
  if (!lectura) return <>{children}</>
  return (
    <div onClick={() => toast.info('Modo lectura: este documento no se puede modificar.', { id: 'solo-lectura' })} className="cursor-not-allowed">
      <div className="pointer-events-none">{children}</div>
    </div>
  )
}
