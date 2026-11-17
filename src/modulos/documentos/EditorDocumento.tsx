import { ChevronDown, FileUp, Info, Paperclip, Printer } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { FormProvider, useForm, type FieldErrors, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AvisoOcr } from '@/components/comunes/AvisoOcr'
import { EstadoBadge } from '@/components/comunes/EstadoBadge'
import { MensajeError } from '@/components/comunes/MensajeError'
import { VisorDocumento, type Resaltado } from '@/components/comunes/VisorDocumento'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ETIQUETAS_ESTADO_DOCUMENTO } from '@/lib/etiquetas'
import { fechaLocalHoy, formatearFecha } from '@/lib/fechas'
import { rutaGerencia, tipoAplicaAGerencia } from '@/lib/gerencias'
import { tipoDeArchivo } from '@/lib/pdf'
import { TONO_DOCUMENTO } from '@/lib/tonos'
import { cn } from '@/lib/utils'
import { clavesIdentificadoras, ESTADOS_DE_CORRECCION, type Caja, type ClaveCampo, type DatosDocumento, type Documento, type Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { servicios, listarTodo, type ResultadoOcr } from '@/servicios'
import { useConsulta } from '@/hooks/useConsulta'
import { useDatosComunes, useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor, useSesion } from '@/sesion/sesion'
import { documentosDeLaEntrega } from '../solicitudes/avance'
import { guardarArchivoDelRegistro } from './archivoDelRegistro'
import { AvisoDuplicado } from './AvisoDuplicado'
import { datosComunes, recordarPorPedido, type DatosRecordados } from './ayudas'
import { planearCambioDeTipo } from './cambioDeTipo'
import { descriptoresDelTipo } from './campos'
import {
  crearEsquema,
  datosAValores,
  documentoADatos,
  leerValor,
  rutaDe as rutaCampo,
  tituloSugerido,
  valoresADatos,
  type ModoValidacion,
  type ValoresFormulario,
} from './formulario'
import { destinoEtiquetaDeDocumento } from './etiquetas'
import { estaEnLaLista, nombreEnLaLista } from './tiposContenedor'
import { PanelCaja } from './PanelCaja'
import { PanelOcr } from './PanelOcr'
import { PestanaAdjuntos, type VistaAdjunto } from './PestanaAdjuntos'
import { PestanaDatos } from './PestanaDatos'
import { altasSinAceptar, fechaDelDocumentoDeOcr, pendientesDeRevision, sugerenciasDelOcr, type ResultadoSugerencias, type Sugerencia } from './sugerencias'
import { useLecturaOcr, type EstadoLectura } from './useLecturaOcr'

interface Props {
  solicitud: Solicitud
  /** El documento que se edita; `null` si se crea uno nuevo. */
  documento: Documento | null
  /** Si es un adjunto nuevo, el documento principal. */
  padre: Documento | null
  /** Datos de "crear uno como este". */
  plantilla: Partial<DatosDocumento> | null
  documentosSolicitud: readonly Documento[]
  cajas: readonly Caja[]
  /** Vuelve a cargar los documentos y las cajas tras un cambio. */
  recargar: () => void
  /**
   * En modo lote: el archivo ya procesado por OCR, cargado desde memoria o IndexedDB.
   * Se aplica una sola vez al montar; no relanza el OCR.
   */
  archivoInicial?: File | null
  /**
   * Resultado OCR pre-calculado que se aplica al montar (modo lote).
   * Se aplica una sola vez; sustituye a subir un archivo manualmente.
   */
  resultadoOcrInicial?: ResultadoOcr | null
  /** En modo lote: otro tipo que el OCR cree que es el archivo; se avisa en la revisión, no se aplica. */
  tipoSugeridoInicial?: string | null
  /**
   * En modo lote: se llama al registrar el documento en lugar de volver a la solicitud.
   * Recibe el documento guardado.
   */
  alRegistrarEnLote?: (documento: Documento) => void
}


/** La primera clave con error, en el orden en que aparecen en pantalla. */
function primeraClaveConError(errores: FieldErrors<ValoresFormulario>): string | null {
  // La caja va antes que su contenedor, aunque el error del contenedor llegue primero.
  const prioridad = (clave: string) => (clave === 'cajaId' ? 0 : 1)
  const ordenados = Object.entries(errores).sort(([a], [b]) => prioridad(a) - prioridad(b))
  for (const [clave, error] of ordenados) {
    if (!error) continue
    if (clave === 'valoresCampos' && typeof error === 'object') {
      const interno = Object.keys(error as object)[0]
      return interno ? `valoresCampos.${interno}` : null
    }
    return clave
  }
  return null
}

/**
 * El registro de un documento: visor con el archivo a la izquierda y el formulario a la derecha. Reúne la
 * lectura del OCR, las sugerencias por confirmar, la caja, el aviso de duplicados y las acciones.
 */
export function EditorDocumento({ solicitud, documento: documentoInicial, padre, plantilla, documentosSolicitud, cajas, recargar, archivoInicial, resultadoOcrInicial, tipoSugeridoInicial, alRegistrarEnLote }: Props) {
  const navegar = useNavigate()
  const actor = useActor()
  const { usuario } = useSesion()
  const { gerencias, usuarios, proveedores, campos, tiposDocumentales, configuracion } = useDatosComunes()
  const recargarDatosComunes = useRecargarDatosComunes()

  // El documento puede crearse al guardar: desde entonces se actualiza ese mismo, sin recargar la pantalla.
  const [documento, setDocumento] = useState<Documento | null>(documentoInicial)
  const padreId = padre?.id ?? documentoInicial?.documentoPadreId ?? null
  const esAdjunto = padreId !== null
  // Ya registrado, pero todavía sin llegar a Calidad: se corrige con «Guardar cambios», sin cambiar su estado ni su archivo.
  const esCorreccion = documento !== null && ESTADOS_DE_CORRECCION.includes(documento.estado)

  // ---------- Valores iniciales ----------
  const valoresIniciales = useMemo<ValoresFormulario>(() => {
    const formato = padre?.formato ?? (solicitud.formato === 'digital' ? 'digital' : 'fisico')
    const unicoTipo = solicitud.tipoDocumentalIds.length === 1 ? (solicitud.tipoDocumentalIds[0] as string) : ''
    const datosBase = documentoInicial
      ? documentoADatos(documentoInicial)
      : {
          gerenciaId: padre?.gerenciaId ?? solicitud.gerenciaId,
          tipoDocumentalId: padre?.tipoDocumentalId ?? unicoTipo,
          nivelSeguridad: padre?.nivelSeguridad ?? solicitud.nivelSeguridad,
          formato,
          cajaId: padre?.cajaId ?? null,
          contenedor: padre?.contenedor ?? null,
          ...plantilla,
        }
    const tipo = tiposDocumentales.find((t) => t.id === datosBase.tipoDocumentalId)
    const caja = cajas.find((c) => c.id === datosBase.cajaId) ?? null
    return datosAValores({
      datos: datosBase as Parameters<typeof datosAValores>[0]['datos'],
      caja,
      tipoContenedorPorDefecto: configuracion.tiposContenedor[0] ?? '',
      descriptores: descriptoresDelTipo(tipo, campos),
    })
    // Solo al montar: después manda lo que escribe la persona.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Formulario ----------
  const modoRef = useRef<ModoValidacion>('registro')
  const descriptoresRef = useRef<ReturnType<typeof descriptoresDelTipo>>([])
  const hayDuplicadosRef = useRef(false)
  const resolver = useMemo<Resolver<ValoresFormulario>>(
    () => (valores, contexto, opciones) => {
      // Un campo del tipo que la persona aún no tocó llega sin valor: se trata como vacío.
      const completos = {
        ...valores,
        valoresCampos: Object.fromEntries(Object.entries(valores.valoresCampos ?? {}).map(([id, v]) => [id, v ?? ''])),
      }
      return zodResolver(
        crearEsquema({ modo: modoRef.current, descriptores: descriptoresRef.current, exigeMotivoDuplicado: hayDuplicadosRef.current }),
      )(completos, contexto, opciones) as ReturnType<Resolver<ValoresFormulario>>
    },
    [],
  )
  const form = useForm<ValoresFormulario>({ defaultValues: valoresIniciales, resolver, shouldFocusError: false })
  const valores = form.watch()
  const { setValue, getValues } = form

  const tipo = tiposDocumentales.find((t) => t.id === valores.tipoDocumentalId)
  const descriptores = useMemo(() => descriptoresDelTipo(tipo, campos), [tipo, campos])
  descriptoresRef.current = descriptores
  const tiposDisponibles = useMemo(
    () => tiposDocumentales.filter((t) => t.id === valores.tipoDocumentalId || tipoAplicaAGerencia(t.gerenciaIds, valores.gerenciaId, gerencias)),
    [tiposDocumentales, valores.gerenciaId, valores.tipoDocumentalId, gerencias],
  )
  // ---------- Cambiar el tipo documental ----------
  // Los campos del tipo anterior se reemplazan por los del nuevo; si había datos escritos, se pide confirmar.
  const [cambioDeTipo, setCambioDeTipo] = useState<{ tipoId: string; nombre: string; perdidos: string[] } | null>(null)

  const aplicarTipo = useCallback(
    (tipoId: string) => {
      const nuevo = tiposDocumentales.find((t) => t.id === tipoId)
      const plan = planearCambioDeTipo(descriptoresRef.current, descriptoresDelTipo(nuevo, campos), getValues())
      for (const clave of plan.vaciar) setValue(rutaCampo(clave).join('.') as never, '' as never, { shouldDirty: true })
      for (const { clave, valor } of plan.porDefecto) setValue(rutaCampo(clave).join('.') as never, valor as never, { shouldDirty: true })
      setValue('tipoDocumentalId', tipoId, { shouldDirty: true })
      setSugerencias({})
      setConfirmadas(new Set())
    },
    [campos, getValues, setValue, tiposDocumentales],
  )

  const cambiarTipo = useCallback(
    (tipoId: string) => {
      if (tipoId === getValues('tipoDocumentalId')) return
      const nuevo = tiposDocumentales.find((t) => t.id === tipoId)
      const plan = planearCambioDeTipo(descriptoresRef.current, descriptoresDelTipo(nuevo, campos), getValues())
      if (plan.perdidos.length === 0) return aplicarTipo(tipoId)
      setCambioDeTipo({ tipoId, nombre: nuevo?.nombre ?? '', perdidos: plan.perdidos })
    },
    [aplicarTipo, campos, getValues, tiposDocumentales],
  )

  const contextoDatos = useMemo(
    () => ({ solicitudId: solicitud.id, documentoPadreId: padreId, descriptores }),
    [solicitud.id, padreId, descriptores],
  )

  // ---------- Archivo y OCR ----------
  const [archivo, setArchivo] = useState<File | null>(null)
  const [sugerenciasTodas, setSugerencias] = useState<ResultadoSugerencias['porClave']>({})
  const [sinAplicar, setSinAplicar] = useState<ResultadoSugerencias['sinAplicar']>([])
  const [confirmadas, setConfirmadas] = useState<ReadonlySet<ClaveCampo>>(new Set())
  const [resultadoOcr, setResultadoOcr] = useState<ResultadoOcr | null>(null)
  // Otro tipo que el OCR cree que es el archivo: se pregunta a la persona, nunca se aplica solo.
  const [tipoSugerido, setTipoSugerido] = useState<string | null>(tipoSugeridoInicial ?? null)
  const releerConTipo = useRef<string | null>(null)
  const [campoActivo, setCampoActivo] = useState<ClaveCampo | null>(null)
  const [paginaPedida, setPaginaPedida] = useState<{ pagina: number; vez: number } | null>(null)
  const [pestana, setPestana] = useState('datos')
  // En la pestaña Adjuntos el visor muestra el archivo del adjunto elegido (o del nuevo); en las demás, el del documento principal.
  const [vistaAdjunto, setVistaAdjunto] = useState<VistaAdjunto | null>(null)
  const mostrandoAdjunto = pestana === 'adjuntos' && vistaAdjunto !== null
  const archivoVisible = mostrandoAdjunto ? vistaAdjunto.archivo : archivo
  const [arrastrando, setArrastrando] = useState(false)
  const lectura = useLecturaOcr()
  const entradaArchivo = useRef<HTMLInputElement>(null)
  const estadoOcr = useConsulta(() => servicios.ocr.estado(), 'ocr-estado')
  // En modo lote: aplica el archivo y el OCR pre-calculados una sola vez al montar.
  const ocrInicialAplicado = useRef(false)
  const archivoInicialAplicado = useRef(false)

  const tipoSinPlantilla = Boolean(
    valores.tipoDocumentalId && estadoOcr.datos && !estadoOcr.datos.tiposDocumentales.some((t) => t.id === valores.tipoDocumentalId),
  )

  const aplicarResultado = useCallback(
    (resultado: ResultadoOcr) => {
      const tipoLeido = tiposDocumentales.find((t) => t.id === resultado.tipoDocumentalId)
      const tipoElegido = tiposDocumentales.find((t) => t.id === getValues('tipoDocumentalId'))
      // Solo si la persona no eligió tipo, vale el que reconoció el servicio. Si ya eligió uno, ese manda.
      if (!tipoElegido && tipoLeido) setValue('tipoDocumentalId', tipoLeido.id, { shouldDirty: true })
      const tipoUsado = tipoElegido ?? tipoLeido
      const descriptoresUsados = descriptoresDelTipo(tipoUsado, campos)
      const { porClave, sinAplicar: noAplicadas } = sugerenciasDelOcr(resultado, descriptoresUsados, proveedores)

      const aplicadas: ResultadoSugerencias['porClave'] = {}
      for (const sugerencia of Object.values(porClave)) {
        if (!sugerencia) continue
        const actual = leerValor(getValues(), sugerencia.clave).trim()
        // Lo que la persona ya escribió no se pisa.
        if (actual !== '' && actual !== sugerencia.valor.trim()) continue
        setValue(sugerencia.clave as never, sugerencia.valor as never, { shouldDirty: true })
        aplicadas[sugerencia.clave] = sugerencia
      }
      setSugerencias(aplicadas)
      setSinAplicar(noAplicadas)
      setConfirmadas(new Set())
      setResultadoOcr(resultado)

      const paginas = resultado.paginas.length
      if (paginas > 0 && !Number(getValues('cantidadPaginas'))) setValue('cantidadPaginas', String(paginas), { shouldDirty: true })
      // La fecha del documento sale del texto leído; si la persona ya escribió una, no se pisa.
      const fechaLeida = fechaDelDocumentoDeOcr(resultado)
      if (fechaLeida && getValues('fechaDocumento').trim() === '') setValue('fechaDocumento', formatearFecha(fechaLeida), { shouldDirty: true })
      if (getValues('titulo').trim() === '' && tipoUsado) {
        setValue('titulo', tituloSugerido(tipoUsado, getValues()), { shouldDirty: true })
      }
    },
    [campos, getValues, proveedores, setValue, tiposDocumentales],
  )

  // En modo lote: aplicar el OCR pre-calculado una sola vez al montar.
  useEffect(() => {
    if (resultadoOcrInicial && !ocrInicialAplicado.current) {
      ocrInicialAplicado.current = true
      aplicarResultado(resultadoOcrInicial)
    }
  }, [aplicarResultado, resultadoOcrInicial])

  // En modo lote: cargar el archivo (de memoria o IDB) sin relanzar el OCR.
  useEffect(() => {
    if (archivoInicial && !archivoInicialAplicado.current) {
      archivoInicialAplicado.current = true
      setArchivo(archivoInicial)
    }
  }, [archivoInicial])

  const leerArchivo = useCallback(
    async (nuevo: File) => {
      const elegido = getValues('tipoDocumentalId')
      const sinPlantilla = elegido && estadoOcr.datos && !estadoOcr.datos.tiposDocumentales.some((t) => t.id === elegido)
      if (sinPlantilla) {
        lectura.reiniciar()
        return
      }
      setTipoSugerido(null)
      const leida = await lectura.leer(nuevo, {
        ...(elegido ? { tipoDocumentalId: elegido } : {}),
        incluirImagenes: tipoDeArchivo(nuevo) === 'otro',
        listas: { proveedores: proveedores.map((p) => p.empresa) },
      })
      if (leida) {
        aplicarResultado(leida.resultado)
        setTipoSugerido(leida.tipoSugerido)
      }
    },
    [aplicarResultado, estadoOcr.datos, getValues, lectura, proveedores],
  )

  // Al aceptar el tipo sugerido, el archivo se lee de nuevo con ese tipo, para llenar sus campos.
  useEffect(() => {
    if (releerConTipo.current && releerConTipo.current === valores.tipoDocumentalId) {
      releerConTipo.current = null
      if (archivo) void leerArchivo(archivo)
    }
  }, [valores.tipoDocumentalId, archivo, leerArchivo])

  const aceptarTipoSugerido = () => {
    if (!tipoSugerido) return
    releerConTipo.current = tipoSugerido
    setTipoSugerido(null)
    cambiarTipo(tipoSugerido)
  }

  const elegirArchivo = useCallback(
    (nuevo: File | null) => {
      if (!nuevo) return
      setArchivo(nuevo)
      setSugerencias({})
      setSinAplicar([])
      setConfirmadas(new Set())
      setResultadoOcr(null)
      void leerArchivo(nuevo)
    },
    [leerArchivo],
  )

  // Si el documento ya tiene archivo, reemplazarlo se confirma: es fácil confundirlo con agregar un adjunto.
  const [reemplazoPendiente, setReemplazoPendiente] = useState<File | null>(null)
  const pedirArchivo = (nuevo: File | null) => {
    if (!nuevo || esCorreccion) return
    if (archivo) setReemplazoPendiente(nuevo)
    else elegirArchivo(nuevo)
  }

  const alSoltar = (evento: DragEvent) => {
    evento.preventDefault()
    setArrastrando(false)
    // En la pestaña Adjuntos, soltar un archivo aquí no debe reemplazar el del documento principal.
    if (pestana === 'adjuntos') return
    pedirArchivo(evento.dataTransfer.files[0] ?? null)
  }

  // Las sugerencias que ya no corresponden al tipo elegido no se muestran ni cuentan.
  const clavesDelTipo = useMemo(() => new Set<string>(descriptores.map((d) => d.clave)), [descriptores])
  const sugerencias = useMemo(
    () => Object.fromEntries(Object.entries(sugerenciasTodas).filter(([clave]) => clavesDelTipo.has(clave))) as ResultadoSugerencias['porClave'],
    [sugerenciasTodas, clavesDelTipo],
  )

  // Corregir el valor de una sugerencia cuenta como haberla revisado.
  useEffect(() => {
    const editadas = Object.values(sugerencias).filter(
      (s): s is Sugerencia => Boolean(s) && !confirmadas.has(s!.clave) && leerValor(valores, s!.clave).trim() !== s!.valor.trim(),
    )
    if (editadas.length > 0) setConfirmadas((previas) => new Set([...previas, ...editadas.map((s) => s.clave)]))
  }, [valores, sugerencias, confirmadas])

  const pendientes = useMemo(
    () => pendientesDeRevision(sugerencias, confirmadas, (clave) => leerValor(valores, clave)),
    [sugerencias, confirmadas, valores],
  )
  const altasPorAceptar = useMemo(() => altasSinAceptar(sugerencias, confirmadas), [sugerencias, confirmadas])
  const confirmar = useCallback((clave: ClaveCampo) => setConfirmadas((previas) => new Set(previas).add(clave)), [])

  // ---------- Resaltado e interacción entre el visor y el formulario ----------
  const resaltados = useMemo<Resaltado[]>(
    () =>
      Object.values(sugerencias).flatMap((s) => {
        if (!s?.posicion) return []
        const etiqueta = descriptores.find((d) => d.clave === s.clave)?.etiqueta ?? s.clave
        const esSimulado = Boolean(resultadoOcr?.simulado)
        // Con OCR simulado todos los resaltados son 'revisar', nunca 'confiable'.
        const estado: Resaltado['estado'] =
          confirmadas.has(s.clave) && s.nivel === 'revisar' ? 'confirmado'
          : s.nivel === 'revisar' || esSimulado ? 'revisar'
          : 'confiable'
        return [{ clave: s.clave, etiqueta, posicion: s.posicion, estado }]
      }),
    [sugerencias, confirmadas, descriptores, resultadoOcr?.simulado],
  )

  const enfocarCampo = useCallback((clave: string) => {
    // Da tiempo a que se muestre la pestaña antes de buscar el campo.
    requestAnimationFrame(() => {
      const elemento = document.querySelector<HTMLElement>(`[data-clave="${clave}"]`)
      elemento?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      elemento?.focus({ preventScroll: true })
    })
  }, [])

  const alEnfocarCampo = useCallback(
    (clave: ClaveCampo) => {
      setCampoActivo(clave)
      const posicion = sugerencias[clave]?.posicion
      if (posicion) setPaginaPedida((previa) => ({ pagina: posicion.pagina, vez: (previa?.vez ?? 0) + 1 }))
    },
    [sugerencias],
  )

  const alElegirEnVisor = useCallback(
    (clave: string) => {
      setCampoActivo(clave as ClaveCampo)
      setPestana('datos')
      enfocarCampo(clave)
    },
    [enfocarCampo],
  )

  // ---------- Posibles duplicados ----------
  const [duplicados, setDuplicados] = useState<Documento[]>([])
  const identificadores = useMemo(() => (tipo ? clavesIdentificadoras(tipo) : []), [tipo])
  const descriptoresIdentificadores = useMemo(() => descriptores.filter((d) => identificadores.includes(d.clave)), [descriptores, identificadores])
  const claveIdentificadores = `${tipo?.id ?? ''}|${descriptoresIdentificadores.map((d) => leerValor(valores, d.clave)).join('|')}|${documento?.id ?? ''}`
  useEffect(() => {
    if (!tipo || identificadores.length === 0) {
      setDuplicados([])
      return
    }
    let vigente = true
    const temporizador = setTimeout(() => {
      servicios.documentos
        .buscarDuplicados(valoresADatos(getValues(), contextoDatos), documento?.id)
        .then((encontrados) => vigente && setDuplicados(encontrados), () => vigente && setDuplicados([]))
    }, 350)
    return () => {
      vigente = false
      clearTimeout(temporizador)
    }
    // Se vuelve a buscar solo cuando cambian los identificadores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveIdentificadores])
  hayDuplicadosRef.current = duplicados.length > 0

  // ---------- Autocompletar con lo ya registrado ----------
  const [recordado, setRecordado] = useState<DatosRecordados | null>(null)
  const pedido = valores.numeroPedido.trim()
  const camposBaseDelTipo = useMemo(() => new Set(descriptores.map((d) => d.clave)), [descriptores])
  useEffect(() => {
    if (pedido.length < 6 || !camposBaseDelTipo.has('numeroPedido')) {
      setRecordado(null)
      return
    }
    let vigente = true
    const temporizador = setTimeout(() => {
      listarTodo(servicios.documentos, { filtros: { numeroPedido: pedido } }).then(
        (documentos) => {
          if (!vigente) return
          const encontrado = recordarPorPedido(documentos, pedido, documento?.id)
          if (!encontrado) return setRecordado(null)
          // Solo se ofrece lo que el tipo pide y todavía está vacío.
          const aplicables = Object.fromEntries(
            Object.entries(encontrado.datos).filter(
              ([campo]) => camposBaseDelTipo.has(campo as ClaveCampo) && leerValor(getValues(), campo as ClaveCampo).trim() === '',
            ),
          )
          setRecordado(Object.keys(aplicables).length > 0 ? { ...encontrado, datos: aplicables } : null)
        },
        () => vigente && setRecordado(null),
      )
    }, 400)
    return () => {
      vigente = false
      clearTimeout(temporizador)
    }
    // Depende del pedido y de los campos que el tipo pide; lo vacío se revisa al buscar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido, camposBaseDelTipo, valores.ges, valores.contratoMarco, valores.proveedorId])

  const usarRecordado = () => {
    if (!recordado) return
    for (const [campo, valor] of Object.entries(recordado.datos)) setValue(campo as never, valor as never, { shouldDirty: true })
    toast.success('Datos del pedido completados. Revísalos antes de registrar.')
    setRecordado(null)
  }

  // ---------- Acciones ----------
  const [guardando, setGuardando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<unknown>(null)

  // En modo lote: Ctrl+Enter registra y llama alRegistrarEnLote.
  useEffect(() => {
    if (!alRegistrarEnLote) return
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'Enter' && !guardando) {
        void ejecutar('registrar')
      }
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
    // ejecutar se re-crea cuando cambian sus dependencias; guardando evita doble envío.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alRegistrarEnLote, guardando])

  const alFallarValidacion = useCallback(
    (errores: FieldErrors<ValoresFormulario>) => {
      const clave = primeraClaveConError(errores)
      if (!clave) return
      setPestana('datos')
      enfocarCampo(clave)
    },
    [enfocarCampo],
  )

  const ejecutar = useCallback(
    async (accion: 'borrador' | 'registrar', despues: 'quedarse' | 'siguiente' | 'adjunto' = 'quedarse'): Promise<boolean> => {
      modoRef.current = accion === 'borrador' && !esCorreccion ? 'borrador' : 'registro'
      let terminado = false
      await form.handleSubmit(async (enviados) => {
        setGuardando(true)
        setErrorEnvio(null)
        try {
          // Si el tipo de contenedor ya está en la lista (aunque cambien mayúsculas o tildes), se usa el nombre de la lista.
          const tipoContenedor = nombreEnLaLista(configuracion.tiposContenedor, enviados.tipoContenedor)
          const datos = valoresADatos({ ...enviados, tipoContenedor }, contextoDatos)
          const guardado =
            accion === 'borrador'
              ? await servicios.documentos.guardar(datos, actor, documento?.id)
              : await servicios.documentos.registrar(datos, actor, documento?.id)
          setDocumento(guardado)
          terminado = true
          // Un tipo de contenedor nuevo («Otro…») pasa a la lista para los próximos documentos. Si falla, el documento ya quedó guardado.
          if (tipoContenedor !== '' && !estaEnLaLista(configuracion.tiposContenedor, tipoContenedor)) {
            void servicios.tiposContenedor.agregar(tipoContenedor, actor).then(recargarDatosComunes, () => undefined)
          }
          // El archivo adjunto queda guardado con el documento: Digitalización lo toma de aquí, sin pedir que se suba otra vez.
          if (archivo) void guardarArchivoDelRegistro(guardado.id, archivo)
          if (accion === 'borrador') {
            recargar()
            // Lo guardado pasa a ser el punto de partida: ya no hay cambios sin guardar.
            form.reset(getValues())
            toast.success(esCorreccion ? `Cambios guardados · ${guardado.codigoBarras} sigue ${ETIQUETAS_ESTADO_DOCUMENTO[guardado.estado].toLowerCase()}` : `Borrador guardado · código de barras ${guardado.codigoBarras}`)
            return
          }
          toast.success(`Documento registrado · ${guardado.codigoBarras} pasó a ${ETIQUETAS_ESTADO_DOCUMENTO[guardado.estado].toLowerCase()}`)
          if (alRegistrarEnLote) {
            alRegistrarEnLote(guardado)
            return
          }
          if (despues === 'siguiente') {
            const pendientesDeLaSolicitud = documentosDeLaEntrega(documentosSolicitud)
              .filter((d) => d.estado === 'borrador' && d.id !== guardado.id)
              .sort((a, b) => a.id.localeCompare(b.id))
            const siguiente = pendientesDeLaSolicitud[0]
            navegar(rutaDe({ pantallaId: 'registro', filtros: siguiente ? { solicitud: solicitud.codigoGenerico, documento: siguiente.id } : { solicitud: solicitud.codigoGenerico, nuevo: '1' } }))
          } else {
            // El aviso de éxito ya salió: se vuelve a la solicitud, donde el documento aparece como registrado.
            navegar(rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } }))
          }
        } catch (error) {
          setErrorEnvio(error)
        } finally {
          setGuardando(false)
        }
      }, alFallarValidacion)()
      return terminado
    },
    [actor, alFallarValidacion, archivo, configuracion.tiposContenedor, contextoDatos, documento?.id, documentosSolicitud, form, getValues, navegar, recargar, recargarDatosComunes, solicitud.codigoGenerico, solicitud.id],
  )

  const agregarAdjunto = async () => {
    if (!documento) return
    if (form.formState.isDirty && !(await ejecutar('borrador'))) return
    navegar(rutaDe({ pantallaId: 'registro', filtros: { solicitud: solicitud.codigoGenerico, padre: documento.id } }))
  }

  const nuevoComoEste = (origen: Documento | DatosDocumento) => {
    const comunes = datosComunes(origen, tiposDocumentales.find((t) => t.id === origen.tipoDocumentalId))
    navegar(rutaDe({ pantallaId: 'registro', filtros: { solicitud: solicitud.codigoGenerico, nuevo: '1' } }), { state: { plantilla: comunes } })
  }

  // ---------- Datos para mostrar ----------
  const entrega = documentosDeLaEntrega(documentosSolicitud).filter((d) => d.estado !== 'anulado')
  const registrados = entrega.filter((d) => d.estado !== 'borrador').length
  const posicion = esAdjunto ? null : documento ? [...entrega].sort((a, b) => a.id.localeCompare(b.id)).findIndex((d) => d.id === documento.id) + 1 : entrega.length + 1
  const adjuntos = documentosSolicitud.filter((d) => documento && d.documentoPadreId === documento.id)
  const conteoPorCaja = useMemo(() => {
    const conteo = new Map<string, number>()
    for (const d of documentosSolicitud) if (d.cajaId) conteo.set(d.cajaId, (conteo.get(d.cajaId) ?? 0) + 1)
    return conteo
  }, [documentosSolicitud])
  const gestor = documento ? (usuarios.find((u) => u.id === documento.gestorId)?.nombre ?? 'Sin dato') : usuario.nombre
  const huboCambios = form.formState.isDirty

  const bloqueadoPorOcr = pendientes.length > 0
  const sinPlantillaAviso = archivo && tipoSinPlantilla
  // En modo lote: cuando el OCR ya está disponible pero lectura.estado aún es 'inactiva'
  // (no se ejecutó leerArchivo), sintetizar el estado para que PanelOcr muestre los resultados.
  const estadoPanelOcr = useMemo<EstadoLectura>(
    () =>
      alRegistrarEnLote && resultadoOcrInicial && lectura.estado.fase === 'inactiva'
        ? { fase: 'lista', resultado: resultadoOcrInicial }
        : lectura.estado,
    [alRegistrarEnLote, resultadoOcrInicial, lectura.estado],
  )

  const padreDelDocumento = padre ?? (documento?.documentoPadreId ? (documentosSolicitud.find((d) => d.id === documento.documentoPadreId) ?? null) : null)

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="space-y-4" aria-label="Registro de documento">
        <ContextoRegistro
          solicitud={solicitud}
          documento={documento}
          padre={padre ?? (documento?.documentoPadreId ? (documentosSolicitud.find((d) => d.id === documento.documentoPadreId) ?? null) : null)}
          posicion={posicion}
          registrados={registrados}
          rutaGerenciaTexto={rutaGerencia(solicitud.gerenciaId, gerencias)}
          codigoBarras={documento?.codigoBarras ?? null}
        />

        <div className="grid items-start gap-6 xl:grid-cols-2">
          {/* ---------- Visor ---------- */}
          <section
            aria-label="Archivo del documento"
            className="min-w-0 xl:sticky xl:top-2"
            onDragOver={(e) => {
              e.preventDefault()
              setArrastrando(true)
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={alSoltar}
          >
            <Card className={cn('transition-colors', arrastrando && 'border-primary bg-accent/30')}>
              <CardContent className="flex h-[32rem] flex-col gap-3 xl:h-[calc(100svh-11rem)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      {mostrandoAdjunto ? vistaAdjunto.etiqueta : esAdjunto ? 'Archivo de este adjunto' : 'Archivo del documento principal'}
                    </p>
                    <p className="truncate text-sm font-medium" title={archivoVisible?.name}>
                      {archivoVisible ? archivoVisible.name : 'Sin archivo adjunto'}
                    </p>
                  </div>
                  <input
                    ref={entradaArchivo}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff"
                    className="sr-only"
                    aria-label="Adjuntar archivo escaneado"
                    onChange={(e) => {
                      pedirArchivo(e.target.files?.[0] ?? null)
                      e.target.value = ''
                    }}
                  />
                  {!mostrandoAdjunto && !esCorreccion && (
                    <Button type="button" variant="outline" size="sm" onClick={() => entradaArchivo.current?.click()}>
                      <Paperclip aria-hidden />
                      {archivo ? 'Reemplazar archivo' : 'Adjuntar archivo'}
                    </Button>
                  )}
                </div>
                <VisorDocumento
                  archivo={archivoVisible}
                  vistasPrevias={mostrandoAdjunto ? undefined : resultadoOcr?.paginas.map((p) => p.imagen)}
                  resaltados={mostrandoAdjunto ? [] : resaltados}
                  codigoBarras={mostrandoAdjunto ? null : (resultadoOcr?.codigoBarras?.posicion ?? null)}
                  claveActiva={mostrandoAdjunto ? null : campoActivo}
                  alElegir={alElegirEnVisor}
                  paginaPedida={mostrandoAdjunto ? null : paginaPedida}
                  alCargar={(paginas) => {
                    // Las páginas del archivo de un adjunto no son las del principal.
                    if (mostrandoAdjunto) vistaAdjunto.alCargar?.(paginas)
                    else if (!Number(getValues('cantidadPaginas'))) setValue('cantidadPaginas', String(paginas), { shouldDirty: true })
                  }}
                  className="min-h-0 flex-1"
                  vacio={
                    mostrandoAdjunto ? (
                      <div className="space-y-3 text-sm text-muted-foreground">
                        <FileUp className="mx-auto size-8 text-primary" aria-hidden />
                        <p>{vistaAdjunto.vacio ?? 'Este documento no tiene archivo guardado.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-3 text-sm text-muted-foreground">
                        <FileUp className="mx-auto size-8 text-primary" aria-hidden />
                        <p>
                          Arrastra aquí el archivo escaneado o usa <span className="font-medium text-foreground">Adjuntar archivo</span>.
                        </p>
                        <p>PDF o imagen PNG, JPG o TIFF, hasta 50 MB.</p>
                      </div>
                    )
                  }
                />
              </CardContent>
            </Card>
          </section>

          {/* ---------- Formulario ---------- */}
          <div className="min-w-0 space-y-4">
            {sinPlantillaAviso && <AvisoOcr mensaje="Este tipo documental no tiene plantilla de lectura: el archivo se muestra, pero los campos se llenan a mano." />}
            {tipoSugerido && tipoSugerido !== valores.tipoDocumentalId && (
              <div role="status" className="space-y-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-950">
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    Este archivo parece de tipo <strong>{tiposDocumentales.find((t) => t.id === tipoSugerido)?.nombre ?? tipoSugerido}</strong>. ¿Cambiar?
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 pl-6">
                  <Button type="button" size="sm" variant="outline" className="bg-white" onClick={aceptarTipoSugerido}>
                    Cambiar a {tiposDocumentales.find((t) => t.id === tipoSugerido)?.nombre ?? tipoSugerido}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setTipoSugerido(null)}>
                    Mantener {tipo?.nombre ?? 'el tipo elegido'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTipoSugerido(null)
                      setPestana('datos')
                      enfocarCampo('tipoDocumentalId')
                    }}
                  >
                    Ninguno: elegiré otro tipo
                  </Button>
                </div>
              </div>
            )}
            <PanelOcr
              estado={estadoPanelOcr}
              hayArchivo={Boolean(archivo)}
              sugerencias={sugerencias}
              sinAplicar={sinAplicar}
              altasPorAceptar={altasPorAceptar}
              pendientes={pendientes}
              descriptores={descriptores}
              tipoSinPlantilla={tipoSinPlantilla && !archivo}
              alCancelar={lectura.cancelar}
              alLeerDeNuevo={() => archivo && void leerArchivo(archivo)}
              alAceptarAltas={() => setConfirmadas((previas) => new Set([...previas, ...altasPorAceptar.map((s) => s.clave)]))}
              alIrAlCampo={(clave) => {
                setPestana('datos')
                alEnfocarCampo(clave)
                enfocarCampo(clave)
              }}
            />

            <Card>
              <CardContent>
                <Tabs
                  value={pestana}
                  onValueChange={(valor) => {
                    setPestana(valor)
                    setVistaAdjunto(null)
                  }}
                >
                  <TabsList className="h-auto max-w-full flex-wrap justify-start">
                    <TabsTrigger value="datos">Datos del documento</TabsTrigger>
                    <TabsTrigger value="adjuntos">Adjuntos{adjuntos.length > 0 ? ` (${adjuntos.length})` : ''}</TabsTrigger>
                  </TabsList>
                  <TabsContent value="datos" className="pt-4">
                    <PestanaDatos
                      gerencias={gerencias}
                      tiposDisponibles={tiposDisponibles}
                      descriptores={descriptores}
                      proveedores={proveedores}
                      sugerencias={sugerencias}
                      confirmadas={confirmadas}
                      recordado={recordado}
                      alUsarRecordado={usarRecordado}
                      alConfirmar={confirmar}
                      alEnfocar={alEnfocarCampo}
                      alCambiarGerencia={() => setValue('cajaId', '')}
                      alCambiarTipo={cambiarTipo}
                      fechaRegistro={formatearFecha(documento?.fechaRegistro ?? fechaLocalHoy())}
                      gestor={gestor}
                    />
                    <div className="mt-6">
                      {esAdjunto ? (
                        <section aria-labelledby="almacenamiento-adjunto" className="space-y-2 rounded-lg border bg-muted/40 p-4">
                          <h2 id="almacenamiento-adjunto" className="text-base font-semibold">
                            Caja y contenedor
                          </h2>
                          <p className="text-sm">
                            Igual que el documento principal: caja {cajas.find((c) => c.id === padreDelDocumento?.cajaId)?.numero ?? '—'} · {padreDelDocumento?.contenedor ?? '—'}.
                          </p>
                          <p className="text-xs text-muted-foreground">
                            El documento principal y sus adjuntos van juntos, en el mismo cocido y la misma caja. Se cambian desde el documento principal.
                          </p>
                        </section>
                      ) : (
                        <PanelCaja
                          gerenciaId={valores.gerenciaId}
                          cajas={cajas}
                          usuarios={usuarios}
                          conteoPorCaja={conteoPorCaja}
                          descripcionSugerida={`${rutaGerencia(valores.gerenciaId || solicitud.gerenciaId, gerencias)}, ${solicitud.codigoGenerico}`}
                          alCrearCaja={() => recargar()}
                        />
                      )}
                    </div>
                  </TabsContent>
                  <TabsContent value="adjuntos" className="pt-4">
                    <PestanaAdjuntos
                      documento={documento}
                      esAdjunto={esAdjunto}
                      adjuntos={adjuntos}
                      codigoSolicitud={solicitud.codigoGenerico}
                      tipo={tiposDocumentales.find((t) => t.id === documento?.tipoDocumentalId)}
                      alAgregar={() => void agregarAdjunto()}
                      alGuardarAdjunto={recargar}
                      alMostrar={setVistaAdjunto}
                      hayCambiosSinGuardar={huboCambios}
                    />
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            <AvisoDuplicado
              duplicados={duplicados}
              identificadores={descriptoresIdentificadores}
              actual={(clave) => leerValor(valores, clave)}
              proveedores={proveedores}
            />

            {errorEnvio !== null && <MensajeError error={errorEnvio} />}

            <div className="space-y-2 rounded-lg border bg-card p-4">
              {alRegistrarEnLote && (
                <p className="text-xs text-muted-foreground">
                  Modo lote · <kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-xs">Ctrl+Enter</kbd> para registrar y volver al lote
                </p>
              )}
              {esCorreccion && documento && (
                <p className="text-sm text-muted-foreground">
                  Este documento ya está registrado ({ETIQUETAS_ESTADO_DOCUMENTO[documento.estado].toLowerCase()}). Puedes corregir sus datos hasta que llegue a Calidad; su estado y su archivo no cambian.
                </p>
              )}
              {bloqueadoPorOcr && (
                <p id="motivo-bloqueo" className="text-sm text-amber-900">
                  Para registrar, confirma o corrige {pendientes.length === 1 ? 'el campo marcado' : `los ${pendientes.length} campos marcados`} «Revisar». Puedes guardar un borrador mientras tanto.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {esCorreccion ? (
                  <Button type="button" disabled={guardando} onClick={() => void ejecutar('borrador')}>
                    Guardar cambios
                  </Button>
                ) : (
                  <>
                    <Button type="button" variant="outline" disabled={guardando} onClick={() => void ejecutar('borrador')}>
                      Guardar borrador
                    </Button>
                    <Button
                      type="button"
                      disabled={guardando || bloqueadoPorOcr}
                      aria-describedby={bloqueadoPorOcr ? 'motivo-bloqueo' : undefined}
                      onClick={() => void ejecutar('registrar')}
                    >
                      Registrar
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={guardando || bloqueadoPorOcr}
                      aria-describedby={bloqueadoPorOcr ? 'motivo-bloqueo' : undefined}
                      onClick={() => void ejecutar('registrar', 'siguiente')}
                    >
                      Registrar y siguiente
                    </Button>
                  </>
                )}
                {!documento ? (
                  <Button type="button" variant="outline" disabled title="Guarda el documento para que el sistema le asigne su código de barras.">
                    <Printer aria-hidden />
                    Imprimir código de barras
                  </Button>
                ) : !esAdjunto && adjuntos.length === 0 ? (
                  // Sin adjuntos: imprime directo la etiqueta de este documento. La caja y el cocido se imprimen desde la solicitud.
                  <Button asChild variant="outline">
                    <Link to={rutaDe(destinoEtiquetaDeDocumento(documento.codigoBarras))}>
                      <Printer aria-hidden />
                      Imprimir código de barras
                    </Link>
                  </Button>
                ) : (
                  // Con adjuntos (o siendo uno): se elige si imprimir solo este o toda la familia.
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline">
                        <Printer aria-hidden />
                        Imprimir código de barras
                        <ChevronDown aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem asChild>
                        <Link to={rutaDe(destinoEtiquetaDeDocumento(documento.codigoBarras))}>{esAdjunto ? 'Solo este adjunto' : 'Solo este documento'}</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to={rutaDe(destinoEtiquetaDeDocumento(esAdjunto ? (padreDelDocumento?.codigoBarras ?? documento.codigoBarras) : documento.codigoBarras, { conAdjuntos: true }))}>
                          {esAdjunto ? 'El principal y todos sus adjuntos' : 'Este y sus adjuntos'}
                        </Link>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                {documento && !huboCambios && (
                  <Button type="button" variant="ghost" onClick={() => nuevoComoEste(documento)}>
                    Crear uno como este
                  </Button>
                )}
                <Button asChild variant="ghost" className="ml-auto">
                  <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })}>Volver a la solicitud</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>

      <Dialog open={reemplazoPendiente !== null} onOpenChange={(abierto) => !abierto && setReemplazoPendiente(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Reemplazar el archivo de este documento?</DialogTitle>
            <DialogDescription>
              «{archivo?.name}» es el archivo {esAdjunto ? 'de este adjunto' : 'de este documento'}. Si sigues, lo cambias por «{reemplazoPendiente?.name}» y se vuelve a leer.
              {esAdjunto ? '' : ' Los adjuntos no cambian: para agregar otro documento usa la pestaña Adjuntos, «Nuevo documento».'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReemplazoPendiente(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (reemplazoPendiente) elegirArchivo(reemplazoPendiente)
                setReemplazoPendiente(null)
              }}
            >
              Reemplazar archivo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cambioDeTipo !== null} onOpenChange={(abierto) => !abierto && setCambioDeTipo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cambiar el tipo documental?</DialogTitle>
            <DialogDescription>
              Los campos de este documento se reemplazan por los de «{cambioDeTipo?.nombre}». Se perderán los datos escritos en: {cambioDeTipo?.perdidos.join(', ')}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCambioDeTipo(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (cambioDeTipo) aplicarTipo(cambioDeTipo.tipoId)
                setCambioDeTipo(null)
              }}
            >
              Cambiar de tipo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FormProvider>
  )
}

interface PropsContexto {
  solicitud: Solicitud
  documento: Documento | null
  padre: Documento | null
  posicion: number | null
  registrados: number
  rutaGerenciaTexto: string
  /** `null` mientras no se haya guardado: el sistema lo asigna al guardar. */
  codigoBarras: string | null
}

/** Arriba de todo: de qué solicitud es, y cuántos documentos van. */
function ContextoRegistro({ solicitud, documento, padre, posicion, registrados, rutaGerenciaTexto, codigoBarras }: PropsContexto) {
  const total = solicitud.cantidadDocumentos
  const hayTotal = total > 0
  const porcentaje = hayTotal ? Math.min(100, Math.round((registrados / total) * 100)) : 0
  return (
    <header className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
            Registro de documento
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link to={rutaDe({ pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } })} className="font-medium text-primary hover:underline">
              {solicitud.codigoGenerico}
            </Link>{' '}
            · {rutaGerenciaTexto} · Solicita {solicitud.solicitante}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {padre ? (
            <EstadoBadge etiqueta={`Adjunto de ${padre.codigoBarras}`} tono="info" />
          ) : (
            <span className="font-medium" data-prueba="posicion">
              {hayTotal ? `Documento ${posicion} de ${total}` : `Documento ${posicion}`}
            </span>
          )}
          {documento ? (
            <EstadoBadge etiqueta={ETIQUETAS_ESTADO_DOCUMENTO[documento.estado]} tono={TONO_DOCUMENTO[documento.estado]} />
          ) : (
            <EstadoBadge etiqueta="Nuevo" tono="neutro" />
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-muted px-3 py-2 text-sm">
        <span className="text-muted-foreground">Código de barras</span>
        <span className="font-medium tabular-nums" data-prueba="codigo-barras">
          {codigoBarras ?? 'Se genera al guardar'}
        </span>
      </div>
      {hayTotal && (
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label="Documentos registrados de la solicitud"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.min(registrados, total)}
          className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${porcentaje}%` }} />
        </div>
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {registrados} de {total} registrados
        </p>
      </div>
      )}
      {hayTotal && posicion !== null && posicion > total && (
        <p className="text-xs text-muted-foreground">Ya pasaron los {total} documentos esperados: la cantidad de la solicitud era aproximada.</p>
      )}
    </header>
  )
}
