import { sinRepetidos } from '@/modelo/historial'
import { Building2, CalendarDays, ChevronDown, ChevronRight, Eye, FileText, ScrollText, MapPin, Package, Search, Send, User, Images } from 'lucide-react'
import { normalizarTexto } from '@/lib/texto'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { ConPdf } from '@/components/comunes/ConPdf'
import { Resaltado } from '@/components/comunes/Resaltado'
import { coincideAlgo } from '@/lib/resaltar'
import { palabrasBuscadas } from '../busqueda/motorDeBusqueda'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { textoSinResponsable, cajasDelDocumento, motivoNoPuedeRegistrarEn, etapaDeEnvioDe, type EtapaDeEnvio, type Documento, type Solicitud, puedeEnCajas, motivoCantidadIncompleta } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes, esSupervisor } from '@/modelo/permisos'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { COLOR_ETAPA, ETAPAS, dos } from '../inicio/etapas'
import { agruparPorSolicitud, contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, eventoDeRecoleccion, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido, resumenDeDocumentos, transicionesDeEtapa, type FilaDeOperaciones, type PestanaDeOperaciones, recibioPdfHacePoco } from './operaciones'
import { Link, useSearchParams } from 'react-router-dom'
import { paginarEntrega } from '../documentos/entrega'
import { ObservacionesDeEtapa } from '../solicitudes/ObservacionesDeEtapa'
import { resumirHistorial, type LineaDeHistorial } from './historialResumido'
import { etapaDelDocumento } from './repositorio'
import { ArchivoIntermedioPorCaja } from '../cajas/ArchivoIntermedioPorCaja'
import { ArchivoIntermedioPorDocumento } from '../cajas/ArchivoIntermedioPorDocumento'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { CargaMasivaDePdf } from './CargaMasivaDePdf'
import { CeldaDeCantidad } from './CeldaDeCantidad'
import { DialogoDeEnvio } from './DialogoDeEnvio'
import { EstadoDeCarga } from './EstadoDelDocumento'
import { datosFisicosDe, faltasDelDocumento } from './faltasDelDocumento'
import { DialogoRecoleccion } from './DialogoRecoleccion'
import { PdfDeLaSolicitud } from './PdfDeLaSolicitud'
import { PanelDetalleDeEntrega } from './PanelDetalleDeEntrega'
import { PanelDetalleDeDocumento } from '../busqueda/PanelDetalleDeDocumento'

/** En Operaciones la última etapa se llama «Archivo Intermedio»: de ahí salen a Archivo Final. */
const tituloDeEtapa = (e: { id: string; titulo: string }) => (e.id === 'archivo' ? 'Archivo Intermedio' : e.titulo.slice(4))

const PESTANAS: { id: PestanaDeOperaciones; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  ...ETAPAS.map((e) => ({ id: e.id as PestanaDeOperaciones, etiqueta: tituloDeEtapa(e) })),
]
const COLUMNAS = ['Cód. ingreso', 'Documentos', 'Solicitud / tipo', 'Origen', 'Gerencia propietaria', 'Etapa', 'Responsable', 'Tiempo', 'Detalle', 'Log']
/** En Recolección solo lo necesario para recoger; ahí «Estado» es desde donde se pasa a Ingreso. */
const COLUMNAS_DE_RECOLECCION = ['Cód. ingreso', 'Documentos', 'Solicitud', 'Estado', 'Responsable', 'Tiempo', 'Acciones']
/** En estas pestañas las solicitudes se marcan para pasarlas, completas, a la etapa siguiente. */
const ENVIO_DESDE: Partial<Record<PestanaDeOperaciones, EtapaDeEnvio | 'ingreso'>> = { ingreso: 'ingreso', procesamiento: 'en_proceso', calidad: 'en_calidad', digitalizacion: 'en_digitalizacion' }
const SIGUIENTE: Partial<Record<PestanaDeOperaciones, string>> = { ingreso: 'Producción', procesamiento: 'Control de Calidad', calidad: 'Digitalización', digitalizacion: 'Archivo Intermedio' }
/** La etapa solo se repite en «Todas»: en las demás pestañas ya la dice la pestaña. */
const columnasDe = (pestana: PestanaDeOperaciones) =>
  pestana === 'todas'
    ? COLUMNAS
    : pestana === 'recoleccion'
      ? COLUMNAS_DE_RECOLECCION
      : // En Digitalización, además, cuántos documentos ya tienen su PDF.
        COLUMNAS.flatMap((c) => (c !== 'Etapa' ? [c] : pestana === 'digitalizacion' ? ['Estado', 'PDF'] : ['Estado']))
/** Cada cuánto se vuelve a leer la lista, para que el seguimiento se mantenga al día sin recargar. */
const REFRESCO_MS = 30_000
const POR_PAGINA = 15

/**
 * «Operaciones y seguimiento»: todas las solicitudes activas y sus documentos por etapa, con quién es el responsable y cuánto
 * llevan así. El responsable se puede cambiar desde aquí mientras la solicitud no haya cerrado su registro.
 */
