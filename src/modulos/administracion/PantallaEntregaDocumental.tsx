import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { ArrowRight, Check, ChevronDown, Eye, FileText, ScrollText, Plus, Printer, Search, User } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_ESTADO_SOLICITUD, ETIQUETAS_FORMATO_SOLICITUD, ETIQUETAS_PRIORIDAD } from '@/lib/etiquetas'
import { ahoraLocalISO, formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { cn } from '@/lib/utils'
import { textoSinResponsable, puedeCrearSolicitud, puedeEnCajas, type Documento, type Solicitud } from '@/modelo'
import { cargarVistaDeLaGerencia } from '@/modulos/inicio/gerenciaDelGestor'
import { listarTodo, servicios } from '@/servicios'
import { rutaDe } from '@/navegacion/destinos'
import { destinoEtiquetaDeDocumento } from '@/modulos/documentos/etiquetas'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { fechaParaBuscar, nombreDeEtapa, palabrasBuscadas, SINONIMOS_DE_ETAPA } from '../busqueda/motorDeBusqueda'
import { ETAPAS, etapaDe, type Etapa } from '../inicio/etapas'
import { PanelLogEntrega } from './PanelLogEntrega'
import { DatosDeLaEntrega } from './DatosDeLaEntrega'
import { TrazabilidadEntrega } from './TrazabilidadEntrega'

type Origen = 'todas' | 'digital' | 'fisico'
const ORIGENES: { id: Origen; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'digital', etiqueta: 'Digital' },
  { id: 'fisico', etiqueta: 'Físico' },
]

const codigoVisible = (codigo: string) => codigo.replace(/^SOL-/, '')

/**
 * «Entrega documental» del administrador: el historial de todas las solicitudes generadas (que ahora se llama Registrar entrega, que esta en la pantalla de inicio), con su origen, su gerencia y la etapa
 * en la que están. Solo se mira: el administrador no crea ni mueve solicitudes.
 */
