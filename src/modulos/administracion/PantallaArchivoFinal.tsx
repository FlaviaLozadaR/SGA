import { COLOR_ORIGEN } from '@/lib/etiquetas'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Archive, CalendarDays, Clock, FileText, ScrollText, Search, Truck, User } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { CampoFechaTexto } from '@/components/comunes/CampoFecha'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha, formatearFechaHora, interpretarFecha } from '@/lib/fechas'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { cajasDelDocumento } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { PanelDetalleArchivoFinal } from './PanelDetalleArchivoFinal'
import { filasDeArchivoFinal, filtrarArchivoFinal, formatearDuracion, type FilaDeArchivoFinal } from './archivoFinal'

const ORIGENES = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'digital', etiqueta: 'Digital' },
  { id: 'fisico', etiqueta: 'Físico' },
] as const

/** De lo que escribe la persona (dd/mm/aaaa) a `AAAA-MM-DD`; vacío si todavía no es una fecha. */
const aIso = (texto: string): string => interpretarFecha(texto) ?? ''

/**
 * «Archivo Final y Documentos Concluidos»: los documentos que ya salieron de las oficinas hacia Archivo Final, con su caja, su
 * contenedor, su remesa, quién cerró y cuánto tardó todo el proceso. No se borra nada: aquí queda el historial.
 */
export function PantallaArchivoFinal() {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const [texto, setTexto] = useState('')
  const [gerenciaId, setGerenciaId] = useState<string | null>(null)
  const [origen, setOrigen] = useState<(typeof ORIGENES)[number]['id']>('todos')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [detalle, setDetalle] = useState<FilaDeArchivoFinal | null>(null)

  const consulta = useConsulta(async () => {
    const [documentos, solicitudes, historial] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes), listarTodo(servicios.historial)])
    return filasDeArchivoFinal(documentos, solicitudes, historial)
  }, 'archivo-final')

  const nombreDe = (id: string) => usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido'
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'
  const todas = consulta.datos ?? []
  const visibles = useMemo(
    () =>
      filtrarArchivoFinal(
        todas,
        { texto, gerenciaIds: gerenciaId ? idsConSubareas(gerenciaId, gerencias) : new Set(), origen, desde: aIso(desde), hasta: aIso(hasta) },
        (id) => usuarios.find((u) => u.id === id)?.nombre ?? '',
      ),
    [todas, texto, gerenciaId, origen, desde, hasta, gerencias, usuarios],
  )
  const paginas = usePaginas(visibles, `${texto}|${gerenciaId}|${origen}|${desde}|${hasta}`)

  return (
    <div className="space-y-5">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Archivo Final y Documentos Concluidos
        </h1>
        <p className="text-sm text-muted-foreground">Historial de documentos despachados a Archivo Final, con sus tiempos de proceso y trazabilidad completa.</p>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Filtros">
        <div className="grid gap-3 lg:grid-cols-[1fr_16rem_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label="Buscar en Archivo Final" placeholder="Buscar por código, caja, contenedor, remesa o responsable…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <SelectorGerencia aria-label="Gerencia" className="h-10 bg-background" gerencias={gerencias} valor={gerenciaId} alCambiar={setGerenciaId} permiteVaciar />
          <div role="tablist" aria-label="Origen" className="flex gap-1 rounded-lg bg-muted p-1 text-sm">
            {ORIGENES.map(({ id, etiqueta }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={origen === id}
                onClick={() => setOrigen(id)}
                className={`rounded-md px-4 py-1.5 font-medium ${origen === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {etiqueta}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t pt-3 text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CalendarDays className="size-4 text-primary" aria-hidden />
            Fecha de ingreso de la solicitud:
          </span>
          <label className="flex items-center gap-2 text-muted-foreground">
            Desde
            <CampoFechaTexto aria-label="Desde" value={desde} onChange={setDesde} className="h-9 w-40" />
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            Hasta
            <CampoFechaTexto aria-label="Hasta" value={hasta} onChange={setHasta} className="h-9 w-40" />
          </label>
          <span className="ml-auto font-mono text-xs text-muted-foreground">
            {visibles.length} de {todas.length} {todas.length === 1 ? 'documento' : 'documentos'}
          </span>
        </div>
      </section>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Documentos concluidos">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. ingreso', 'Caja / contenedor', 'Cód. documento', 'Documento / tipo', 'Origen', 'Gerencia', 'Cierre', 'Responsable cierre', 'Duración proceso', 'Detalle'].map((t) => (
                      <th key={t} scope="col" className={`px-4 py-2.5 ${t === 'Duración proceso' ? 'text-right' : ''}`}>
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginas.filas.map((fila: FilaDeArchivoFinal) => {
                    const { documento, solicitud } = fila
                    const despacho = documento.despachoExterno!
                    const intermedio = cajasDelDocumento(documento).archivo_intermedio
                    return (
                      <tr key={documento.id} className="border-b last:border-0">
                        <td className="px-4 py-3">
                          <span className="block font-mono text-xs font-semibold text-primary">{solicitud.codigoGenerico}</span>
                          <span className="font-mono text-xs text-muted-foreground">{formatearFecha(fila.ingreso)}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {despacho.cajaExterna || intermedio?.caja ? (
                            <>
                              <span className="block font-semibold">{despacho.cajaExterna || intermedio?.caja || '—'}</span>
                              <span className="block text-muted-foreground">{despacho.contenedor || intermedio?.contenedor || '—'}</span>
                              <span className="block text-muted-foreground">{despacho.remesa}</span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">{documento.codigoDocumento ?? documento.codigoBarras}</td>
                        <td className="min-w-64 px-4 py-3">
                          <span className="block font-medium">{documento.titulo}</span>
                          <span className="block text-xs text-muted-foreground">{tipoDe(documento.tipoDocumentalId)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 ${COLOR_ORIGEN[solicitud.formato]}`}>
                            <FileText className="size-4" aria-hidden />
                            {solicitud.formato === 'digital' ? 'Digital' : 'Físico'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{rutaGerencia(documento.gerenciaId, gerencias)}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                            <Truck className="size-4" aria-hidden />
                            Archivo Final
                          </span>
                          <span className="block font-mono text-xs text-muted-foreground">{formatearFechaHora(fila.cierre)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5">
                            <User className="size-4 text-primary" aria-hidden />
                            {nombreDe(despacho.responsableId ?? despacho.porId)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="size-4 text-primary" aria-hidden />
                            {formatearDuracion(fila.duracionMs) ?? '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Ver el detalle de ${documento.codigoDocumento ?? documento.codigoBarras}`} onClick={() => setDetalle(fila)}>
                            <ScrollText className="size-4" aria-hidden />
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                  {visibles.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-4 py-12 text-center text-muted-foreground">
                        <Archive className="mx-auto mb-2 size-6" aria-hidden />
                        {todas.length === 0 ? 'Todavía no hay documentos despachados a Archivo Final.' : 'Ningún documento coincide con los filtros.'}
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
      <PanelDetalleArchivoFinal fila={detalle} alCerrar={() => setDetalle(null)} />
    </div>
  )
}