export function PantallaOperaciones() {
  const actor = useActor()
  const { gerencias, usuarios, tiposDocumentales, campos } = useDatosComunes()
  const [parametros, setParametros] = useSearchParams()
  const [texto, setTexto] = useState('')
  const [recogiendo, setRecogiendo] = useState<Solicitud | null>(null)
  const [logAbierto, setLogAbierto] = useState<(FilaDeOperaciones & { variosDocumentos?: boolean }) | null>(null)
  // Las solicitudes con sus documentos a la vista: al tocar, una a la vez; con «Desplegar todas», varias.
  const [desplegadas, setDesplegadas] = useState<{ ids: ReadonlySet<string>; varias: boolean }>({ ids: new Set(), varias: false })
  // El detalle de una solicitud y el de uno de sus documentos.
  const [detalleDe, setDetalleDe] = useState<(FilaDeOperaciones & { documentosDelGrupo: Documento[] }) | null>(null)
  const [documentoAbierto, setDocumentoAbierto] = useState<Documento | null>(null)
  // La solicitud de la que se está viendo qué PDF están cargados y cuáles faltan.
  const [pdfDe, setPdfDe] = useState<{ solicitud: Solicitud; documentos: Documento[] } | null>(null)
  // Solo lo que tiene esta persona como responsable.
  const [soloMias, setSoloMias] = useState(false)
  const vista = parametros.get('vista') === 'caja' ? 'caja' : 'documento'
  // Lo marcado en Archivo Intermedio se conserva al pasar de Vista Documento a Vista Caja y al revés.
  const [marcadosAI, setMarcadosAI] = useState<ReadonlySet<string>>(new Set())
  // Junto a «Organizar cajas»: ahí ponen las dos vistas el aviso y el botón de enviar a Archivo Final.
  const [lugarDeEnvio, setLugarDeEnvio] = useState<HTMLDivElement | null>(null)
  const pestanaPedida = parametros.get('etapa')
  const pestana: PestanaDeOperaciones = PESTANAS.some((p) => p.id === pestanaPedida) ? (pestanaPedida as PestanaDeOperaciones) : 'todas'
  const columnas = columnasDe(pestana)
  const enRecoleccion = pestana === 'recoleccion'
  const etapaDelEnvio = ENVIO_DESDE[pestana]
  // Las solicitudes marcadas; al enviarlas, las que piden datos pasan una ventana por vez (la cola).
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set())
  const [cola, setCola] = useState<{ solicitud: Solicitud; etapa: EtapaDeEnvio; documentos: Documento[]; algunos?: boolean }[]>([])
  const [aProduccion, setAProduccion] = useState<Solicitud[]>([])
  useEffect(() => setMarcadas(new Set()), [pestana, soloMias])
  // En cada lista desplegada: lo que se busca y los documentos marcados para enviar solo esos.
  const [buscadoEnListas, setBuscadoEnListas] = useState<Record<string, string>>({})
  const [documentosMarcados, setDocumentosMarcados] = useState<ReadonlySet<string>>(new Set())
  const olvidarListas = () => {
    setBuscadoEnListas({})
    setDocumentosMarcados(new Set())
  }
  useEffect(() => {
    olvidarListas()
    setDesplegadas((antes) => (antes.varias ? { ids: new Set(), varias: false } : antes))
  }, [pestana])
  const conEtapa = pestana === 'todas' || enRecoleccion

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, historial] = await Promise.all([
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.documentos),
      listarTodo(servicios.historial),
    ])
    // Solicitudes de las que ya pasó una parte al Archivo y todavía queda algo en Digitalización.
    const parciales = new Map<string, string>()
    for (const s of solicitudes) {
      if (s.estado !== 'en_digitalizacion') continue
      const suyos = documentos.filter((d) => d.solicitudId === s.id && d.estado !== 'anulado')
      const pasaron = suyos.filter((d) => d.estado === 'publicado').length
      if (pasaron > 0) parciales.set(s.id, `${pasaron} de ${suyos.length} ya en Archivo`)
    }
    // Cuántos documentos tiene registrados cada solicitud, en cualquier etapa.
    const registradosPor = new Map<string, number>()
    for (const d of documentos) if (d.estado !== 'anulado') registradosPor.set(d.solicitudId, (registradosPor.get(d.solicitudId) ?? 0) + 1)
    return { filas: filasDeOperaciones(solicitudes, documentos, historial), registradosPor, parciales, cajas: await listarTodo(servicios.cajas) }
  }, 'operaciones')
  const { reintentar } = consulta
  useEffect(() => {
    const reloj = window.setInterval(reintentar, REFRESCO_MS)
    return () => window.clearInterval(reloj)
  }, [reintentar])

  /** Una solicitud que todavía no tiene documentos, en la que esta persona puede registrar. */
  const sePuedeRegistrar = (f: FilaDeOperaciones) => !f.documento && motivoNoPuedeRegistrarEn(f.solicitud, actor) === null
  const equipo = useMemo(() => usuarios.filter((u) => u.activo && u.roles.some(esOperativo)), [usuarios])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')
  const todas = consulta.datos?.filas ?? []
  const filas = useMemo(() => (soloMias ? todas.filter((f) => f.solicitud.responsableId === actor.usuarioId) : todas), [todas, soloMias, actor.usuarioId])
  // Hasta Digitalización se sigue por solicitud; en Archivo Intermedio, por documento o por caja.
  const cuenta = useMemo(() => contarPorEtapa(agruparPorSolicitud(filas).map((g) => g.filas[0]!)), [filas])
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'
  const visibles = useMemo(
    () => filtrarOperaciones(filas, pestana, texto, (id) => (id ? nombreDe(id) : ''), (f) => `${rutaGerencia(f.solicitud.gerenciaId, gerencias)} ${f.solicitud.tipoDocumentalIds.map((id) => tipoDe(id)).join(' ')} ${f.documento ? tipoDe(f.documento.tipoDocumentalId) : ''} ${f.solicitud.responsableId ? '' : f.solicitud.estado === 'en_calidad' ? 'equipo de calidad supervisores' : 'pendiente de asignar sin responsable'}`),
    [filas, pestana, texto, usuarios, gerencias, tiposDocumentales], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const grupos = useMemo(() => agruparPorSolicitud(visibles), [visibles])
  // Lo que se marca en amarillo: las mismas palabras con las que se filtra.
  const buscadas = palabrasBuscadas(texto)
  // Las tarjetas cuentan todo lo filtrado (no solo la página). Archivo Intermedio por documento filtra por su cuenta y lo avisa.
  const [delArchivo, setDelArchivo] = useState<Documento[] | null>(null)
  const resumen = resumenDeDocumentos(pestana === 'archivo' && vista === 'documento' && delArchivo ? delArchivo : visibles.map((f) => f.documento))
  const [paginaPedida, setPagina] = useState(1)
  // Al cambiar de pestaña o de búsqueda se vuelve a la primera.
  useEffect(() => setPagina(1), [pestana, texto, soloMias])
  const { filas: gruposDeLaPagina, pagina, totalPaginas } = paginarEntrega(grupos, paginaPedida, POR_PAGINA)
  // La solicitud con la que se llegó (desde Inicio): se señala, sin filtrar nada. Se va a su página una sola vez.
  const senalada = parametros.get('solicitud')
  const ubicada = useRef<string | null>(null)
  const yaCargo = Boolean(consulta.datos)
  useEffect(() => {
    if (!senalada || !yaCargo || ubicada.current === senalada) return
    ubicada.current = senalada
    const indice = grupos.findIndex((g) => g.solicitud.id === senalada)
    if (indice >= 0) setPagina(Math.floor(indice / POR_PAGINA) + 1)
    else toast.info('Esa solicitud ya no está en Seguimiento (pasó a Archivo Final o se canceló).')
  }, [senalada, yaCargo, grupos])
  const filaSenalada = useRef<string | null>(null)
  const acercar = (fila: HTMLTableRowElement | null) => {
    if (!fila || filaSenalada.current === senalada) return
    filaSenalada.current = senalada
    fila.scrollIntoView({ block: 'center' })
  }
  const quePasan = (g: (typeof grupos)[number]) => g.filas.flatMap((x) => (x.documento && etapaDeEnvioDe(x.documento) === etapaDelEnvio ? [x.documento] : []))
  /** `null` si la solicitud se puede marcar; si no, por qué. */
  const motivoSinMarcar = (g: (typeof grupos)[number]): string | null => {
    const s = g.filas[0]!.solicitud
    if (!etapaDelEnvio || !(esSupervisor(actor.rol) || (etapaDelEnvio !== 'en_calidad' && actor.rol === 'auxiliar' && s.responsableId === actor.usuarioId))) return 'No te toca pasarla de etapa.'
    // La solicitud sale completa: con todos los documentos que se entregaron ya registrados (en la etapa que sea).
    const registrados = consulta.datos?.registradosPor.get(s.id) ?? 0
    const motivoCantidad = motivoCantidadIncompleta(s, registrados)
    if (motivoCantidad) return motivoCantidad
    if (etapaDelEnvio !== 'ingreso') return quePasan(g).length > 0 ? null : 'No tiene documentos para enviar.'
    if (registrados === 0) return 'Falta registrar sus documentos.'
    return s.estado === 'recibida' || s.estado === 'asignada' ? null : 'Todavía no se recibió.'
  }
  const seleccion = grupos.filter((g) => marcadas.has(g.id) && motivoSinMarcar(g) === null)
  const marcablesDeLaPagina = gruposDeLaPagina.filter((g) => motivoSinMarcar(g) === null)
  const todaLaPagina = marcablesDeLaPagina.length > 0 && marcablesDeLaPagina.every((g) => marcadas.has(g.id))
  const alternarMarca = (id: string) =>
    setMarcadas((antes) => {
      const despues = new Set(antes)
      if (!despues.delete(id)) despues.add(id)
      return despues
    })
  const faltasDe = (x: FilaDeOperaciones) => (x.documento ? faltasDelDocumento(x.documento, pestana, x.solicitud.formato, tiposDocumentales, campos) : ['registrar el documento'])
  function enviarSeleccion() {
    if (etapaDelEnvio === 'ingreso') setAProduccion(seleccion.map((g) => g.filas[0]!.solicitud))
    else if (etapaDelEnvio) setCola(seleccion.map((g) => ({ solicitud: g.filas[0]!.solicitud, etapa: etapaDelEnvio, documentos: quePasan(g) })))
  }
  async function pasarAProduccion() {
    for (const s of aProduccion) {
      try {
        await servicios.solicitudes.comenzarRegistro(s.id, actor)
        toast.success(`${s.codigoGenerico} pasó a Producción.`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `No se pudo pasar ${s.codigoGenerico} a Producción.`)
      }
    }
    setAProduccion([])
    setMarcadas(new Set())
    reintentar()
  }
  const descripcionDe = (s: Solicitud) => s.observaciones?.trim() || s.tipoDocumentalIds.map((id) => tipoDe(id)).join(', ') || 'Sin descripción'
  // Se dice de dónde se viene, para que el documento tenga cómo volver a esta misma pestaña.
  const abrir = (solicitudId: string, documentoId?: string) =>
    rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: solicitudId, ...(documentoId ? { documento: documentoId } : {}), desde: 'operaciones', ...(pestana === 'todas' ? {} : { pestana }) } })
  const rutaDeDocumento = (f: FilaDeOperaciones) => abrir(f.solicitud.id, f.documento!.id)
  /** Una a la vez: al abrir otra, la anterior se cierra. Después de «Desplegar todas», cada una se abre y cierra por separado. */
  const alternarAbierta = (id: string) => {
    if (!desplegadas.varias) olvidarListas()
    setDesplegadas(({ ids, varias }) => {
      if (!varias) return { ids: new Set(ids.has(id) ? [] : [id]), varias }
      const despues = new Set(ids)
      if (!despues.delete(id)) despues.add(id)
      return { ids: despues, varias: despues.size > 0 }
    })
  }
  const conVariasEtapas = Boolean(etapaDelEnvio) && etapaDelEnvio !== 'ingreso'
  const desplegables = grupos.filter((g) => g.filas.length > 1).map((g) => g.id)
  const conCargaMasiva = pestana === 'digitalizacion' && (esSupervisor(actor.rol) || actor.rol === 'auxiliar')
  const botonesDeListas = (
    <>
            <Button type="button" variant="outline" size="sm" disabled={desplegables.every((id) => desplegadas.ids.has(id))} onClick={() => setDesplegadas({ ids: new Set(desplegables), varias: true })}>
              Desplegar todas
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!desplegables.some((id) => desplegadas.ids.has(id))}
              onClick={() => {
                setDesplegadas({ ids: new Set(), varias: false })
                olvidarListas()
              }}
            >
              Contraer todas
            </Button>
    </>
  )

  function elegirPestana(id: PestanaDeOperaciones) {
    setMarcadosAI(new Set())
    setParametros(id === 'todas' ? {} : { etapa: id }, { replace: true })
  }

  async function asignar(solicitudId: string, responsableId: string) {
    try {
      await servicios.solicitudes.asignarDesdeOperaciones([solicitudId], responsableId, actor)
      toast.success('Responsable cambiado.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el responsable.')
    }
    reintentar()
  }

  /** Elegir responsable: lo asigna el Supervisor, sin recibir la solicitud todavía (la física sigue en Recolección). */
  function elegirResponsable(solicitud: Solicitud, responsableId: string) {
    return asignar(solicitud.id, responsableId)
  }

  /** La única etapa que se cambia a mano es Recolección → Ingreso: se recibe la solicitud. */
  function elegirEtapa(fila: FilaDeOperaciones, destino: string) {
    if (!transicionesDeEtapa(fila, actor).some((opcion) => opcion.destino === destino)) return
    setRecogiendo(fila.solicitud)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Operaciones y seguimiento en tiempo real
          </h1>
          <p className="text-sm text-muted-foreground">Sigue cada solicitud por etapa. Solo se cambia a mano Recolección → Ingreso; el Supervisor asigna al responsable.</p>
        </div>
        <div className="flex w-full max-w-xl flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-60 flex-1" role="search">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label="Filtrar" placeholder={pestana === 'archivo' ? 'Buscar solicitud, documento o caja…' : 'Buscar por código, etapa, fecha, responsable…'} className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          {esOperativo(actor.rol) && (
            <Button type="button" variant={soloMias ? 'secondary' : 'outline'} aria-pressed={soloMias} onClick={() => setSoloMias(!soloMias)} className={soloMias ? 'text-primary' : ''}>
              <User aria-hidden />
              Mis solicitudes
            </Button>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Etapa" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {PESTANAS.map(({ id, etiqueta }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            onClick={() => elegirPestana(id)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {etiqueta}
            {consulta.datos && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{cuenta[id]}</span>}
          </button>
        ))}
      </div>

      {consulta.datos && (
        <dl className="grid gap-3 sm:grid-cols-2 lg:max-w-xl" aria-label="Resumen de lo que se está viendo">
          {(
            [
              ['Documentos', resumen.documentos, `${resumen.conPdf} con PDF cargado`, FileText],
              ['Imágenes', resumen.imagenes, resumen.sinContar > 0 ? `Páginas de los PDF · ${resumen.sinContar} sin poder contar` : 'Páginas de los PDF cargados', Images],
            ] as const
          ).map(([titulo, cifra, detalle, Icono]) => (
            <div key={titulo} className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icono className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{titulo}</dt>
                <dd className="text-2xl leading-tight font-semibold tabular-nums">{cifra.toLocaleString('es')}</dd>
                <dd className="text-xs text-muted-foreground">{detalle}</dd>
              </div>
            </div>
          ))}
        </dl>
      )}

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <>
          {pestana === 'archivo' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Vista de la tabla" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
                  {(
                    [
                      ['documento', 'Vista Documento', FileText],
                      ['caja', 'Vista Caja', Package],
                    ] as const
                  ).map(([id, titulo, Icono]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={vista === id}
                      onClick={() => setParametros({ etapa: 'archivo', ...(id === 'caja' ? { vista: id } : {}) }, { replace: true })}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${vista === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <Icono className="size-4" aria-hidden />
                      {titulo}
                    </button>
                  ))}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
                <div ref={setLugarDeEnvio} className="contents" />
                {puedeEnCajas('modificar', actor.rol, actor.esReemplazo) && (
                  <Link
                    to="/cajas"
                    state={{ marcados: [...marcadosAI] }}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-amarillo bg-amarillo/30 pr-3 pl-4 text-sm font-semibold whitespace-nowrap text-neutral-900 shadow-sm transition hover:bg-amarillo/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <Package className="size-4" aria-hidden />
                    Organizar cajas
                    {marcadosAI.size > 0 && <span className="min-w-5 rounded-full bg-white/70 px-1.5 text-center text-xs tabular-nums">{marcadosAI.size}</span>}
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                )}
                </div>
              </div>
              {vista === 'caja' ? (
                <ArchivoIntermedioPorCaja texto={texto} alCambiar={reintentar} soloEnvio lugarDeEnvio={lugarDeEnvio} seleccionCompartida={{ marcados: marcadosAI, alMarcar: setMarcadosAI }} />
              ) : (
                <ArchivoIntermedioPorDocumento
                  alFiltrar={setDelArchivo}
                  lugarDeEnvio={lugarDeEnvio}
                  texto={texto}
                  alCambiar={reintentar}
                  seleccionCompartida={{ marcados: marcadosAI, alMarcar: setMarcadosAI }}
                  alVerLogDeSolicitud={(solicitudId) => {
                    const fila = filas.find((f) => f.solicitud.id === solicitudId && f.etapa === 'archivo')
                    if (fila) setLogAbierto({ ...fila, variosDocumentos: true })
                  }}
                />
              )}
            </div>
          ) : (
          <section className="rounded-xl border bg-card" aria-label="Operaciones">
            {conCargaMasiva && <CargaMasivaDePdf alTerminar={reintentar}>{botonesDeListas}</CargaMasivaDePdf>}
            {seleccion.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2.5 text-sm">
                <span className="font-medium">
                  {seleccion.length} {seleccion.length === 1 ? 'solicitud marcada' : 'solicitudes marcadas'}
                </span>
                <Button type="button" size="sm" onClick={enviarSeleccion}>
                  <Send aria-hidden />
                  Enviar a {SIGUIENTE[pestana]}
                </Button>
              </div>
            )}
            {conVariasEtapas && !conCargaMasiva && <div className="flex justify-end gap-2 border-b px-4 py-2">{botonesDeListas}</div>}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {columnas.map((t) => (
                      <th key={t} scope="col" className={`px-3 py-2.5 ${t === 'Tiempo' ? 'text-right' : ''} ${t === 'Detalle' || t === 'Log' || t === 'Acciones' ? 'text-center' : ''}`}>
                        {t === 'Cód. ingreso' && etapaDelEnvio ? (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="size-4 accent-primary"
                              aria-label="Marcar todas las solicitudes completas"
                              disabled={marcablesDeLaPagina.length === 0}
                              checked={todaLaPagina}
                              onChange={() => setMarcadas(todaLaPagina ? new Set() : new Set(marcablesDeLaPagina.map((g) => g.id)))}
                            />
                            {t}
                          </label>
                        ) : (
                          t
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {gruposDeLaPagina.map((g) => {
                    const f = g.filas[0]!
                    const varios = g.filas.length > 1
                    const desplegada = desplegadas.ids.has(g.id)
                    const buscadoEnLista = buscadoEnListas[g.id] ?? ''
                    const etapa = ETAPAS.find((e) => e.id === f.etapa)!
                    const reasignable = !f.solicitud.repartida && puedeAsignarSolicitudes(actor.rol, actor.esReemplazo) && (ESTADOS_ASIGNABLES_DESDE_OPERACIONES as readonly string[]).includes(f.solicitud.estado)
                    const tiempo = f.etapa === 'archivo' ? 'Completado' : formatearTranscurrido(g.desde)
                    const transiciones = transicionesDeEtapa(f, actor)
                    const coincideEnLista = varios && g.filas.some((x) => coincideAlgo(`${x.documento!.codigoDocumento ?? ''} ${x.documento!.codigoBarras} ${x.documento!.titulo} ${tipoDe(x.documento!.tipoDocumentalId)}`, buscadas))
                    const enlaceDelDocumento = f.documento ? (
                      <Link
                        to={abrir(f.solicitud.id, f.documento.id)}
                        className="font-semibold text-primary underline-offset-2 hover:underline"
                        title="Abrir el documento"
                      >
                        <Resaltado texto={f.documento.codigoDocumento ?? f.documento.codigoBarras} palabras={buscadas} />
                        {pestana === 'digitalizacion' && f.documento.pdf && <ConPdf />}
                      </Link>
                    ) : sePuedeRegistrar(f) ? (
                      <Link to={abrir(f.solicitud.id)} className="font-sans font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline">
                        Registrar documento
                      </Link>
                    ) : null
                    return (
                      <Fragment key={g.id}>
                      <tr
                        ref={g.solicitud.id === senalada ? acercar : undefined}
                        aria-current={g.solicitud.id === senalada ? 'true' : undefined}
                        className={`border-b last:border-0 ${g.solicitud.id === senalada ? 'bg-yellow-50 shadow-[inset_4px_0_0_var(--color-yellow-300)]' : ''}`}
                      >
                        <td className="px-3 py-3 font-mono text-xs font-semibold whitespace-nowrap text-primary">
                          {etapaDelEnvio && (
                            <input
                              type="checkbox"
                              className="mr-2 size-4 align-middle accent-primary disabled:opacity-40"
                              aria-label={`Marcar ${f.solicitud.codigoGenerico}`}
                              title={motivoSinMarcar(g) ?? 'Marcar para enviar'}
                              disabled={motivoSinMarcar(g) !== null}
                              checked={marcadas.has(g.id) && motivoSinMarcar(g) === null}
                              onChange={() => alternarMarca(g.id)}
                            />
                          )}
                          {pestana === 'digitalizacion' && recibioPdfHacePoco(g.filas.map((x) => x.documento)) && (
                            <span className="mr-1.5 inline-block size-2 rounded-full bg-yellow-400 align-middle" title="Recibió PDF en la última media hora">
                              <span className="sr-only">Recibió PDF en la última media hora</span>
                            </span>
                          )}
                          {sePuedeRegistrar(f) || f.documento ? (
                            <Link to={abrir(f.solicitud.id)} className="underline-offset-2 hover:underline" title={f.documento ? 'Abrir la solicitud completa' : 'Registrar el documento de esta solicitud'}>
                              <Resaltado texto={f.solicitud.codigoGenerico} palabras={buscadas} />
                            </Link>
                          ) : (
                            <Resaltado texto={f.solicitud.codigoGenerico} palabras={buscadas} />
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs">
                          {pestana === 'ingreso' ? (
                            <CeldaDeCantidad
                              solicitud={f.solicitud}
                              registrados={g.filas.filter((x) => x.documento).length}
                              alCambiar={reintentar}
                              lista={varios ? { abierta: desplegada, resaltada: coincideEnLista, alAlternar: () => alternarAbierta(g.id) } : undefined}
                            >
                              {!varios && enlaceDelDocumento}
                            </CeldaDeCantidad>
                          ) : varios ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className={`h-8 px-2.5 font-sans text-xs ${coincideEnLista ? 'border-yellow-300 bg-yellow-50 hover:bg-yellow-100' : ''}`}
                              aria-expanded={desplegada}
                              aria-label={`Documentos de ${f.solicitud.codigoGenerico}: ${g.filas.length}`}
                              onClick={() => alternarAbierta(g.id)}
                            >
                              <FileText className="size-3.5" aria-hidden />
                              {g.filas.length}
                              {f.solicitud.cantidadDocumentos > 0 && f.solicitud.cantidadDocumentos !== g.filas.length ? ` de ${f.solicitud.cantidadDocumentos}` : ''}
                              <ChevronDown className={`size-3 transition-transform ${desplegada ? 'rotate-180' : ''}`} aria-hidden />
                            </Button>
                          ) : (
                            (enlaceDelDocumento ?? '—')
                          )}
                        </td>
                        <td className="min-w-48 px-3 py-3">
                          <span className="block font-medium"><Resaltado texto={varios ? descripcionDe(f.solicitud) : (f.documento?.titulo ?? f.solicitud.tipoDocumentalIds.map((id) => tipoDe(id)).join(', '))} palabras={buscadas} /></span>
                          <span className="text-xs text-muted-foreground">
                            <Resaltado texto={f.documento && !varios ? tipoDe(f.documento.tipoDocumentalId) : `Solicita: ${f.solicitud.solicitante}`} palabras={buscadas} />
                            {g.etapa === 'calidad' && f.solicitud.estado === 'en_calidad' ? (f.solicitud.verificacionDeCalidad ? ' · Verificada' : ' · Sin verificar') : ''}
                            {f.documento && f.etapa === 'archivo' && f.solicitud.formato === 'fisico' ? ` · ${detalleDeArchivo(f.documento)}` : ''}
                          </span>
                          {consulta.datos?.parciales.has(f.solicitud.id) && (
                            <span className="mt-0.5 block text-xs font-medium text-azul-oscuro">{consulta.datos.parciales.get(f.solicitud.id)}</span>
                          )}
                        </td>
                        {!enRecoleccion && (
                          <>
                        <td className="px-3 py-3">
                          <span className={`inline-flex items-center gap-1.5 text-sm whitespace-nowrap ${COLOR_ORIGEN[f.solicitud.formato]}`}>
                            <FileText className="size-4" aria-hidden />
                            <Resaltado texto={ETIQUETAS_FORMATO_SOLICITUD[f.solicitud.formato]} palabras={buscadas} />
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs"><Resaltado texto={rutaGerencia(f.solicitud.gerenciaId, gerencias)} palabras={buscadas} /></td>
                          </>
                        )}
                        {conEtapa && (
                        <td className="px-3 py-3">
                          {transiciones.length === 0 ? (
                            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap ${COLOR_ETAPA[f.etapa]}`} title={ayudaEtapaSinCambio(f)}>
                              <etapa.icono className="size-3.5 shrink-0" aria-hidden />
                              <Resaltado texto={tituloDeEtapa(etapa)} palabras={buscadas} />
                            </span>
                          ) : (
                          <select
                            aria-label={`Cambiar etapa de ${f.solicitud.codigoGenerico}${f.documento ? `, documento ${f.documento.codigoBarras}` : ''}`}
                            className={`h-9 w-40 max-w-full rounded-md border px-2 text-sm font-medium ${coincideAlgo(tituloDeEtapa(etapa), buscadas) ? 'bg-yellow-100' : 'bg-background'} ${COLOR_ETAPA[f.etapa]}`}
                            value={f.etapa}
                            title={transiciones.length > 0 ? 'Recibir la solicitud: pasa de Recolección a Ingreso.' : ayudaEtapaSinCambio(f)}
                            onChange={(e) => elegirEtapa(f, e.target.value)}
                          >
                            <option value={f.etapa}>{etapa.titulo.slice(4)}</option>
                            {transiciones.map((transicion) => {
                              const siguiente = ETAPAS.find((item) => item.id === transicion.destino)
                              return (
                                <option key={transicion.destino} value={transicion.destino}>
                                  {siguiente?.titulo.slice(4) ?? transicion.destino}
                                </option>
                              )
                            })}
                          </select>
                          )}
                        </td>
                        )}
                        {etapaDelEnvio && (
                          <td className="px-3 py-3">
                            <EstadoDeCarga completo={motivoCantidadIncompleta(f.solicitud, consulta.datos?.registradosPor.get(f.solicitud.id) ?? 0) === null && g.filas.every((x) => faltasDe(x).length === 0)} />
                          </td>
                        )}
                        {pestana === 'digitalizacion' && (
                          <td className="px-3 py-3">
                            {(() => {
                              const suyos = g.filas.flatMap((x) => (x.documento ? [x.documento] : []))
                              const conPdf = suyos.filter((d) => d.pdf).length
                              if (suyos.length === 0) return <span className="text-muted-foreground">—</span>
                              return (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className={`h-8 px-2.5 text-xs whitespace-nowrap tabular-nums ${conPdf === suyos.length ? 'text-emerald-700' : 'text-amber-700'}`}
                                  title="Ver cuáles tienen PDF y cuáles faltan"
                                  aria-label={`PDF de ${f.solicitud.codigoGenerico}: ${conPdf} de ${suyos.length} cargados`}
                                  onClick={() => setPdfDe({ solicitud: f.solicitud, documentos: suyos })}
                                >
                                  <Eye className="size-3.5" aria-hidden />
                                  {conPdf} de {suyos.length}
                                </Button>
                              )
                            })()}
                          </td>
                        )}
                        <td className="px-3 py-3">
                          {reasignable ? (
                            <select
                              aria-label={`Responsable de ${f.solicitud.codigoGenerico}`}
                              className={`h-9 w-48 max-w-full rounded-md border px-2 text-sm ${f.solicitud.responsableId && coincideAlgo(nombreDe(f.solicitud.responsableId), buscadas) ? 'bg-yellow-100' : 'bg-background'}`}
                              value={f.solicitud.responsableId ?? ''}
                              onChange={(e) => void elegirResponsable(f.solicitud, e.target.value)}
                            >
                              {!f.solicitud.responsableId && (
                                <option value="" disabled>
                                  Pendiente de asignar
                                </option>
                              )}
                              {equipo.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.nombre}
                                </option>
                              ))}
                            </select>
                          ) : (
                            f.solicitud.responsableId ? (
                              <span className="text-sm"><Resaltado texto={nombreDe(f.solicitud.responsableId)} palabras={buscadas} /></span>
                            ) : (
                              <span className="text-sm text-muted-foreground"><Resaltado texto={f.solicitud.estado === 'en_calidad' ? 'Equipo de Calidad' : textoSinResponsable(f.solicitud)} palabras={buscadas} /></span>
                            )
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs whitespace-nowrap text-muted-foreground">{tiempo ?? '—'}</td>
                        {(() => {
                          const verDetalle = (
                            <Button type="button" variant="ghost" size="icon" title="Ver detalle" aria-label={`Ver detalle de ${f.solicitud.codigoGenerico}`} className="text-primary hover:text-primary" onClick={() => setDetalleDe({ ...f, etapa: g.etapa, documentosDelGrupo: g.filas.flatMap((x) => (x.documento ? [x.documento] : [])) })}>
                            <Eye className="size-4" aria-hidden />
                          </Button>
                          )
                          const verLog = (
                            <Button type="button" variant="ghost" size="icon" title="Ver historial (log)" aria-label={`Ver log de ${f.solicitud.codigoGenerico}`} onClick={() => setLogAbierto({ ...f, variosDocumentos: varios })}>
                            <ScrollText className="size-4" aria-hidden />
                          </Button>
                          )
                          return enRecoleccion ? (
                            <td className="px-3 py-3 text-center whitespace-nowrap">
                              {verDetalle}
                              {verLog}
                            </td>
                          ) : (
                            <>
                              <td className="px-3 py-3 text-center">{verDetalle}</td>
                              <td className="px-3 py-3 text-center">{verLog}</td>
                            </>
                          )
                        })()}
                      </tr>
                      {varios && desplegada && (
                        <tr className="border-b bg-muted/30">
                          <td colSpan={columnas.length} className="px-4 py-2">
                            <div className="overflow-hidden rounded-lg border bg-card">
                              <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
                                <span>
                                  Documentos de <span className="font-mono font-semibold text-primary">{f.solicitud.codigoGenerico}</span>
                                </span>
                                <span className="tabular-nums">{g.filas.length} en total</span>
                              </div>
                              {(() => {
                                const visibles_ = g.filas.filter((x) => normalizarTexto(`${x.documento!.codigoDocumento ?? ''} ${x.documento!.codigoBarras} ${x.documento!.titulo} ${tipoDe(x.documento!.tipoDocumentalId)}`).includes(normalizarTexto(buscadoEnLista)))
                                // En Producción, Calidad y Digitalización se pueden enviar solo algunos, sin entrar a la solicitud.
                                // En la lista se marca lo del buscador de arriba y lo del propio buscador.
                                const enLista = [...buscadas, normalizarTexto(buscadoEnLista)].filter(Boolean)
                                const seEnvia = Boolean(etapaDelEnvio) && etapaDelEnvio !== 'ingreso'
                                const motivoDelEnvio = seEnvia ? motivoSinMarcar(g) : null
                                const pasan = quePasan(g)
                                const marcados = pasan.filter((d) => documentosMarcados.has(d.id))
                                const marcables = visibles_.flatMap((x) => (x.documento && pasan.includes(x.documento) ? [x.documento.id] : []))
                                const todos = marcables.length > 0 && marcables.every((id) => documentosMarcados.has(id))
                                const alternarDocumento = (id: string) =>
                                  setDocumentosMarcados((antes) => {
                                    const despues = new Set(antes)
                                    if (!despues.delete(id)) despues.add(id)
                                    return despues
                                  })
                                return (
                                  <>
                                    <div className="flex flex-wrap items-center gap-3 border-b px-3 py-2 text-xs">
                                      {seEnvia && (
                                        <label className="flex items-center gap-2">
                                          <input
                                            type="checkbox"
                                            className="size-4 accent-primary disabled:opacity-40"
                                            disabled={Boolean(motivoDelEnvio) || marcables.length === 0}
                                            checked={todos}
                                            onChange={() =>
                                              setDocumentosMarcados((antes) => {
                                                const despues = new Set(antes)
                                                for (const id of marcables) {
                                                  if (todos) despues.delete(id)
                                                  else despues.add(id)
                                                }
                                                return despues
                                              })
                                            }
                                          />
                                          Marcar todos
                                        </label>
                                      )}
                                      <Input className="h-8 w-96 max-w-full bg-background text-xs" placeholder="Buscar documento por código, descripción o tipo…" aria-label="Buscar documento en la solicitud" value={buscadoEnLista} onChange={(e) => setBuscadoEnListas((antes) => ({ ...antes, [g.id]: e.target.value }))} />
                                      {motivoDelEnvio && <span className="text-amber-700">{motivoDelEnvio}</span>}
                                      {seEnvia && !motivoDelEnvio && (
                                        <Button type="button" size="sm" className="ml-auto" disabled={marcados.length === 0} onClick={() => setCola([{ solicitud: f.solicitud, etapa: etapaDelEnvio as EtapaDeEnvio, documentos: marcados, algunos: true }])}>
                                          <Send aria-hidden />
                                          Enviar {marcados.length > 0 ? `${marcados.length} ` : ''}a {SIGUIENTE[pestana]}
                                        </Button>
                                      )}
                                    </div>
                                    <ul className="max-h-[28rem] divide-y overflow-y-auto" aria-label={`Documentos de ${f.solicitud.codigoGenerico}`}>
                                {visibles_.map((x) => (
                                  <li key={x.id} className="flex items-center gap-4 px-3 py-1.5 text-xs">
                                    {seEnvia && (
                                      <input
                                        type="checkbox"
                                        className="size-4 shrink-0 accent-primary disabled:opacity-40"
                                        aria-label={`Marcar ${x.documento!.codigoDocumento ?? x.documento!.codigoBarras}`}
                                        disabled={Boolean(motivoDelEnvio) || !pasan.includes(x.documento!)}
                                        checked={documentosMarcados.has(x.documento!.id)}
                                        onChange={() => alternarDocumento(x.documento!.id)}
                                      />
                                    )}
                                    <Link to={rutaDeDocumento(x)} className="w-28 shrink-0 font-mono font-semibold text-primary underline-offset-2 hover:underline" title="Abrir el documento">
                                      <Resaltado texto={x.documento!.codigoDocumento ?? x.documento!.codigoBarras} palabras={enLista} />
                                      {x.documento!.pdf && <ConPdf />}
                                    </Link>
                                    <span className="w-[34%] min-w-0 shrink-0">
                                      <span className="block truncate text-sm" title={x.documento!.titulo}>
                                        <Resaltado texto={x.documento!.titulo} palabras={enLista} />
                                      </span>
                                      <span className="block truncate text-muted-foreground"><Resaltado texto={datosFisicosDe(x.documento!)} palabras={buscadas} /></span>
                                    </span>
                                    <span className="hidden min-w-0 flex-1 truncate text-muted-foreground md:block" title={tipoDe(x.documento!.tipoDocumentalId)}>
                                      <Resaltado texto={tipoDe(x.documento!.tipoDocumentalId)} palabras={enLista} />
                                    </span>
                                    {etapaDelEnvio && (
                                      <div className="ml-auto w-28 shrink-0">
                                        <EstadoDeCarga completo={faltasDe(x).length === 0} />
                                      </div>
                                    )}
                                    <Button type="button" variant="ghost" size="icon-sm" title="Ver historial (log)" aria-label={`Ver log del documento ${x.documento!.codigoDocumento ?? x.documento!.codigoBarras}`} className="shrink-0" onClick={() => setLogAbierto({ ...x, variosDocumentos: false })}>
                                      <ScrollText aria-hidden />
                                    </Button>
                                    <Button type="button" variant="ghost" size="icon-sm" title="Ver detalle del documento" aria-label={`Ver detalle del documento ${x.documento!.codigoDocumento ?? x.documento!.codigoBarras}`} className="shrink-0 text-primary hover:text-primary" onClick={() => setDocumentoAbierto(x.documento!)}>
                                      <Eye aria-hidden />
                                    </Button>
                                  </li>
                                ))}
                              </ul>
                                    {visibles_.length === 0 && <p className="px-3 py-3 text-xs text-muted-foreground">Ningún documento coincide.</p>}
                                  </>
                                )
                              })()}
                            </div>
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={columnas.length} className="px-3 py-10 text-center text-muted-foreground">
                        No hay nada en esta etapa con ese filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {recogiendo && <DialogoRecoleccion solicitud={recogiendo} equipo={equipo} actor={actor} alCerrar={() => setRecogiendo(null)} alTerminar={reintentar} />}
            {totalPaginas > 1 && (
              <nav className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm" aria-label="Páginas">
                <span className="text-muted-foreground">
                  Página {pagina} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>
                    Anterior
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>
                    Siguiente
                  </Button>
                </div>
              </nav>
            )}
            <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
              {dos(grupos.length)} {grupos.length === 1 ? 'fila' : 'filas'} · Se actualiza solo cada 30 segundos. El tiempo cuenta desde el último cambio registrado.
            </p>
          </section>
          )}
          </>
        )}
      </EstadoBloque>
      {pdfDe && <PdfDeLaSolicitud {...pdfDe} alCerrar={() => setPdfDe(null)} />}
      {cola[0] && (
        <DialogoDeEnvio
          key={cola[0].solicitud.id}
          {...cola[0]}
          algunos={cola[0].algunos ?? false}
          alCerrar={() => setCola([])}
          alEnviar={() => {
            setCola((antes) => antes.slice(1))
            setMarcadas(new Set())
            // Solo se desmarcan los que salieron: lo marcado en otras listas desplegadas se conserva.
            const enviados = new Set(cola[0]!.documentos.map((d) => d.id))
            setDocumentosMarcados((antes) => new Set([...antes].filter((id) => !enviados.has(id))))
            reintentar()
          }}
        />
      )}
      {aProduccion.length > 0 && (
        <Dialog open onOpenChange={(abierto) => !abierto && setAProduccion([])}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Enviar a Producción</DialogTitle>
              <DialogDescription>
                {aProduccion.map((s) => s.codigoGenerico).join(', ')}. Los saca {nombreDe(actor.usuarioId)}.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAProduccion([])}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void pasarAProduccion()}>
                Enviar a Producción
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      <PanelDetalleDeEntrega solicitud={detalleDe?.solicitud ?? null} documentos={detalleDe?.documentosDelGrupo ?? []} cajas={consulta.datos?.cajas ?? []} etapaActual={detalleDe?.etapa ?? null} alCerrar={() => setDetalleDe(null)} />
      <PanelDetalleDeDocumento documento={documentoAbierto} alCerrar={() => setDocumentoAbierto(null)} />
      <PanelLogOperaciones fila={logAbierto && { ...(filas.find((f) => f.id === logAbierto.id) ?? logAbierto), variosDocumentos: logAbierto.variosDocumentos }} alCerrar={() => setLogAbierto(null)} />
    </div>
  )
}

/** «Folio: 36 hojas · Caja: CAJA-INT-0479 · Contenedor: CONT-0479» de un documento físico en Archivo Intermedio. */
function detalleDeArchivo(documento: Documento): string {
  const intermedio = cajasDelDocumento(documento).archivo_intermedio
  const partes = [
    documento.folio?.trim() ? `Folio: ${documento.folio.trim()}` : null,
    intermedio?.caja.trim() ? `Caja: ${intermedio.caja.trim()}` : null,
    intermedio?.contenedor.trim() ? `Contenedor: ${intermedio.contenedor.trim()}` : null,
  ]
  return partes.filter(Boolean).join(' · ') || 'Sin caja anotada'
}

function ayudaEtapaSinCambio(fila: FilaDeOperaciones): string {
  if (fila.etapa === 'recoleccion') return 'Solo quien recogió los documentos (el responsable asignado) o el Supervisor puede pasarla a Ingreso.'
  return 'La etapa no se cambia aquí: avanza sola con el trabajo del flujo.'
}

function PanelLogOperaciones({ fila, alCerrar }: { fila: (FilaDeOperaciones & { variosDocumentos?: boolean }) | null; alCerrar: () => void }) {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  // Por defecto, el historial resumido; el completo, solo si se pide.
  const [completo, setCompleto] = useState(false)
  useEffect(() => setCompleto(false), [fila?.id])
  const consulta = useConsulta(async () => {
    if (!fila) return { documentos: [], eventosSolicitud: [], eventosDocumento: [], cajas: [] }
    const [documentos, eventosSolicitud, eventosDocumento, cajas] = await Promise.all([
      listarTodo(servicios.documentos, { filtros: { solicitudId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: fila.solicitud.id } }),
      listarTodo(servicios.historial, { filtros: { entidad: 'documento' } }),
      listarTodo(servicios.cajas),
    ])
    const idsDocumentos = new Set(documentos.map((documento) => documento.id))
    return {
      cajas,
      documentos,
      eventosSolicitud,
      eventosDocumento: eventosDocumento.filter((evento) => idsDocumentos.has(evento.entidadId)),
    }
  }, `operaciones-log:${fila?.id ?? 'cerrado'}:${fila?.desde ?? ''}`)
  const documentos = consulta.datos?.documentos ?? []
  const historial = [...(consulta.datos?.eventosSolicitud ?? []), ...(consulta.datos?.eventosDocumento ?? [])].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id),
  )
  const documentoPorId = new Map(documentos.map((d) => [d.id, d]))
  const resumido = resumirHistorial(sinRepetidos(consulta.datos?.eventosSolicitud ?? []), consulta.datos?.eventosDocumento ?? [], documentos, (id) => {
    const t = tiposDocumentales.find((item) => item.id === documentoPorId.get(id)?.tipoDocumentalId)
    return t?.grupo && t.subtipo ? `${t.grupo} · ${t.subtipo}` : (t?.nombre ?? '')
  })
  const modificaciones = resumido.filter((l) => l.esModificacion)
  const lineas: LineaDeHistorial[] = completo
    ? sinRepetidos(historial).map((e) => {
        const d = documentoPorId.get(e.entidadId)
        return { id: e.id, fecha: e.fecha, titulo: d ? `${e.accion} (${d.codigoDocumento ?? d.codigoBarras})` : e.accion, usuarioId: e.usuarioId, ...(e.detalle ? { detalle: e.detalle } : {}), esModificacion: modificaciones.some((m) => m.id === e.id) }
      })
    : resumido
  /** Dónde está hoy cada documento: su etapa y, si va en caja, cuál y en qué cosido. */
  const dondeQuedo = (d: Documento) => {
    if (d.despachoExterno) return `Archivo Final · Caja ${d.despachoExterno.cajaExterna} · ${d.despachoExterno.contenedor}`
    const etapa = d.estado === 'publicado' ? 'Archivo Intermedio' : nombreDeEtapaDe(d)
    const actual = cajaActualDe(d, consulta.datos?.cajas ?? [])
    return [etapa, actual && `Caja ${actual.caja.numero}`, actual?.contenedor].filter(Boolean).join(' · ')
  }
  const nombreDeEtapaDe = (d: Documento) => {
    const suya = fila && etapaDelDocumento(d, fila.solicitud)
    const etapa = ETAPAS.find((e) => e.id === suya)
    return etapa ? tituloDeEtapa(etapa) : ''
  }
  // En Archivo Intermedio la solicitud puede estar repartida: arriba va la caja y el cosido de todos sus documentos, si son uno.
  const resumenDeLugar = (que: (actual: NonNullable<ReturnType<typeof cajaActualDe>>) => string, plural: string) => {
    const valores = [...new Set(documentos.flatMap((d) => cajaActualDe(d, consulta.datos?.cajas ?? []) ?? []).map(que).filter(Boolean))]
    return valores.length === 0 ? 'Sin caja' : valores.length === 1 ? valores[0]! : `Repartida en ${valores.length} ${plural} (ver documentos)`
  }
  const eventoRecoleccion = eventoDeRecoleccion(consulta.datos?.eventosSolicitud ?? [])
  // Lo que se anotó al recoger; en las anteriores, lo que dice el historial.
  const anotada = fila?.solicitud.recoleccion ?? null
  const recoleccion = anotada ? { fecha: anotada.fechaHora, usuarioId: anotada.recolectadoPorId } : eventoRecoleccion
  const nombreUsuario = (id: string) => usuarios.find((usuario) => usuario.id === id)?.nombre ?? id
  // El folio, la caja y el contenedor son de cada documento; la caja que se muestra es la de la etapa en que está.
  const documento = documentos.find((d) => d.id === fila?.documento?.id) ?? fila?.documento ?? null
  const lugar = documento ? cajasDelDocumento(documento)[fila?.etapa === 'archivo' ? 'archivo_intermedio' : 'trabajo'] : undefined
  const etapaActual = ETAPAS.find((e) => e.id === fila?.etapa)
  const nombreEtapa = etapaActual ? tituloDeEtapa(etapaActual) : ''
  const descripcionSolicitud =
    fila?.solicitud.observaciones?.trim() ||
    fila?.solicitud.tipoDocumentalIds.map((id) => tiposDocumentales.find((tipo) => tipo.id === id)?.nombre).filter(Boolean).join(', ') ||
    'Solicitud sin descripción'
  const tipoDeDocumento = (tipoId: string) => {
    const tipo = tiposDocumentales.find((item) => item.id === tipoId)
    return tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? 'Tipo pendiente de catalogación'
  }

  return (
    <Sheet open={fila !== null} onOpenChange={(abierto) => !abierto && alCerrar()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
        {fila && (
          <>
            <div className="border-b px-6 pt-5 pb-4 pr-12">
              <p className="font-mono text-sm font-semibold text-primary">{fila.solicitud.codigoGenerico}</p>
              <SheetTitle className="mt-1 text-xl leading-7">{(!fila.variosDocumentos && fila.documento?.titulo) || 'Historial de la solicitud'}</SheetTitle>
              <SheetDescription className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5" aria-hidden />
                  {fila.variosDocumentos ? `${documentos.length} documentos` : (fila.documento?.codigoDocumento ?? fila.documento?.codigoBarras ?? ETIQUETAS_FORMATO_SOLICITUD[fila.solicitud.formato])}
                </span>
                {fila.documento && (
                  <span className="inline-flex items-center gap-1">
                    {nombreEtapa}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Building2 className="size-3.5" aria-hidden />
                  {rutaGerencia(fila.solicitud.gerenciaId, gerencias)}
                </span>
              </SheetDescription>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <User className="size-3.5" aria-hidden />
                Responsable actual: {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : textoSinResponsable(fila.solicitud)}
              </p>
            </div>
            <section className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <EstadoBloque
                consulta={consulta}
                esqueleto={<Skeleton className="mb-4 h-40 w-full rounded-lg" role="status" aria-label="Cargando información de la solicitud" />}
              >
                {() => (
                  <>
                    <dl className="mb-6 divide-y rounded-xl border bg-muted/20 px-4 text-sm">
                      <DatoLog etiqueta="Solicitud">{descripcionSolicitud}</DatoLog>
                      <DatoLog etiqueta="Gerencia Propietaria">{rutaGerencia(fila.solicitud.gerenciaId, gerencias)}</DatoLog>
                      <DatoLog etiqueta="Solicitante">{fila.solicitud.solicitante}</DatoLog>
                      {(fila.solicitud.atendidaEnCalidadPorIds?.length ?? 0) > 0 && (
                        <DatoLog etiqueta="Atendió en Control de Calidad">{fila.solicitud.atendidaEnCalidadPorIds!.map(nombreUsuario).join(', ')}</DatoLog>
                      )}
                      <DatoLog etiqueta="Responsable Actual">
                        {fila.solicitud.responsableId ? nombreUsuario(fila.solicitud.responsableId) : textoSinResponsable(fila.solicitud)}
                      </DatoLog>
                      {documento && <DatoLog etiqueta="Folio (hojas)">{documento.folio?.trim() || 'Pendiente de registrar'}</DatoLog>}
                      {documento && fila.solicitud.formato === 'fisico' && (
                        <>
                          <DatoLog etiqueta={`Caja (${nombreEtapa})`}>{fila.etapa === 'archivo' ? resumenDeLugar((a) => a.caja.numero, 'cajas') : lugar?.caja.trim() || 'Pendiente de registrar'}</DatoLog>
                          <DatoLog etiqueta="Contenedor">{fila.etapa === 'archivo' ? resumenDeLugar((a) => a.contenedor, 'cosidos') : lugar?.contenedor.trim() || 'Pendiente de registrar'}</DatoLog>
                        </>
                      )}
                      {fila.solicitud.formato === 'fisico' && (
                        <>
                          <DatoLog etiqueta="Ubicación / Estación">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-4 text-emerald-700" aria-hidden />
                              {fila.solicitud.ubicacionTemporal ?? 'Sin ubicación registrada'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Fecha de Recolección">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="size-4 text-emerald-700" aria-hidden />
                              {recoleccion ? formatearFechaHora(recoleccion.fecha) : 'Pendiente de registrar'}
                            </span>
                          </DatoLog>
                          <DatoLog etiqueta="Recolectado por">{recoleccion ? nombreUsuario(recoleccion.usuarioId) : 'Pendiente de registrar'}</DatoLog>
                          {anotada?.observacion && <DatoLog etiqueta="Observación de la recolección">{anotada.observacion}</DatoLog>}
                        </>
                      )}
                      {fila.solicitud.formato === 'fisico' && fila.solicitud.estado === 'completada' && (
                        <DatoLog etiqueta="Organización">
                          {fila.solicitud.organizada ? (
                            <span className="text-primary">
                              Organizada el {formatearFechaHora(fila.solicitud.organizada.fecha)} por {nombreUsuario(fila.solicitud.organizada.porId)}
                            </span>
                          ) : (
                            <span className="text-amber-800">Pendiente: faltan documentos en cajas cerradas</span>
                          )}
                        </DatoLog>
                      )}
                      {fila.solicitud.formato === 'digital' && (
                        <DatoLog etiqueta="Fecha de recepción">{formatearFecha(fila.solicitud.fechaRecepcion)}</DatoLog>
                      )}
                    </dl>

                    <div className="mb-3 empty:hidden">
                    </div>
                    <div className="mb-6 empty:hidden">
                      {/* Aquí solo se leen: se anotan en «Nuevo documento». */}
                      <ObservacionesDeEtapa solicitudId={fila.solicitud.id} soloLectura />
                    </div>

                    {/* Con muchos documentos empieza plegado, para que el historial quede a la mano. */}
                    <details key={fila.id} open={documentos.length <= 3 || fila.etapa === 'archivo'} className="group mb-6">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-1 text-base font-semibold [&::-webkit-details-marker]:hidden">
                        Documentos vinculados ({documentos.length})
                        <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                      </summary>
                                          {documentos.length === 0 ? (
                      <p className="mb-5 rounded-lg border border-dashed px-4 py-4 text-sm text-muted-foreground">Todavía no hay documentos vinculados.</p>
                    ) : (
                      <ul className="mt-3 divide-y rounded-xl border">
                        {documentos.map((documento) => (
                          <li key={documento.id} className="flex items-start justify-between gap-4 px-4 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-medium">{documento.titulo}</p>
                              <p className="text-xs text-muted-foreground">{tipoDeDocumento(documento.tipoDocumentalId)}</p>
                              {fila.solicitud.formato === 'fisico' && <p className="mt-0.5 text-xs font-medium text-azul-oscuro">{dondeQuedo(documento)}</p>}
                            </div>
                            <span className="shrink-0 pt-0.5 font-mono text-xs font-semibold text-primary">
                              {documento.codigoDocumento ?? documento.codigoBarras}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    </details>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-semibold">Historial del proceso ({lineas.length})</h3>
                      {(completo || historial.length > resumido.length) && (
                        <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setCompleto(!completo)}>
                          {completo ? 'Ver el resumen' : `Ver historial completo (${historial.length})`}
                        </button>
                      )}
                    </div>
                    {lineas.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Esta solicitud todavía no tiene eventos.</p>
                    ) : (
                      <ol className="space-y-0">
                        {lineas.map((linea, indice) => (
                          <li key={linea.id} className="relative pb-5 pl-6 last:pb-0">
                            {indice < lineas.length - 1 && <span className="absolute top-2 bottom-0 left-[3px] w-px bg-border" aria-hidden />}
                            <span className={`absolute top-1 left-0 size-2 rounded-full ring-2 ring-background ${linea.esModificacion ? 'bg-amber-500' : indice === lineas.length - 1 ? 'bg-primary' : 'bg-muted-foreground/50'}`} aria-hidden />
                            <p className="font-mono text-xs text-muted-foreground">
                              {formatearFechaHora(linea.fecha)}
                              {linea.hasta ? ` – ${linea.hasta.slice(0, 10) === linea.fecha.slice(0, 10) ? linea.hasta.slice(11, 16) : formatearFechaHora(linea.hasta)}` : ''}
                            </p>
                            <p className={`mt-0.5 text-sm font-semibold ${linea.esModificacion ? 'text-amber-800' : ''}`}>{linea.titulo}</p>
                            <p className="text-xs text-muted-foreground">
                              Por: <span className={linea.esModificacion ? 'font-semibold text-foreground' : ''}>{nombreUsuario(linea.usuarioId)}</span>
                            </p>
                            {linea.detalle && <p className="mt-1 text-xs leading-5 text-muted-foreground">{linea.detalle}</p>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </EstadoBloque>
            </section>
            <div className="border-t p-4">
              <Button className="w-full" onClick={alCerrar}>
                Cerrar log
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function DatoLog({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="shrink-0 text-muted-foreground">{etiqueta}</dt>
      <dd className="max-w-[65%] text-right font-medium">{children}</dd>
    </div>
  )
}