export function PantallaEntregaDocumental() {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const { usuario, rol } = useSesion()
  const [parametros] = useSearchParams()
  const esUsuario = rol === 'usuario'
  const esGestor = rol === 'gestor'
  const puedeImprimirEtiquetas = puedeEnCajas('imprimir_etiqueta', rol)
  const puedeNuevaEntrega = esUsuario || esGestor || puedeCrearSolicitud(rol)
  const estados = (parametros.get('estado') ?? '').split(',').filter(Boolean)
  const etapaSolicitada = parametros.get('etapa')
  const [texto, setTexto] = useState('')
  const [origen, setOrigen] = useState<Origen>('todas')
  // La solicitud abierta en el panel de detalle.
  const [abierta, setAbierta] = useState<Solicitud | null>(null)
  const [solicitudExpandida, setSolicitudExpandida] = useState<string | null>(null)
  const [logAbierto, setLogAbierto] = useState<{ solicitud: Solicitud; documento: Documento } | null>(null)

  const consulta = useConsulta(async () => {
    const cajas = await listarTodo(servicios.cajas)
    // El Gestor ve las entregas de toda su Gerencia, no solo las que pidió él.
    if (esGestor) {
      const vista = await cargarVistaDeLaGerencia(servicios, usuario)
      return { solicitudes: vista.solicitudes, documentos: vista.documentos, cajas, enCalidad: new Set(vista.documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)) }
    }
    const [solicitudes, documentos] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' }, ...(esUsuario ? { filtros: { solicitanteId: usuario.id } } : {}) }),
      listarTodo(servicios.documentos),
    ])
    return { solicitudes, documentos, cajas, enCalidad: new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)) }
  }, `entrega-documental:${rol}:${usuario.id}`)

  const descripcionDe = (tipoIds: readonly string[]) =>
    tipoIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ') || 'Sin tipo documental'

  const documentosDe = (solicitudId: string) => consulta.datos?.documentos.filter((d) => d.solicitudId === solicitudId) ?? []
  const descripcionEntrega = (solicitud: Solicitud) => {
    const documentos = documentosDe(solicitud.id)
    if (documentos.length > 0) return `${documentos[0]!.titulo}${documentos.length > 1 ? ` + ${documentos.length - 1} documentos` : ''}`
    return solicitud.observaciones || descripcionDe(solicitud.tipoDocumentalIds)
  }

  const etapaActualId = (s: Solicitud) => etapaDe(s, consulta.datos?.enCalidad ?? new Set<string>())

  const visibles = useMemo(() => {
    const palabras = palabrasBuscadas(texto)
    const enCalidad = consulta.datos?.enCalidad ?? new Set<string>()
    return (consulta.datos?.solicitudes ?? []).filter((s) => {
      if (estados.length > 0 && !estados.includes(s.estado)) return false
      if (etapaSolicitada && ETAPAS.some((etapa) => etapa.id === etapaSolicitada) && etapaDe(s, consulta.datos?.enCalidad ?? new Set()) !== etapaSolicitada) return false
      if (origen === 'digital' && s.formato !== 'digital') return false
      if (origen === 'fisico' && s.formato === 'digital') return false
      if (palabras.length === 0) return true
      // Se busca en todo lo que se ve en la fila y en el detalle: la etapa, la fecha, el origen, las personas…
      const etapa = etapaDe(s, enCalidad)
      const indice = normalizarTexto(
        [
          s.codigoGenerico,
          s.solicitante,
          s.ubicacionTemporal ?? '',
          rutaGerencia(s.gerenciaId, gerencias),
          descripcionEntrega(s),
          descripcionDe(s.tipoDocumentalIds),
          s.observaciones ?? '',
          etapa ? `${nombreDeEtapa(etapa)} ${SINONIMOS_DE_ETAPA[etapa]}` : 'cancelada',
          ETIQUETAS_ESTADO_SOLICITUD[s.estado],
          fechaParaBuscar(s.fechaRecepcion),
          ETIQUETAS_FORMATO_SOLICITUD[s.formato],
          ETIQUETAS_PRIORIDAD[s.prioridad ?? 'estandar'],
          usuarios.find((u) => u.id === s.responsableId)?.nombre ?? 'pendiente de asignar sin responsable',
          ...documentosDe(s.id).map((d) => `${d.titulo} ${d.codigoBarras} ${d.codigoDocumento ?? ''}`),
        ].join(' '),
      )
      return palabras.every((p) => indice.includes(p))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta.datos, texto, origen, gerencias, tiposDocumentales, usuarios, parametros, etapaSolicitada])
  // El responsable es información interna: quien pidió la entrega y el Gestor no lo ven.
  const conResponsable = !esUsuario && !esGestor
  const columnas = ['Código Solicitud', 'Descripción de Entrega', 'Origen', 'Gerencia Propietaria', ...(conResponsable ? ['Responsable'] : []), 'Etapa Actual', 'Fecha de Registro', 'Documentos', 'Detalle']
  const paginas = usePaginas(visibles, `${texto}|${origen}|${etapaSolicitada}|${estados.join()}`)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
            Entrega documental
          </h1>
          <p className="text-sm text-muted-foreground">
            {esGestor ? 'Las entregas digitales y solicitudes de recolección física de tu Gerencia.' : esUsuario ? 'Tus entregas digitales y solicitudes de recolección física.' : 'Historial completo de entregas digitales y solicitudes de recolección física registradas.'}
          </p>
        </div>
        {puedeNuevaEntrega && (
          <Button size="sm" className="text-sm" asChild>
            <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
              <Plus aria-hidden />
              Nueva entrega
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="relative min-w-64 flex-1" role="search">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" className="h-10 pl-9 text-sm" aria-label="Buscar solicitudes" placeholder="Buscar por código (ej. 2026-0148), descripción, etapa, fecha, gerencia, responsable o estación…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <div role="tablist" aria-label="Origen" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
          {ORIGENES.map(({ id, etiqueta }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={origen === id}
              onClick={() => setOrigen(id)}
              className={`rounded-md px-3 py-1.5 font-medium ${origen === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Entrega documental">
            <p className="px-3 py-2.5 text-xs text-muted-foreground">
              Solicitudes mostradas: <strong className="text-foreground">{visibles.length}</strong>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm leading-snug">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {columnas.map((t) => (
                      <th key={t} scope="col" className="whitespace-nowrap px-3 py-2.5">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginas.filas.map((s) => {
                    const documentos = documentosDe(s.id)
                    const expandida = solicitudExpandida === s.id
                    const etapa = ETAPAS.find((e) => e.id === etapaDe(s, consulta.datos!.enCalidad))
                    const Icono = etapa?.icono
                    return (
                      <Fragment key={s.id}>
                        <tr
                          className="cursor-pointer border-b hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                          tabIndex={0}
                          aria-label={`Ver el detalle de ${codigoVisible(s.codigoGenerico)}`}
                          aria-controls={`documentos-${s.id}`}
                          onClick={() => setAbierta(s)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setAbierta(s)
                            }
                          }}
                        >
                          <td className="whitespace-nowrap px-3 py-3">
                            <span className="block font-mono text-sm font-semibold text-primary">{codigoVisible(s.codigoGenerico)}</span>
                            {s.prioridad === 'prioritaria' && <span className="mt-1 inline-block rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Prioritaria</span>}
                          </td>
                          <td className="min-w-44 px-3 py-3">
                            <span className="block font-medium">{descripcionEntrega(s)}</span>
                            <span className="text-xs text-muted-foreground">Solicita: {s.solicitante}</span>
                          </td>
                          <td className="min-w-32 px-3 py-3">
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <FileText className="size-3" aria-hidden />
                              {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                            </span>
                            {s.ubicacionTemporal && <span className="block text-xs text-muted-foreground">{s.ubicacionTemporal}</span>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{rutaGerencia(s.gerenciaId, gerencias)}</td>
                          {conResponsable && (
                            <td className="min-w-40 px-3 py-3 text-xs">
                              {usuarios.find((u) => u.id === s.responsableId)?.nombre ?? <span className="text-muted-foreground">{textoSinResponsable(s)}</span>}
                            </td>
                          )}
                          <td className="whitespace-nowrap px-3 py-3">
                            <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                              {Icono && <Icono className="size-3" aria-hidden />}
                              {etapa ? etapa.titulo.slice(4) : 'Cancelada'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-muted-foreground">{formatearFecha(s.fechaRecepcion)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 px-3 text-xs"
                              aria-expanded={expandida}
                              aria-label={`Documentos de ${codigoVisible(s.codigoGenerico)}: ${documentos.length}${s.cantidadDocumentos > 0 ? ` de ${s.cantidadDocumentos}` : ''}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSolicitudExpandida(expandida ? null : s.id)
                              }}
                            >
                              <FileText className="size-3.5" aria-hidden />
                              {documentos.length}{s.cantidadDocumentos > 0 ? ` de ${s.cantidadDocumentos}` : ''}
                              <ChevronDown className={`size-3 transition-transform ${expandida ? 'rotate-180' : ''}`} aria-hidden />
                            </Button>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title="Ver detalle"
                              aria-label={`Ver detalle de ${codigoVisible(s.codigoGenerico)}`}
                              className="text-primary hover:text-primary"
                              onClick={(e) => {
                                e.stopPropagation()
                                setAbierta(s)
                              }}
                            >
                              <Eye aria-hidden />
                            </Button>
                          </td>
                        </tr>
                        {expandida && (
                          <tr id={`documentos-${s.id}`} key={`${s.id}-documentos`} className="border-b bg-primary/5">
                            <td colSpan={columnas.length} className="px-3 py-3">
                              <div className="relative ml-2 border-l-2 border-primary/30 pl-4">
                                <span className="absolute top-6 left-0 w-4 border-t-2 border-primary/30" aria-hidden />
                                <div className="overflow-x-auto rounded-lg border border-primary/20 bg-card shadow-sm">
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/10 bg-primary/5 px-3 py-2">
                                    <div className="flex items-center gap-2">
                                      <FileText className="size-4 text-primary" aria-hidden />
                                      <p className="text-sm font-semibold">Documentos vinculados</p>
                                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                                        {documentos.length}
                                      </span>
                                    </div>
                                    <span className="text-xs text-muted-foreground">
                                      Parte de la solicitud <span className="font-mono font-semibold text-primary">{codigoVisible(s.codigoGenerico)}</span>
                                    </span>
                                  </div>
                                  <table className="w-full text-sm">
                                    <thead>
                                      <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                                        {['Código Documento', 'Tipo Documental', 'Descripción', 'Acciones'].map((titulo) => (
                                          <th key={titulo} scope="col" className="whitespace-nowrap px-3 py-2">
                                            {titulo}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {documentos.map((documento) => {
                                        const tipo = tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId)
                                        const nombreTipo = tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? documento.tipoDocumentalId
                                        return (
                                          <tr key={documento.id} className="border-b last:border-0">
                                            <td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-medium text-primary">{documento.codigoDocumento ?? documento.codigoBarras}</td>
                                            <td className="px-3 py-2 text-xs">{nombreTipo}</td>
                                            <td className="min-w-48 px-3 py-2 text-xs">{documento.titulo}</td>
                                            <td className="whitespace-nowrap px-3 py-2 text-right">
                                              <div className="flex justify-end gap-1">
                                                {puedeImprimirEtiquetas && (
                                                  <Button asChild variant="ghost" size="xs">
                                                    <Link to={rutaDe(destinoEtiquetaDeDocumento(documento.codigoBarras))}>
                                                      <Printer className="size-3" aria-hidden />
                                                      Etiqueta
                                                    </Link>
                                                  </Button>
                                                )}
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="xs"
                                                  onClick={() => setLogAbierto({ solicitud: s, documento })}
                                                >
                                                  <ScrollText className="size-3" aria-hidden />
                                                  Ver log
                                                </Button>
                                                <Button asChild variant="link" size="xs">
                                                  <Link
                                                    to={
                                                      // El equipo de archivo ve la misma pantalla de «Nuevo documento»; quien solo consulta, la de lectura.
                                                      esUsuario || esGestor
                                                        ? rutaDe({ pantallaId: 'detalle-documento-entrega', parametros: { documentoId: documento.id } })
                                                        : rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: s.id, documento: documento.id, desde: 'entrega' } })
                                                    }
                                                  >
                                                    Documento
                                                    <ArrowRight className="size-3" aria-hidden />
                                                  </Link>
                                                </Button>
                                              </div>
                                            </td>
                                          </tr>
                                        )
                                      })}
                                      {documentos.length === 0 && (
                                        <tr>
                                          <td colSpan={4} className="px-3 py-6 text-center text-xs text-muted-foreground">
                                            Esta solicitud todavía no tiene documentos vinculados.
                                          </td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={columnas.length} className="px-3 py-8 text-center text-muted-foreground">
                        Ninguna solicitud coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Paginacion {...paginas} />
          </section>
        )}
      </EstadoBloque>

      <Sheet open={abierta !== null} onOpenChange={(v) => !v && setAbierta(null)}>
        <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
          {abierta && (
            <>
              <div className="space-y-2 border-b bg-muted/30 p-6 pr-12">
                <span className="inline-block rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">{codigoVisible(abierta.codigoGenerico)}</span>
                <SheetTitle className="text-lg leading-snug">{abierta.observaciones || (abierta.tipoDocumentalIds.length > 0 ? descripcionDe(abierta.tipoDocumentalIds) : 'Entrega sin descripción')}</SheetTitle>
                <SheetDescription className="flex items-center gap-1.5">
                  <User className="size-3.5" aria-hidden />
                  Solicita: {abierta.solicitante}
                </SheetDescription>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <Recorrido solicitud={abierta} etapaActual={etapaActualId(abierta)} />

                <TrazabilidadEntrega solicitud={abierta} ahora={ahoraLocalISO()} />

                <DatosDeLaEntrega solicitud={abierta} documentos={documentosDe(abierta.id)} cajas={consulta.datos?.cajas ?? []} />
              </div>

              <div className="border-t p-6">
                <Button className="w-full" onClick={() => setAbierta(null)}>
                  Cerrar detalle
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <PanelLogEntrega
        solicitud={logAbierto?.solicitud ?? null}
        documento={logAbierto?.documento ?? null}
        etapa={
          logAbierto
            ? ETAPAS.find((e) => e.id === etapaDe(logAbierto.solicitud, consulta.datos?.enCalidad ?? new Set<string>()))?.titulo.slice(4) ?? 'Cancelada'
            : ''
        }
        alCerrar={() => setLogAbierto(null)}
      />
    </div>
  )
}

/** Las etapas del recorrido: Recolección solo se muestra para solicitudes físicas. */
function Recorrido({ solicitud, etapaActual }: { solicitud: Solicitud; etapaActual: Etapa | null }) {
  if (etapaActual === null) {
    return <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">Esta solicitud fue cancelada.</p>
  }
  const etapas = solicitud.formato === 'digital' ? ETAPAS.filter((etapa) => etapa.id !== 'recoleccion') : ETAPAS
  const indice = etapas.findIndex((e) => e.id === etapaActual)
  const actual = etapas[indice]
  return (
    <div className="space-y-3" role="group" aria-label={`Etapa actual de ${solicitud.codigoGenerico}`}>
      <ol className="flex items-center">
        {etapas.map((e, i) => {
          const Icono = e.icono
          const hecha = i < indice
          const ahora = i === indice
          return (
            <li key={e.id} className="flex flex-1 items-center last:flex-none">
              <span
                title={e.titulo}
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs',
                  hecha && 'border-primary bg-primary text-primary-foreground',
                  ahora && 'border-primary bg-primary/10 text-primary ring-4 ring-primary/15',
                  !hecha && !ahora && 'border-muted bg-muted text-muted-foreground',
                )}
              >
                {hecha ? <Check className="size-4" aria-hidden /> : <Icono className="size-4" aria-hidden />}
              </span>
              {i < etapas.length - 1 && <span className={cn('h-0.5 flex-1', hecha ? 'bg-primary' : 'bg-muted')} aria-hidden />}
            </li>
          )
        })}
      </ol>
      <div>
        <p className="text-xs text-muted-foreground">Etapa actual</p>
        <p className="font-semibold text-primary">{actual?.titulo.slice(4)}</p>
        <p className="text-xs text-muted-foreground">{actual?.ayuda}</p>
      </div>
    </div>
  )
}
