import { Eye, FileText, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { opcionesDeGerencia, paginarEntrega, rutaDeCodigos } from '../documentos/entrega'
import { ETAPAS, type Etapa } from '../inicio/etapas'
import { buscarEnRepositorio, FILTROS_REPOSITORIO_VACIOS, type ResultadoRepositorio } from './repositorio'

const TODOS = '__todos__'
const TODAS_LAS_GERENCIAS = '__todas_las_gerencias__'
const COLOR_ETAPA: Record<Etapa, string> = {
  recoleccion: 'text-orange-600',
  ingreso: 'text-sky-600',
  procesamiento: 'text-teal-600',
  calidad: 'text-amber-600',
  digitalizacion: 'text-sky-600',
  archivo: 'text-emerald-600',
}

/**
 * «Búsqueda en repositorio» del administrador: todos los documentos, archivados o en proceso, con su solicitud, su gerencia, su
 * origen y la etapa en que están. «Ver ficha» abre el detalle del documento. Solo se mira: no se cambia nada.
 */
export function PantallaBusquedaRepositorio() {
  const { gerencias, tiposDocumentales, proveedores, usuarios } = useDatosComunes()
  const [filtros, setFiltros] = useState({ ...FILTROS_REPOSITORIO_VACIOS, gerenciaId: 'g-peb' })
  const [pagina, setPagina] = useState(1)
  const [ficha, setFicha] = useState<ResultadoRepositorio | null>(null)

  const opcionesGerencia = useMemo(() => opcionesDeGerencia(gerencias), [gerencias])
  const consulta = useConsulta(async () => {
    const [documentos, solicitudes] = await Promise.all([listarTodo(servicios.documentos), listarTodo(servicios.solicitudes)])
    return { documentos, solicitudes }
  }, 'busqueda-repositorio')

  const resultados = useMemo(
    () => (consulta.datos ? buscarEnRepositorio(consulta.datos.documentos, consulta.datos.solicitudes, filtros, { gerencias, tiposDocumentales, proveedores }) : []),
    [consulta.datos, filtros, gerencias, tiposDocumentales, proveedores],
  )
  const { filas, total, pagina: actual, totalPaginas } = paginarEntrega(resultados, pagina)
  const cambiar = (cambio: Partial<typeof filtros>) => {
    setFiltros({ ...filtros, ...cambio })
    setPagina(1)
  }
  const tipoDe = (id: string) => {
    const tipo = tiposDocumentales.find((item) => item.id === id)
    return tipo?.grupo && tipo.subtipo ? `${tipo.grupo} · ${tipo.subtipo}` : tipo?.nombre ?? 'Pendiente de catalogación'
  }
  const codigoVisible = (r: ResultadoRepositorio) =>
    r.documento.codigoDocumento ?? (r.documento.estado === 'borrador' ? 'En catalogación' : r.documento.codigoBarras)
  const codigoSolicitudVisible = (codigo: string) => codigo.replace(/^SOL-/, '')
  const etiquetaEtapa = (etapa: Etapa) => ETAPAS.find((item) => item.id === etapa)!.titulo.slice(4)
  const responsableDe = (r: ResultadoRepositorio) => {
    const responsableId = r.solicitud?.responsableId ?? r.documento.gestorId
    return responsableId ? usuarios.find((usuario) => usuario.id === responsableId)?.nombre ?? responsableId : 'Pendiente de asignar'
  }

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
          Búsqueda en Repositorio
        </h1>
        <p className="text-sm text-muted-foreground">
          Consulte documentos archivados o en proceso por código de documento, código de solicitud, gerencia o tipo documental.
        </p>
      </div>

      <div className="grid gap-2 rounded-xl border bg-card p-3 lg:grid-cols-[1fr_16rem_16rem]" role="search">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar documentos"
            placeholder="Buscar por código (2026-0001 / DOC-), título o referencia…"
            className="h-10 pl-9 text-sm"
            value={filtros.texto}
            onChange={(e) => cambiar({ texto: e.target.value })}
          />
        </div>
        <Select
          value={filtros.gerenciaId === 'g-peb' ? TODAS_LAS_GERENCIAS : filtros.gerenciaId}
          onValueChange={(valor) => cambiar({ gerenciaId: valor === TODAS_LAS_GERENCIAS ? 'g-peb' : valor })}
        >
          <SelectTrigger aria-label="Gerencia propietaria" className="h-10 w-full bg-background text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-[34rem]">
            <SelectItem value={TODAS_LAS_GERENCIAS}>Todas las Gerencias (PEB)</SelectItem>
            {opcionesGerencia.map(({ id, ruta }) => (
              <SelectItem key={id} value={id}>
                {ruta}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filtros.tipoDocumentalId || TODOS}
          onValueChange={(valor) => cambiar({ tipoDocumentalId: valor === TODOS ? '' : valor })}
        >
          <SelectTrigger aria-label="Tipo documental" className="h-10 w-full bg-background text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-[34rem]">
            <SelectItem value={TODOS}>Todos los Tipos</SelectItem>
            {tiposDocumentales.map((tipo) => (
              <SelectItem key={tipo.id} value={tipo.id}>
                {tipo.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Resultados">
            <p className="px-4 py-2.5 text-xs text-muted-foreground">
              Resultados encontrados: <strong className="text-foreground">{total}</strong>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm leading-snug">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. Documento', 'Cód. Solicitud', 'Título / Tipo', 'Gerencia Propietaria', 'Origen', 'Estado', 'Ficha'].map((t) => (
                      <th key={t} scope="col" className="whitespace-nowrap px-3 py-2">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.map((r) => {
                    const etapa = ETAPAS.find((e) => e.id === r.etapa)!
                    const Icono = etapa.icono
                    return (
                      <tr key={r.documento.id} className="border-b last:border-0">
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold">{codigoVisible(r)}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono font-medium text-primary">
                          {r.solicitud ? codigoSolicitudVisible(r.solicitud.codigoGenerico) : '—'}
                        </td>
                        <td className="min-w-56 px-3 py-3">
                          <span className="block font-medium">{r.documento.titulo}</span>
                          <span className="text-xs text-muted-foreground">{tipoDe(r.documento.tipoDocumentalId)}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{rutaDeCodigos(r.documento.gerenciaId, gerencias)}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={`inline-flex items-center gap-1 text-xs ${r.documento.formato === 'digital' ? 'text-sky-700' : 'text-muted-foreground'}`}>
                            <FileText className="size-3" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[r.documento.formato]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={`inline-flex items-center gap-1 font-semibold ${COLOR_ETAPA[r.etapa]}`}>
                            <Icono className="size-3" aria-hidden />
                            {etiquetaEtapa(r.etapa)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setFicha(r)}
                            aria-label={`Ver ficha de ${codigoVisible(r)}`}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <Eye className="size-3" aria-hidden />
                            Ver ficha
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {total === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        Ningún documento coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {totalPaginas > 1 && (
              <div className="flex items-center justify-between border-t px-4 py-2 text-xs">
                <span className="text-muted-foreground">
                  Página {actual} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="xs" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>
                    Anterior
                  </Button>
                  <Button variant="outline" size="xs" disabled={actual >= totalPaginas} onClick={() => setPagina(actual + 1)}>
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </EstadoBloque>

      <Sheet open={ficha !== null} onOpenChange={(abierto) => !abierto && setFicha(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[350px]">
          {ficha && (
            <>
              <div className="border-b px-5 pt-5 pb-4 pr-12">
                <p className="font-mono text-xs font-semibold text-emerald-700">{codigoVisible(ficha)}</p>
                <SheetTitle className="mt-1 text-base leading-6">{ficha.documento.titulo}</SheetTitle>
                <SheetDescription className="mt-1 text-xs">
                  {ficha.solicitud ? `Solicitud ${codigoSolicitudVisible(ficha.solicitud.codigoGenerico)}` : 'Sin solicitud asociada'}
                </SheetDescription>
              </div>

              <dl className="flex-1 divide-y overflow-y-auto px-5 text-xs">
                <DatoFicha etiqueta="Código de Solicitud">
                  {ficha.solicitud ? codigoSolicitudVisible(ficha.solicitud.codigoGenerico) : '—'}
                </DatoFicha>
                <DatoFicha etiqueta="Tipo Documental">{tipoDe(ficha.documento.tipoDocumentalId)}</DatoFicha>
                <DatoFicha etiqueta="Gerencia Propietaria">{rutaDeCodigos(ficha.documento.gerenciaId, gerencias)}</DatoFicha>
                <DatoFicha etiqueta="Etapa Actual">
                  <span className={`font-semibold ${COLOR_ETAPA[ficha.etapa]}`}>{etiquetaEtapa(ficha.etapa)}</span>
                </DatoFicha>
                <DatoFicha etiqueta="Responsable Tratante">{responsableDe(ficha)}</DatoFicha>
                <DatoFicha etiqueta="Solicitante Original">{ficha.solicitud?.solicitante ?? '—'}</DatoFicha>
              </dl>

              <div className="mt-auto border-t p-4">
                <Button className="h-9 w-full text-sm" onClick={() => setFicha(null)}>
                  Cerrar Vista Previa
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

function DatoFicha({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-muted-foreground">{etiqueta}</dt>
      <dd className="max-w-[60%] text-right font-medium">{children}</dd>
    </div>
  )
}
