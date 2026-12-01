import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import JsBarcode from 'jsbarcode'
import { Download, FileText, HardDrive, Printer, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { normalizarTexto } from '@/lib/texto'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { crearPdfDeEtiquetas, type EtiquetaParaPdf } from '@/lib/pdf-de-etiquetas'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { formatearFecha } from '@/lib/fechas'
import { claveDeCocido, ETIQUETAS_ESTADO_CONTENEDOR, ETIQUETAS_PROCESO_DE_CAJA, type VistaPreviaDeContenedor } from '@/modelo'
import type { CocidoPedido } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import {
  etiquetasAImprimir,
  etiquetasDeLosDocumentos,
  familiaDelDocumento,
  impresionesDe,
  leerSeleccion,
  resumirEtiquetas,
  seleccionPorOmision,
  type SeleccionDeEtiquetas,
} from '../documentos/etiquetasDeSolicitud'
import { PanelDeSeleccionDeEtiquetas } from '../documentos/SeleccionDeEtiquetas'
import { listarCocidos } from './cocidos'
import { FiltroDeGerencia } from './FiltroDeGerencia'
import { EstadoDeImpresion, TablaDeEtiquetas } from './TablaDeEtiquetas'
import { etapaVisibleDeEtiqueta, filtrarDocumentosParaEtiquetas, type OrigenEtiqueta } from './filtrarEtiquetas'

type TipoEtiqueta = 'documento' | 'solicitud' | 'caja' | 'contenedor'

/** Las etiquetas usan 70 x 35 mm de forma estándar; la de caja usa un formato mayor. */
const TAMANO_POR_DEFECTO: Record<TipoEtiqueta, { ancho: number; alto: number }> = {
  documento: { ancho: 70, alto: 35 },
  solicitud: { ancho: 70, alto: 35 },
  caja: { ancho: 100, alto: 50 },
  contenedor: { ancho: 70, alto: 35 },
}

/** Medidas de papel de uso real; «Otro» deja escribirlas. */
const TAMANOS = [
  { id: '70x35', etiqueta: 'Estándar · 70 × 35 mm', ancho: 70, alto: 35 },
  { id: '60x34', etiqueta: 'Documento o cosido · 60 × 34 mm', ancho: 60, alto: 34 },
  { id: '100x50', etiqueta: 'Caja · 100 × 50 mm', ancho: 100, alto: 50 },
] as const

const LIMITES = { anchoMin: 40, anchoMax: 200, altoMin: 25, altoMax: 150 }

/** Lo que se pide elegir, con su artículo, para decir qué falta. */
const BUSCAR_POR: Record<TipoEtiqueta, string> = {
  documento: 'Buscar código, solicitud o título…',
  solicitud: 'Buscar solicitud por código, solicitante o gerencia…',
  caja: 'Buscar caja por número, gerencia o ubicación…',
  contenedor: 'Buscar contenedor o número de caja…',
}
const QUE_ELEGIR: Record<TipoEtiqueta, string> = { documento: 'un documento', solicitud: 'una solicitud', caja: 'una caja', contenedor: 'un cosido' }
const DESCRIPCIONES: Record<TipoEtiqueta, string> = {
  documento: 'Selecciona documentos para generar e imprimir sus etiquetas con código de barras.',
  solicitud: 'Selecciona solicitudes para imprimir las etiquetas de sus documentos, cosidos y cajas.',
  caja: 'Selecciona cajas para generar e imprimir sus etiquetas con código de barras.',
  contenedor: 'Selecciona cosidos para generar e imprimir sus etiquetas con código de barras.',
}
type FiltroDeImpresion = 'todas' | 'pendientes' | 'impresas'
const ETIQUETAS_TIPO: Record<TipoEtiqueta, string> = {
  documento: 'Documento',
  solicitud: 'Solicitud',
  caja: 'Caja',
  contenedor: 'Contenedor (cosido)',
}
export function PantallaEtiqueta() {
  const { gerencias } = useDatosComunes()
  const actor = useActor()
  const [params] = useSearchParams()

  const paramDoc = params.get('documento')
  const paramSol = params.get('solicitud')
  const paramCaja = params.get('caja')
  const paramCocido = params.get('cosido')
  const paramEnCaja = params.get('enCaja')
  const paramFamilia = params.get('familia') === '1'

  const [tipo, setTipo] = useState<TipoEtiqueta>(() =>
    paramSol ? 'solicitud' : paramCocido ? 'contenedor' : paramCaja ? 'caja' : 'documento',
  )
  // Lo marcado en cada pestaña (ids; en los cosidos, su clave).
  const [solicitudesMarcadas, setSolicitudesMarcadas] = useState<ReadonlySet<string>>(() => new Set())
  const [cajasMarcadas, setCajasMarcadas] = useState<ReadonlySet<string>>(() => new Set())
  const [cosidosMarcados, setCosidosMarcados] = useState<ReadonlySet<string>>(() => new Set())
  const [solicitudesAbiertas, setSolicitudesAbiertas] = useState<ReadonlySet<string>>(() => new Set())
  const [filtroImpresion, setFiltroImpresion] = useState<FiltroDeImpresion>('todas')
  const [gerenciaFiltrada, setGerenciaFiltrada] = useState('')
  const [version, setVersion] = useState(0)
  // Qué se imprime de cada solicitud: lo que la persona marque o, si no ha marcado nada, lo que trae la dirección o lo que falta.
  const [selecciones, setSelecciones] = useState<Readonly<Record<string, SeleccionDeEtiquetas>>>({})
  // Un documento con adjuntos: imprimir también las etiquetas de su familia.
  const [conFamilia, setConFamilia] = useState(paramFamilia)
  const [codigo, setCodigo] = useState(() => paramDoc ?? '')
  const [documentosMarcados, setDocumentosMarcados] = useState<ReadonlySet<string>>(() => new Set(paramDoc ? [paramDoc] : []))
  const [busquedaDocumentos, setBusquedaDocumentos] = useState('')
  const [origenDocumentos, setOrigenDocumentos] = useState<OrigenEtiqueta>('todos')
  // Si la persona no cambia las medidas, se usan las del tipo de etiqueta.
  const [medidas, setMedidas] = useState<{ ancho: number; alto: number } | null>(null)
  const [otroTamano, setOtroTamano] = useState(false)
  // Después de abrir la impresión se pregunta si salió bien: solo entonces las etiquetas quedan como impresas.
  const [preguntando, setPreguntando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  // Las etiquetas que la persona quitó de la impresión (por su clave: «documento:id», «cosido:clave», «caja:id»).
  const [desmarcadas, setDesmarcadas] = useState<ReadonlySet<string>>(new Set())
  const anchoMm = medidas?.ancho ?? TAMANO_POR_DEFECTO[tipo].ancho
  const altoMm = medidas?.alto ?? TAMANO_POR_DEFECTO[tipo].alto
  const tamanoElegido = otroTamano ? 'otro' : (TAMANOS.find((t) => t.ancho === anchoMm && t.alto === altoMm)?.id ?? 'otro')
  const medidasValidas = anchoMm >= LIMITES.anchoMin && anchoMm <= LIMITES.anchoMax && altoMm >= LIMITES.altoMin && altoMm <= LIMITES.altoMax

  const consultaDocs = useConsulta(() => listarTodo(servicios.documentos), 'docs-etiqueta')
  const consultaCajas = useConsulta(() => listarTodo(servicios.cajas), 'cajas-etiqueta')
  const consultaSolicitudes = useConsulta(() => listarTodo(servicios.solicitudes), 'solicitudes-etiqueta')
  const consultaCocidos = useConsulta(() => listarTodo(servicios.contenedores), `contenedores-etiqueta:${version}`)
  // Lo que ya se imprimió sale de la bitácora: los eventos «Imprimió etiqueta».
  const consultaImpresiones = useConsulta(
    async () => impresionesDe(await listarTodo(servicios.historial, { filtros: { accion: 'Imprimió etiqueta' } })),
    `impresiones-etiqueta:${version}`,
  )
  const impresiones = useMemo(() => consultaImpresiones.datos ?? new Map<string, string>(), [consultaImpresiones.datos])

  // Lo que llega en la dirección (por ejemplo, «Imprimir etiqueta del cosido») entra ya marcado.
  useEffect(() => {
    const caja = consultaCajas.datos?.find((c) => c.numero === paramEnCaja)
    if (paramCocido && caja) setCosidosMarcados(new Set([claveDeCocido(caja.id, paramCocido)]))
  }, [paramCocido, paramEnCaja, consultaCajas.datos])
  useEffect(() => {
    const caja = paramCocido ? undefined : consultaCajas.datos?.find((c) => c.numero === paramCaja || c.id === paramCaja)
    if (caja) setCajasMarcadas(new Set([caja.id]))
  }, [paramCaja, paramCocido, consultaCajas.datos])
  const solicitudDeLaDireccion = (consultaSolicitudes.datos ?? []).find((s) => s.codigoGenerico === paramSol || s.id === paramSol)?.id
  useEffect(() => {
    if (!solicitudDeLaDireccion) return
    setSolicitudesMarcadas(new Set([solicitudDeLaDireccion]))
    setSolicitudesAbiertas(new Set([solicitudDeLaDireccion]))
  }, [solicitudDeLaDireccion])

  const nombreGerencia = useMemo(() => {
    const m = new Map(gerencias.map((g) => [g.id, g.nombre]))
    return (id: string) => m.get(id) ?? id
  }, [gerencias])

  const documento = useMemo(
    () =>
      tipo === 'documento'
        ? (consultaDocs.datos ?? []).find((d) => d.codigoBarras === codigo || d.id === codigo)
        : undefined,
    [consultaDocs.datos, codigo, tipo],
  )
  const impresionDe = (clave: string) => impresiones.get(clave) ?? null
  const subarbol = gerenciaFiltrada ? idsConSubareas(gerenciaFiltrada, gerencias) : null
  const deLaGerencia = (gerenciaId: string) => !subarbol || subarbol.has(gerenciaId)
  const pasaImpresion = (pendientes: boolean) => filtroImpresion === 'todas' || (filtroImpresion === 'pendientes') === pendientes
  const claveDeFiltro = `${busquedaDocumentos}|${origenDocumentos}|${filtroImpresion}|${gerenciaFiltrada}`
  const documentosParaTabla = filtrarDocumentosParaEtiquetas(consultaDocs.datos ?? [], consultaSolicitudes.datos ?? [], busquedaDocumentos, origenDocumentos).filter(
    (d) => deLaGerencia(d.gerenciaId) && pasaImpresion(impresionDe(`documento:${d.id}`) === null),
  )
  const paginasDeDocumentos = usePaginas(documentosParaTabla, claveDeFiltro)
  /** ¿Coincide con lo escrito arriba? Todas las palabras, sin mirar tildes ni mayúsculas. */
  const coincide = (texto: string) => normalizarTexto(busquedaDocumentos).split(/\s+/).filter(Boolean).every((p) => normalizarTexto(texto).includes(p))
  const documentosSeleccionados = useMemo(
    () => (consultaDocs.datos ?? []).filter((item) => documentosMarcados.has(item.id) || documentosMarcados.has(item.codigoBarras)),
    [consultaDocs.datos, documentosMarcados],
  )

  useEffect(() => {
    if (!paramDoc || !consultaDocs.datos) return
    const elegido = consultaDocs.datos.find((item) => item.id === paramDoc || item.codigoBarras === paramDoc)
    if (elegido) setDocumentosMarcados(new Set([elegido.id]))
  }, [paramDoc, consultaDocs.datos])

  const registrosDeCocidos = useMemo(() => consultaCocidos.datos ?? [], [consultaCocidos.datos])
  const todosLosCocidos = useMemo(
    () => listarCocidos(consultaCajas.datos ?? [], consultaDocs.datos ?? [], consultaCocidos.datos ?? []),
    [consultaCajas.datos, consultaDocs.datos, consultaCocidos.datos],
  )
  const cajasElegidas = (consultaCajas.datos ?? []).filter((c) => cajasMarcadas.has(c.id))

  // Todo lo que tiene cada solicitud para etiquetar: sus documentos (cada adjunto después de su principal), sus cosidos y sus cajas.
  const deCadaSolicitud = (consultaSolicitudes.datos ?? [])
    .filter((x) => x.estado !== 'cancelada')
    .map((solicitud) => {
      const etiquetas = etiquetasDeLosDocumentos((consultaDocs.datos ?? []).filter((d) => d.solicitudId === solicitud.id))
      const resumen = resumirEtiquetas(etiquetas, registrosDeCocidos, impresiones)
      const seleccion = selecciones[solicitud.id] ?? (solicitud.id === solicitudDeLaDireccion ? leerSeleccion(params) : null) ?? seleccionPorOmision(resumen)
      return { solicitud, etiquetas, resumen, seleccion, aImprimir: etiquetasAImprimir(etiquetas, seleccion, registrosDeCocidos, impresiones) }
    })
  // De todas las solicitudes marcadas, sin repetir: dos pueden compartir un cosido o una caja.
  const elegidas = deCadaSolicitud.filter((x) => solicitudesMarcadas.has(x.solicitud.id))
  const docsDeStolicitud = elegidas.flatMap((x) => x.aImprimir.documentos)
  const cocidosDeSolicitudes = [...new Map(elegidas.flatMap((x) => x.aImprimir.cosidos).map((c) => [claveDeCocido(c.cajaId, c.texto), c])).values()]
  const cajasDeLaSolicitud = [...new Set(elegidas.flatMap((x) => x.aImprimir.cajas))]
    .map((id) => (consultaCajas.datos ?? []).find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => c !== undefined)

  // Los cosidos que se imprimen: los marcados o, en las solicitudes, los de cada una.
  const pedidosDeCocidos: CocidoPedido[] =
    tipo === 'contenedor'
      ? todosLosCocidos.filter((c) => cosidosMarcados.has(c.clave)).map((c) => ({ cajaId: c.cajaId, texto: c.texto }))
      : tipo === 'solicitud'
        ? cocidosDeSolicitudes
        : []

  // Un documento con adjuntos: ¿imprimir también a su familia (el principal y todos los adjuntos)?
  const familiaDelDoc = useMemo(
    () => (documento ? familiaDelDocumento(documento, consultaDocs.datos ?? []) : []),
    [documento, consultaDocs.datos],
  )
  const documentosDeSeleccion = useMemo(() => {
    if (documentosSeleccionados.length > 0) {
      if (documentosSeleccionados.length === 1 && conFamilia && familiaDelDoc.length > 1) return familiaDelDoc
      return documentosSeleccionados
    }
    return documento ? (conFamilia && familiaDelDoc.length > 1 ? familiaDelDoc : [documento]) : []
  }, [documentosSeleccionados, documento, conFamilia, familiaDelDoc])
  const clavePedidos = pedidosDeCocidos.map((p) => claveDeCocido(p.cajaId, p.texto)).join(';')
  const consultaPrevias = useConsulta(
    () => (pedidosDeCocidos.length > 0 ? servicios.contenedores.previsualizar(pedidosDeCocidos) : Promise.resolve([])),
    `previas-cosidos:${clavePedidos}:${version}`,
  )
  const previas = consultaPrevias.datos ?? []

  const marcada = (clave: string) => !desmarcadas.has(clave)

  /** Abre la impresión. Las etiquetas no se dan por impresas todavía: puede que la persona la cancele. */
  function imprimir() {
    window.print()
    setPreguntando(true)
  }

  /** La persona confirmó que sí se imprimieron: se anotan en la bitácora y los cosidos reciben su código. */
  async function registrarImpresion() {
    setGuardando(true)
    try {
      await anotarImpresion()
      toast.success('Las etiquetas quedaron registradas como impresas.')
      setPreguntando(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo registrar la impresión.')
    } finally {
      setGuardando(false)
    }
  }

  async function anotarImpresion() {
    if (tipo === 'documento' && documentosAImprimir.length > 0) {
      await Promise.all(documentosAImprimir.filter((d) => marcada(`documento:${d.id}`)).map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
    } else if (tipo === 'solicitud') {
      await Promise.all(docsDeStolicitud.filter((d) => marcada(`documento:${d.id}`)).map((d) => servicios.documentos.imprimirEtiqueta(d.id, actor)))
      // Los cosidos que todavía no tenían código lo reciben ahora, en el mismo orden en que se ve en la vista previa.
      const cocidosPorAnotar = pedidosDeCocidos.filter((p) => marcada(`cosido:${claveDeCocido(p.cajaId, p.texto)}`))
      if (cocidosPorAnotar.length > 0) await servicios.contenedores.imprimirEtiquetas(cocidosPorAnotar, actor)
      await Promise.all(cajasDeLaSolicitud.filter((c) => marcada(`caja:${c.id}`)).map((c) => servicios.cajas.imprimirEtiqueta(c.id, actor)))
    } else if (tipo === 'contenedor') {
      const cocidosPorAnotar = pedidosDeCocidos.filter((p) => marcada(`cosido:${claveDeCocido(p.cajaId, p.texto)}`))
      if (cocidosPorAnotar.length > 0) await servicios.contenedores.imprimirEtiquetas(cocidosPorAnotar, actor)
    } else if (tipo === 'caja') {
      await Promise.all(cajasElegidas.filter((c) => marcada(`caja:${c.id}`)).map((c) => servicios.cajas.imprimirEtiqueta(c.id, actor)))
    }
    setVersion((v) => v + 1)
  }

  const numeroDeCaja = (cajaId: string | null) => (cajaId ? (consultaCajas.datos ?? []).find((c) => c.id === cajaId)?.numero ?? '' : '')

  const documentosAImprimir = tipo === 'documento' ? documentosDeSeleccion : tipo === 'solicitud' ? docsDeStolicitud : []
  const cajaPorId = (cajaId: string) => (consultaCajas.datos ?? []).find((c) => c.id === cajaId)
  // Cada etiqueta con su clave: en la vista previa se puede marcar cuáles se imprimen y cuáles no.
  const items: { clave: string; nodo: ReactNode; pdf: EtiquetaParaPdf }[] = [
    ...(tipo === 'caja'
      ? cajasElegidas.map((c) => ({ clave: `caja:${c.id}`, nodo: <EtiquetaCajaChica caja={c} gerencia={nombreGerencia(c.gerenciaId)} anchoMm={anchoMm} altoMm={altoMm} />, pdf: pdfDeCaja(c, nombreGerencia(c.gerenciaId)) }))
      : []),
    ...documentosAImprimir.map((d) => ({
      clave: `documento:${d.id}`,
      nodo: <EtiquetaDocumento documento={d} gerencia={nombreGerencia(d.gerenciaId)} caja={numeroDeCaja(d.cajaId)} anchoMm={anchoMm} altoMm={altoMm} />,
      pdf: { cabecera: nombreGerencia(d.gerenciaId), codigo: d.codigoBarras, lineas: [ubicacionDeDocumento(numeroDeCaja(d.cajaId), d.contenedor), d.titulo].filter(Boolean) },
    })),
    ...(tipo === 'contenedor' || tipo === 'solicitud'
      ? previas.map((vista) => {
          const cajaDe = cajaPorId(vista.cajaId)
          return {
            clave: `cosido:${claveDeCocido(vista.cajaId, vista.texto)}`,
            nodo: <EtiquetaContenedor vista={vista} numeroCaja={cajaDe?.numero ?? ''} gerencia={cajaDe ? nombreGerencia(cajaDe.gerenciaId) : ''} anchoMm={anchoMm} altoMm={altoMm} />,
            pdf: {
              cabecera: `Cosido${cajaDe ? ` · ${nombreGerencia(cajaDe.gerenciaId)}` : ''}`,
              codigo: vista.codigo,
              lineas: [`Caja ${cajaDe?.numero ?? ''} · ${vista.texto}`, `${vista.documentos} ${vista.documentos === 1 ? 'documento' : 'documentos'} · ${ETIQUETAS_ESTADO_CONTENEDOR[vista.estado]}`],
            },
          }
        })
      : []),
    ...(tipo === 'solicitud'
      ? cajasDeLaSolicitud.map((c) => ({ clave: `caja:${c.id}`, nodo: <EtiquetaCajaChica caja={c} gerencia={nombreGerencia(c.gerenciaId)} anchoMm={anchoMm} altoMm={altoMm} />, pdf: pdfDeCaja(c, nombreGerencia(c.gerenciaId)) }))
      : []),
  ]
  const marcadas = items.filter((i) => marcada(i.clave))
  const haySeleccion = items.length > 0
  const puedeImprimir = haySeleccion && medidasValidas && marcadas.length > 0
  const totalEtiquetas = marcadas.length
  const motivoSinImprimir = !haySeleccion
    ? `Elige ${QUE_ELEGIR[tipo]} para poder imprimir.`
    : !medidasValidas
      ? 'Las medidas del papel están fuera de lo permitido.'
      : marcadas.length === 0
        ? 'Marca al menos una etiqueta para imprimir.'
        : null
  // Si cambia lo elegido, vuelven a marcarse todas.
  useEffect(() => {
    setDesmarcadas(new Set())
  }, [tipo, codigo, documentosMarcados, solicitudesMarcadas, cajasMarcadas, cosidosMarcados, selecciones, conFamilia])

  function alternar(clave: string, marcar: boolean) {
    setDesmarcadas((actual) => {
      const nuevo = new Set(actual)
      if (marcar) nuevo.delete(clave)
      else nuevo.add(clave)
      return nuevo
    })
  }

  function alternarDocumento(documentoId: string, marcar: boolean) {
    const siguiente = new Set(documentosMarcados)
    if (marcar) siguiente.add(documentoId)
    else siguiente.delete(documentoId)
    setDocumentosMarcados(siguiente)
    setCodigo(siguiente.size === 1 ? [...siguiente][0] ?? '' : '')
    setConFamilia(false)
  }

  function seleccionarVisibles(marcar: boolean) {
    const siguiente = new Set(documentosMarcados)
    for (const documentoVisible of documentosParaTabla) {
      if (marcar) siguiente.add(documentoVisible.id)
      else siguiente.delete(documentoVisible.id)
    }
    setDocumentosMarcados(siguiente)
    setCodigo(siguiente.size === 1 ? [...siguiente][0] ?? '' : '')
    setConFamilia(false)
  }

  const conCambio = (actual: ReadonlySet<string>, ids: readonly string[], marcar: boolean) => {
    const siguiente = new Set(actual)
    for (const id of ids) {
      if (marcar) siguiente.add(id)
      else siguiente.delete(id)
    }
    return siguiente
  }

  /** Marcar una solicitud la despliega para ver lo que tiene; con «Seleccionar visibles» no se despliegan todas. */
  function marcarSolicitudes(ids: string[], marcar: boolean) {
    setSolicitudesMarcadas((actual) => conCambio(actual, ids, marcar))
    if (ids.length === 1 || !marcar) setSolicitudesAbiertas((actual) => conCambio(actual, ids, marcar))
  }

  const marcadosEnLaPestana = { documento: documentosMarcados, solicitud: solicitudesMarcadas, caja: cajasMarcadas, contenedor: cosidosMarcados }[tipo]

  function limpiarSeleccion() {
    if (tipo === 'documento') {
      setDocumentosMarcados(new Set())
      setCodigo('')
      setConFamilia(false)
    } else if (tipo === 'solicitud') {
      setSolicitudesMarcadas(new Set())
      setSolicitudesAbiertas(new Set())
      setSelecciones({})
    } else if (tipo === 'caja') setCajasMarcadas(new Set())
    else setCosidosMarcados(new Set())
  }

  /** Descarga las etiquetas marcadas en un PDF: una por página, del tamaño del papel elegido. */
  function descargarPdf() {
    try {
      const pdf = crearPdfDeEtiquetas(marcadas.map((i) => i.pdf), anchoMm, altoMm)
      const enlace = document.createElement('a')
      enlace.href = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }))
      enlace.download = `etiquetas-${marcadas[0]?.pdf.codigo ?? ''}${marcadas.length > 1 ? `-y-${marcadas.length - 1}-mas` : ''}.pdf`
      document.body.appendChild(enlace)
      enlace.click()
      enlace.remove()
      window.setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
      toast.success(`PDF descargado: ${marcadas.length} ${marcadas.length === 1 ? 'etiqueta' : 'etiquetas'}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el PDF.')
    }
  }

  function cambiarTipo(nuevoTipo: TipoEtiqueta) {
    if (nuevoTipo === tipo) return
    setTipo(nuevoTipo)
    setMedidas(null)
    setOtroTamano(false)
    // Cada pestaña recuerda lo que se marcó en ella.
    setCodigo(nuevoTipo === 'documento' && documentosMarcados.size === 1 ? ([...documentosMarcados][0] ?? '') : '')
    setConFamilia(false)
  }

  const gerenciaCorta = (id: string) => rutaGerencia(id, gerencias)
  const filasDeSolicitudes = deCadaSolicitud
    .filter(({ solicitud, resumen }) => {
      const faltan = Object.values(resumen).reduce((n, g) => n + g.sinImprimir, 0)
      return (
        (origenDocumentos === 'todos' || solicitud.formato === origenDocumentos) &&
        deLaGerencia(solicitud.gerenciaId) &&
        pasaImpresion(faltan > 0) &&
        coincide(`${solicitud.codigoGenerico} ${solicitud.solicitante} ${nombreGerencia(solicitud.gerenciaId)} ${gerenciaCorta(solicitud.gerenciaId)} ${solicitud.observaciones ?? ''}`)
      )
    })
    .map(({ solicitud, etiquetas, resumen, seleccion, aImprimir }) => {
      const grupos = Object.values(resumen)
      const total = grupos.reduce((n, g) => n + g.total, 0)
      const faltan = grupos.reduce((n, g) => n + g.sinImprimir, 0)
      const ultima = grupos.map((g) => g.ultima).filter((f): f is string => f !== null).sort().at(-1)
      return {
        id: solicitud.id,
        nombre: `la solicitud ${solicitud.codigoGenerico}`,
        celdas: [
          <span className="font-mono font-semibold text-primary">{solicitud.codigoGenerico}</span>,
          <>
            <span className="block text-[13px] font-medium">{gerenciaCorta(solicitud.gerenciaId)}</span>
            <span className="block text-muted-foreground">{solicitud.solicitante}</span>
          </>,
          <span className="tabular-nums">{etiquetas.documentos.length}</span>,
          <span className="text-muted-foreground">{ETIQUETAS_FORMATO_SOLICITUD[solicitud.formato]}</span>,
          total === 0 ? (
            <span className="text-muted-foreground">Sin etiquetas</span>
          ) : faltan === 0 && ultima ? (
            <span className="font-medium text-primary">Impresas {formatearFecha(ultima.slice(0, 10))}</span>
          ) : faltan === total ? (
            <EstadoDeImpresion fecha={null} />
          ) : (
            <span className="font-medium text-amber-700">
              {total - faltan} de {total} impresas
            </span>
          ),
        ],
        detalle: (
          <PanelDeSeleccionDeEtiquetas
            resumen={resumen}
            seleccion={seleccion}
            aImprimir={aImprimir}
            alCambiar={(nueva) => {
              setSelecciones((actual) => ({ ...actual, [solicitud.id]: nueva }))
              // Elegir qué imprimir de una solicitud ya es querer imprimirla.
              setSolicitudesMarcadas((actual) => conCambio(actual, [solicitud.id], true))
            }}
            renglones={{
              documentos: etiquetas.documentos.map((d) => ({ id: d.id, codigo: d.codigoBarras, titulo: d.titulo, impresa: impresionDe(`documento:${d.id}`) })),
              cosidos: etiquetas.cosidos.map((p) => {
                const clave = claveDeCocido(p.cajaId, p.texto)
                const cocido = todosLosCocidos.find((c) => c.clave === clave)
                return { id: clave, codigo: cocido?.codigo ?? 'Sin código', titulo: `${p.texto} · caja ${numeroDeCaja(p.cajaId)}`, impresa: cocido?.registroId ? impresionDe(`contenedor:${cocido.registroId}`) : null }
              }),
              cajas: etiquetas.cajas.map((id) => ({ id, codigo: numeroDeCaja(id), titulo: cajaPorId(id)?.ubicacion || 'Sin ubicación', impresa: impresionDe(`caja:${id}`) })),
            }}
          />
        ),
      }
    })

  const filasDeCajas = (consultaCajas.datos ?? [])
    .filter(
      (c) =>
        deLaGerencia(c.gerenciaId) &&
        pasaImpresion(impresionDe(`caja:${c.id}`) === null) &&
        coincide(`${c.numero} ${nombreGerencia(c.gerenciaId)} ${gerenciaCorta(c.gerenciaId)} ${c.ubicacion} ${c.descripcion}`),
    )
    .map((c) => {
      const cosidos = todosLosCocidos.filter((x) => x.cajaId === c.id && x.documentos > 0).length
      const documentos = (consultaDocs.datos ?? []).filter((d) => d.cajaId === c.id && d.estado !== 'anulado').length
      return {
        id: c.id,
        nombre: `la caja ${c.numero}`,
        celdas: [
          <span className="font-mono font-semibold text-primary">{c.numero}</span>,
          <>
            <span className="block text-[13px] font-medium">{gerenciaCorta(c.gerenciaId)}</span>
            <span className="block text-muted-foreground">{c.ubicacion || 'Sin ubicación'}</span>
          </>,
          <span className="text-muted-foreground">{ETIQUETAS_PROCESO_DE_CAJA[c.proceso]}</span>,
          <>
            <span className="block">{cosidos} {cosidos === 1 ? 'cosido' : 'cosidos'}</span>
            <span className="block text-muted-foreground">{documentos} {documentos === 1 ? 'doc.' : 'docs.'}</span>
          </>,
          <EstadoDeImpresion fecha={impresionDe(`caja:${c.id}`)} />,
        ],
      }
    })

  const filasDeCosidos = todosLosCocidos
    .map((c) => ({ ...c, gerenciaId: cajaPorId(c.cajaId)?.gerenciaId ?? '', impresa: c.registroId ? impresionDe(`contenedor:${c.registroId}`) : null }))
    .filter((c) => deLaGerencia(c.gerenciaId) && pasaImpresion(c.impresa === null) && coincide(`${c.texto} ${c.numeroCaja} ${c.codigo ?? ''} ${gerenciaCorta(c.gerenciaId)}`))
    .map((c) => ({
      id: c.clave,
      nombre: `${c.texto} de la caja ${c.numeroCaja}`,
      celdas: [
        c.codigo ? <span className="font-mono font-semibold text-primary">{c.codigo}</span> : <span className="text-muted-foreground">Se asigna al imprimir</span>,
        <>
          <span className="block text-[13px] font-medium">{c.texto}</span>
          <span className="block text-muted-foreground">Caja {c.numeroCaja}</span>
        </>,
        <span>{gerenciaCorta(c.gerenciaId)}</span>,
        <span className="tabular-nums">{c.documentos}</span>,
        <EstadoDeImpresion fecha={c.impresa} />,
      ],
    }))

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <EncabezadoPagina
          titulo="Impresión de etiquetas"
          descripcion={DESCRIPCIONES[tipo]}
          acciones={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={descargarPdf} disabled={!puedeImprimir} title={motivoSinImprimir ?? undefined}>
                <Download className="size-4" aria-hidden />
                Descargar PDF ({totalEtiquetas})
              </Button>
              <Button onClick={() => void imprimir()} disabled={!puedeImprimir} title={motivoSinImprimir ?? undefined}>
                <Printer className="size-4" aria-hidden />
                Imprimir etiquetas ({totalEtiquetas})
              </Button>
            </div>
          }
        />
      </div>

      <Card className="gap-0 py-0 print:hidden">
        <CardContent className="space-y-3 p-3">
          <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-64 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    aria-label="Buscar"
                    placeholder={BUSCAR_POR[tipo]}
                    className="pl-9"
                    value={busquedaDocumentos}
                    onChange={(evento) => setBusquedaDocumentos(evento.target.value)}
                  />
                </div>
            <FiltroDeGerencia valor={gerenciaFiltrada} alCambiar={setGerenciaFiltrada} />
            <Tabs value={filtroImpresion} onValueChange={(valor) => setFiltroImpresion(valor as FiltroDeImpresion)}>
              <TabsList aria-label="Estado de impresión">
                <TabsTrigger value="todas" className="data-[state=active]:text-primary">Todas</TabsTrigger>
                <TabsTrigger value="pendientes" className="data-[state=active]:text-primary">Sin imprimir</TabsTrigger>
                <TabsTrigger value="impresas" className="data-[state=active]:text-primary">Impresas</TabsTrigger>
              </TabsList>
            </Tabs>
            {/* Cajas y cosidos son siempre físicos. */}
            {(tipo === 'documento' || tipo === 'solicitud') && (
              <Tabs value={origenDocumentos} onValueChange={(valor) => setOrigenDocumentos(valor as OrigenEtiqueta)}>
                <TabsList className="grid w-48 grid-cols-3" aria-label="Origen">
                  <TabsTrigger value="todos" className="data-[state=active]:text-primary">Todos</TabsTrigger>
                  <TabsTrigger value="fisico" className="data-[state=active]:text-primary">Físico</TabsTrigger>
                  <TabsTrigger value="digital" className="data-[state=active]:text-primary">Digital</TabsTrigger>
                </TabsList>
              </Tabs>
            )}

            <div className="flex items-center gap-2">
              <Label htmlFor="tamano-etiqueta" className="text-xs text-muted-foreground">Tamaño:</Label>
              <Select
                value={tamanoElegido}
                onValueChange={(valor) => {
                  if (valor === 'otro') {
                    setOtroTamano(true)
                    setMedidas({ ancho: anchoMm, alto: altoMm })
                    return
                  }
                  const tamano = TAMANOS.find((item) => item.id === valor)
                  if (tamano) {
                    setOtroTamano(false)
                    setMedidas({ ancho: tamano.ancho, alto: tamano.alto })
                  }
                }}
              >
                <SelectTrigger id="tamano-etiqueta" className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANOS.map((tamano) => (
                    <SelectItem key={tamano.id} value={tamano.id}>{tamano.etiqueta}</SelectItem>
                  ))}
                  <SelectItem value="otro">Otro tamaño…</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {otroTamano && (
            <div className="grid max-w-md grid-cols-2 gap-3 border-t pt-3">
              <div className="space-y-1">
                <Label htmlFor="ancho-mm">Ancho (mm)</Label>
                <Input
                  id="ancho-mm"
                  type="number"
                  min={LIMITES.anchoMin}
                  max={LIMITES.anchoMax}
                  value={anchoMm}
                  onChange={(evento) => setMedidas({ ancho: Number(evento.target.value), alto: altoMm })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="alto-mm">Alto (mm)</Label>
                <Input
                  id="alto-mm"
                  type="number"
                  min={LIMITES.altoMin}
                  max={LIMITES.altoMax}
                  value={altoMm}
                  onChange={(evento) => setMedidas({ ancho: anchoMm, alto: Number(evento.target.value) })}
                />
              </div>
              {!medidasValidas && (
                <p className="col-span-2 text-xs text-destructive" role="alert">
                  El ancho va de {LIMITES.anchoMin} a {LIMITES.anchoMax} mm y el alto de {LIMITES.altoMin} a {LIMITES.altoMax} mm.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 print:hidden lg:grid-cols-[minmax(0,1.35fr)_minmax(20rem,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden py-0">
          <div role="group" aria-label="Tipo de etiqueta" className="border-b p-2">
            <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
              {(Object.keys(ETIQUETAS_TIPO) as TipoEtiqueta[]).map((opcion) => (
                <button
                  key={opcion}
                  type="button"
                  aria-pressed={tipo === opcion}
                  onClick={() => cambiarTipo(opcion)}
                  className={`flex-auto rounded-md px-3 py-1.5 text-xs font-medium ${tipo === opcion ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}
                >
                  {ETIQUETAS_TIPO[opcion]}
                </button>
              ))}
            </div>
          </div>
          {tipo === 'solicitud' && (
            <TablaDeEtiquetas
              key="solicitud"
              etiqueta="Solicitudes"
              vacio="No hay solicitudes que coincidan."
              columnas={[
                { titulo: 'Solicitud', ancho: 'w-[18%]' },
                { titulo: 'Gerencia / Solicitante', ancho: 'w-[34%]' },
                { titulo: 'Documentos', ancho: 'w-[14%]' },
                { titulo: 'Origen', ancho: 'w-[12%]' },
                { titulo: 'Etiquetas', ancho: 'w-[22%]' },
              ]}
              filas={filasDeSolicitudes}
              filtro={claveDeFiltro}
              marcadas={solicitudesMarcadas}
              alMarcar={marcarSolicitudes}
              abiertas={solicitudesAbiertas}
              alDesplegar={(id, abrir) => setSolicitudesAbiertas((actual) => conCambio(actual, [id], abrir))}
            />
          )}
          {tipo === 'caja' && (
            <TablaDeEtiquetas
              key="caja"
              etiqueta="Cajas"
              vacio="No hay cajas que coincidan."
              columnas={[
                { titulo: 'Código de caja', ancho: 'w-[18%]' },
                { titulo: 'Gerencia / Ubicación', ancho: 'w-[29%]' },
                { titulo: 'Archivo', ancho: 'w-[17%]' },
                { titulo: 'Contenido', ancho: 'w-[16%]' },
                { titulo: 'Etiqueta', ancho: 'w-[20%]' },
              ]}
              filas={filasDeCajas}
              filtro={claveDeFiltro}
              marcadas={cajasMarcadas}
              alMarcar={(ids, marcar) => setCajasMarcadas((actual) => conCambio(actual, ids, marcar))}
            />
          )}
          {tipo === 'contenedor' && (
            <>
              <TablaDeEtiquetas
                key="contenedor"
                etiqueta="Cosidos"
                vacio="No hay cosidos que coincidan."
                columnas={[
                  { titulo: 'Código de cosido', ancho: 'w-[20%]' },
                  { titulo: 'Cosido / Caja', ancho: 'w-[24%]' },
                  { titulo: 'Gerencia', ancho: 'w-[24%]' },
                  { titulo: 'Documentos', ancho: 'w-[13%]' },
                  { titulo: 'Etiqueta', ancho: 'w-[19%]' },
                ]}
                filas={filasDeCosidos}
                filtro={claveDeFiltro}
                marcadas={cosidosMarcados}
                alMarcar={(ids, marcar) => setCosidosMarcados((actual) => conCambio(actual, ids, marcar))}
              />
              <p className="border-t px-3 py-2 text-xs text-muted-foreground">El código del cosido lo asigna el sistema la primera vez que se imprime su etiqueta.</p>
            </>
          )}
          {tipo === 'documento' && (
            <>
            <div className="flex items-center justify-between gap-3 border-b px-3 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  aria-label="Seleccionar visibles"
                  checked={documentosParaTabla.length > 0 && documentosParaTabla.every((item) => documentosMarcados.has(item.id))}
                  onCheckedChange={(valor) => seleccionarVisibles(valor === true)}
                />
                Seleccionar visibles
              </label>
              <span className="text-xs text-muted-foreground" aria-live="polite">
                {documentosMarcados.size} seleccionado(s)
              </span>
            </div>
            {documentosDeSeleccion.length >= 1 && documentosMarcados.size === 1 && documento && familiaDelDoc.length > 1 && (
              <label className="flex items-start gap-2 border-b px-4 py-3 text-sm">
                <Checkbox checked={conFamilia} onCheckedChange={(valor) => setConFamilia(valor === true)} className="mt-0.5" />
                <span>
                  Imprimir también el principal y todos sus adjuntos
                  <span className="block text-xs text-muted-foreground">{familiaDelDoc.length} documentos en total.</span>
                </span>
              </label>
            )}
            <CardContent className="p-0">
              {!consultaDocs.datos ? (
                <div className="p-4"><EsqueletoFilas filas={5} /></div>
              ) : documentosParaTabla.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">No hay documentos que coincidan con la búsqueda y los filtros.</p>
              ) : (
                <>
                <div className="max-h-[calc(100vh-22rem)] min-h-72 overflow-auto">
                  <table className="w-full table-fixed text-left text-sm">
                    <thead className="sticky top-0 z-20 border-b bg-muted text-xs text-muted-foreground">
                      <tr>
                        <th className="w-10 bg-muted px-3 py-2"><span className="sr-only">Seleccionar</span></th>
                        <th className="w-[20%] bg-muted px-2 py-2">Cód. documento</th>
                        <th className="w-[38%] bg-muted px-2 py-2">Documento / Solicitud</th>
                        <th className="w-[16%] bg-muted px-2 py-2">Origen</th>
                        <th className="w-[26%] bg-muted px-2 py-2">Etapa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {paginasDeDocumentos.filas.map((fila) => {
                        const marcado = documentosMarcados.has(fila.id)
                        const solicitudDeFila = (consultaSolicitudes.datos ?? []).find((item) => item.id === fila.solicitudId)
                        const etapa = etapaVisibleDeEtiqueta(fila.estado)
                        const colorEtapa = etapa === 'Digitalización'
                          ? 'text-sky-700'
                          : etapa === 'Control de calidad'
                            ? 'text-amber-700'
                            : etapa === 'Producción'
                              ? 'text-teal-700'
                              : 'text-cyan-700'
                        const puntoEtapa = etapa === 'Digitalización'
                          ? 'bg-sky-600'
                          : etapa === 'Control de calidad'
                            ? 'bg-amber-600'
                            : etapa === 'Producción'
                              ? 'bg-teal-600'
                              : 'bg-cyan-600'
                        const IconoOrigen = fila.formato === 'digital' ? HardDrive : FileText
                        const colorOrigen = fila.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'
                        return (
                          <tr
                            key={fila.id}
                            className={`cursor-pointer align-top hover:bg-muted/40 ${marcado ? 'bg-primary/5' : ''}`}
                            onClick={() => alternarDocumento(fila.id, !marcado)}
                          >
                            <td className="px-3 py-2" onClick={(evento) => evento.stopPropagation()}>
                              <Checkbox
                                aria-label={`Seleccionar ${fila.codigoBarras}`}
                                checked={marcado}
                                onCheckedChange={(valor) => alternarDocumento(fila.id, valor === true)}
                              />
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 font-mono text-xs font-semibold text-primary">
                              {fila.codigoBarras}
                            </td>
                            <td className="px-2 py-2">
                              <div className="line-clamp-2 text-[13px] leading-snug font-medium">{fila.titulo}</div>
                              <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                {solicitudDeFila?.codigoGenerico ?? 'Sin solicitud'}
                                {fila.codigoDocumento ? ` · ${fila.codigoDocumento}` : ''}
                              </div>
                            </td>
                            <td className={`px-2 py-2 text-xs ${colorOrigen}`}>
                              <span className="inline-flex items-center gap-1.5">
                                <IconoOrigen className="size-3.5" aria-hidden />
                                {ETIQUETAS_FORMATO_SOLICITUD[fila.formato]}
                              </span>
                            </td>
                            <td className={`px-2 py-2 text-xs font-medium ${colorEtapa}`}>
                              <span className="inline-flex items-center gap-1.5">
                                <span className={`size-1.5 rounded-full ${puntoEtapa}`} aria-hidden />
                                {etapa}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <Paginacion {...paginasDeDocumentos} />
                </>
              )}
            </CardContent>
            </>
          )}
        </Card>

        <Card className="min-w-0 gap-0 overflow-hidden py-0">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b px-4 py-3 [.border-b]:pb-3">
            <div>
              <CardTitle className="text-sm font-semibold">Vista previa de etiquetas</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Archivo Digital · Código de barras · Código numérico
              </p>
              {items.length > 1 && (
                <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
                  {marcadas.length} de {items.length} etiquetas seleccionadas.
                  {' '}
                  <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setDesmarcadas(new Set())}>
                    Marcar todas
                  </button>
                  {' · '}
                  <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setDesmarcadas(new Set(items.map((item) => item.clave)))}>
                    Quitar todas
                  </button>
                </p>
              )}
            </div>
            {marcadosEnLaPestana.size > 0 && (
              <Button type="button" variant="ghost" size="xs" onClick={limpiarSeleccion}>
                Limpiar selección
              </Button>
            )}
          </CardHeader>
          <CardContent className="max-h-[calc(100vh-22rem)] min-h-72 overflow-y-auto bg-muted/30 p-4">
            {!haySeleccion ? (
              <div className="flex min-h-56 w-full flex-col items-center justify-center gap-3">
                <div
                  className="flex w-full max-w-xs flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed bg-background p-3"
                  style={{ aspectRatio: `${anchoMm} / ${altoMm}` }}
                  aria-hidden
                >
                  <div className="h-3 w-3/4 rounded-sm bg-muted-foreground/25" />
                  <div className="h-8 w-full rounded-sm bg-muted-foreground/20" />
                  <div className="h-2 w-1/2 rounded-sm bg-muted-foreground/25" />
                </div>
                <p className="text-center text-sm text-muted-foreground">
                  {tipo === 'solicitud' && elegidas.length > 0
                    ? 'Lo marcado ya está impreso. Despliega la solicitud y pulsa «Todo» para imprimirlo otra vez.'
                    : `Elige ${QUE_ELEGIR[tipo]} para ver aquí su etiqueta. Papel de ${anchoMm} × ${altoMm} mm.`}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col items-center gap-3">
                {items.map((item) => (
                  <li key={item.clave} className="flex flex-col items-center gap-1.5">
                    {items.length > 1 && (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                        <Checkbox checked={marcada(item.clave)} onCheckedChange={(valor) => alternar(item.clave, valor === true)} />
                        Imprimir esta etiqueta
                      </label>
                    )}
                    <div className={marcada(item.clave) ? '' : 'opacity-40'}>{item.nodo}</div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={preguntando} onOpenChange={(abierto) => !abierto && !guardando && setPreguntando(false)}>
        <DialogContent className="print:hidden">
          <DialogHeader>
            <DialogTitle>¿Se imprimieron las etiquetas?</DialogTitle>
            <DialogDescription>
              Si las imprimiste, las dejo registradas como impresas. Si cancelaste la impresión o algo salió mal, no las marco y puedes imprimirlas de nuevo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPreguntando(false)} disabled={guardando}>
              No, no se imprimieron
            </Button>
            <Button type="button" onClick={() => void registrarImpresion()} disabled={guardando}>
              Sí, se imprimieron
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Versión de impresión */}
      {puedeImprimir && (
        <div className="hoja-de-etiquetas hidden print:flex">
          {/*
            Las etiquetas van una al lado de otra desde arriba, en el papel que tenga la impresora.
            Sin margen de página, el navegador no agrega la fecha ni la dirección web.
          */}
          <style>
            {'@page { margin: 0; } .hoja-de-etiquetas { flex-wrap: wrap; justify-content: center; align-content: flex-start; gap: 4mm; padding: 10mm 5mm; box-decoration-break: clone; } .hoja-de-etiquetas > * { break-after: auto !important; break-inside: avoid; }'}
          </style>
          {marcadas.map((i) => (
            <Fragment key={i.clave}>{i.nodo}</Fragment>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Componentes de etiqueta ----------

const ubicacionDeDocumento = (caja: string, contenedor: string | null) => (caja ? `Caja ${caja}${contenedor ? ` · ${contenedor}` : ''}` : '')

const pdfDeCaja = (caja: { numero: string; ubicacion: string }, gerencia: string): EtiquetaParaPdf => ({
  cabecera: `Caja${gerencia ? ` · ${gerencia}` : ''}`,
  codigo: caja.numero,
  lineas: caja.ubicacion ? [caja.ubicacion] : [],
})

interface PropsEtiquetaDoc {
  documento: { codigoBarras: string; titulo: string; gerenciaId: string; cajaId: string | null; contenedor: string | null }
  gerencia: string
  caja: string
  anchoMm: number
  altoMm: number
}

/** Medidas del diseño de referencia, en milímetros: todo lo demás se escala a partir de ellas. */
const BASE_ANCHO_MM = 60
const BASE_ALTO_MM = 34

/**
 * Etiqueta de documento. El diseño está pensado para 60 x 34 mm y se escala si el papel es de otra medida.
 * De arriba abajo van, por prioridad: gerencia, código de barras, número, caja y contenedor, y título. El
 * alto es fijo y lo que sobre abajo se corta, así que si algo no cabe es el título y luego la caja, nunca
 * el código ni el número.
 */
function EtiquetaDocumento({ documento, gerencia, caja, anchoMm, altoMm }: PropsEtiquetaDoc) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, documento.codigoBarras, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      // Que las barras ocupen todo el ancho disponible y el alto que se les da, sea cual sea el tamaño.
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [documento.codigoBarras])

  const ubicacion = ubicacionDeDocumento(caja, documento.contenedor)

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta de documento ${documento.codigoBarras}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        {gerencia}
      </p>
      {/* Margen en blanco a los lados: los lectores lo necesitan para reconocer dónde empieza el código. */}
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {documento.codigoBarras}
      </p>
      {ubicacion && (
        <p className="flex-none truncate text-center leading-none" style={{ fontSize: pt(7) }}>
          {ubicacion}
        </p>
      )}
      <p className="flex-none truncate text-center leading-none text-gray-700" style={{ fontSize: pt(6) }}>
        {documento.titulo}
      </p>
    </div>
  )
}

interface PropsEtiquetaContenedor {
  vista: VistaPreviaDeContenedor
  numeroCaja: string
  gerencia: string
  anchoMm: number
  altoMm: number
}

/**
 * Etiqueta de un cosido: la gerencia, el código de barras, el código, la caja con el cosido («Caja 013000642 · Cosido 03») y
 * cuántos documentos tiene con su estado. Mismo tamaño y escala que la de documento.
 */
function EtiquetaContenedor({ vista, numeroCaja, gerencia, anchoMm, altoMm }: PropsEtiquetaContenedor) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, vista.codigo, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [vista.codigo])

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta del cosido ${vista.texto} de la caja ${numeroCaja}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        Cosido{gerencia ? ` · ${gerencia}` : ''}
      </p>
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {vista.codigo}
      </p>
      <p className="flex-none truncate text-center leading-none" style={{ fontSize: pt(7) }}>
        Caja {numeroCaja} · {vista.texto}
      </p>
      <p className="flex-none truncate text-center leading-none text-gray-700" style={{ fontSize: pt(6) }}>
        {vista.documentos} {vista.documentos === 1 ? 'documento' : 'documentos'} · {ETIQUETAS_ESTADO_CONTENEDOR[vista.estado]}
      </p>
    </div>
  )
}

interface PropsEtiquetaCajaChica {
  caja: { numero: string; tipo: string; ubicacion: string; gerenciaId: string }
  gerencia: string
  anchoMm: number
  altoMm: number
}

/** La etiqueta de caja en el mismo papel que las de documento y cosido, para imprimirlas todas de una vez desde una solicitud. */
function EtiquetaCajaChica({ caja, gerencia, anchoMm, altoMm }: PropsEtiquetaCajaChica) {
  const svgRef = useRef<SVGSVGElement>(null)
  const escala = Math.min(anchoMm / BASE_ANCHO_MM, altoMm / BASE_ALTO_MM)
  const pt = (tamano: number) => `${(tamano * escala).toFixed(2)}pt`
  const mm = (tamano: number) => `${(tamano * escala).toFixed(2)}mm`

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    try {
      JsBarcode(svg, caja.numero, { format: 'CODE128', width: 2, height: 40, displayValue: false, margin: 0 })
      const ancho = svg.getAttribute('width')
      const alto = svg.getAttribute('height')
      if (ancho && alto) svg.setAttribute('viewBox', `0 0 ${parseFloat(ancho)} ${parseFloat(alto)}`)
      svg.removeAttribute('width')
      svg.removeAttribute('height')
      svg.setAttribute('preserveAspectRatio', 'none')
    } catch {
      // código inválido: no renderizar
    }
  }, [caja.numero])

  return (
    <div
      className="flex flex-col overflow-hidden border border-gray-800 bg-white font-mono text-black break-after-page last:break-after-auto"
      style={{ width: `${anchoMm}mm`, height: `${altoMm}mm`, padding: mm(1.5), gap: mm(0.5) }}
      role="img"
      aria-label={`Etiqueta de caja ${caja.numero}`}
    >
      <p className="flex-none truncate text-center font-semibold uppercase leading-none tracking-wider" style={{ fontSize: pt(7) }}>
        Caja{gerencia ? ` · ${gerencia}` : ''}
      </p>
      <svg ref={svgRef} className="block flex-none self-center" style={{ height: mm(13), width: `calc(100% - ${mm(6)})` }} aria-hidden />
      <p className="flex-none text-center font-bold leading-none tracking-wider" style={{ fontSize: pt(11) }}>
        {caja.numero}
      </p>
      <p className="flex-none truncate text-center leading-none" style={{ fontSize: pt(7) }}>
        {caja.ubicacion}
      </p>
    </div>
  )
}
