import { Eye, FileText, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { VisorImagenesDelDocumento } from '../busqueda/VisorImagenesDelDocumento'
import { paginarEntrega } from '../documentos/entrega'
import { ETAPAS } from '../inicio/etapas'
import { buscarEnRepositorio, FILTROS_REPOSITORIO_VACIOS, type ResultadoRepositorio } from './repositorio'

const TODOS = '__todos__'

/**
 * «Búsqueda en repositorio» del administrador: todos los documentos, archivados o en proceso, con su solicitud, su gerencia, su
 * origen y la etapa en que están. «Ver ficha» abre el detalle del documento. Solo se mira: no se cambia nada.
 */
export function PantallaBusquedaRepositorio() {
  const { gerencias, tiposDocumentales, proveedores } = useDatosComunes()
  const [filtros, setFiltros] = useState(FILTROS_REPOSITORIO_VACIOS)
  const [pagina, setPagina] = useState(1)
  const [ficha, setFicha] = useState<ResultadoRepositorio | null>(null)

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
  const tipoDe = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? '—'

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Búsqueda en repositorio
        </h1>
        <p className="text-sm text-muted-foreground">Consulta documentos archivados o en proceso por código de documento, código de solicitud, gerencia o tipo documental.</p>
      </div>

      <div className="grid gap-3 rounded-xl border bg-card p-4 lg:grid-cols-[1fr_16rem_16rem]" role="search">
        <div className="relative">
          <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar documentos"
            placeholder="Buscar por código (SOL- / DOC-), título o referencia…"
            className="h-10 pl-9"
            value={filtros.texto}
            onChange={(e) => cambiar({ texto: e.target.value })}
          />
        </div>
        <SelectorGerencia
          id="repositorio-gerencia"
          gerencias={gerencias}
          valor={filtros.gerenciaId || null}
          alCambiar={(id) => cambiar({ gerenciaId: id ?? '' })}
          textoVacio="Todas las gerencias"
          permiteVaciar
        />
        <Select value={filtros.tipoDocumentalId || TODOS} onValueChange={(valor) => cambiar({ tipoDocumentalId: valor === TODOS ? '' : valor })}>
          <SelectTrigger aria-label="Tipo documental" className="h-10 w-full bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos los tipos</SelectItem>
            {tiposDocumentales.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() => (
          <section className="rounded-xl border bg-card" aria-label="Resultados">
            <p className="px-5 py-3 text-sm text-muted-foreground">
              Resultados encontrados: <strong className="text-foreground">{total}</strong>
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    {['Cód. documento', 'Cód. solicitud', 'Título / tipo', 'Gerencia propietaria', 'Origen', 'Estado', 'Ficha'].map((t) => (
                      <th key={t} scope="col" className="px-5 py-2.5">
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
                        <td className="px-5 py-3 font-mono text-xs font-semibold">{r.documento.codigoBarras}</td>
                        <td className="px-5 py-3 font-mono text-xs text-primary">{r.solicitud?.codigoGenerico ?? '—'}</td>
                        <td className="min-w-64 px-5 py-3">
                          <span className="block font-medium">{r.documento.titulo}</span>
                          <span className="text-xs text-muted-foreground">{tipoDe(r.documento.tipoDocumentalId)}</span>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs">{rutaGerencia(r.documento.gerenciaId, gerencias)}</td>
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                            <FileText className="size-4" aria-hidden />
                            {ETIQUETAS_FORMATO_SOLICITUD[r.documento.formato]}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                            <Icono className="size-4" aria-hidden />
                            {etapa.titulo.slice(4)}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <button
                            type="button"
                            onClick={() => setFicha(r)}
                            aria-label={`Ver ficha de ${r.documento.codigoBarras}`}
                            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                          >
                            <Eye className="size-4" aria-hidden />
                            Ver ficha
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {total === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-muted-foreground">
                        Ningún documento coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {totalPaginas > 1 && (
              <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
                <span className="text-muted-foreground">
                  Página {actual} de {totalPaginas}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>
                    Anterior
                  </Button>
                  <Button variant="outline" size="sm" disabled={actual >= totalPaginas} onClick={() => setPagina(actual + 1)}>
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
      </EstadoBloque>

      <Dialog open={ficha !== null} onOpenChange={(abierto) => !abierto && setFicha(null)}>
        <DialogContent className="sm:max-w-3xl">
          {ficha && (
            <>
              <DialogHeader>
                <DialogTitle>Ficha del documento {ficha.documento.codigoBarras}</DialogTitle>
                <DialogDescription>{ficha.documento.titulo}</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {(
                  [
                    ['Solicitud', ficha.solicitud?.codigoGenerico ?? '—'],
                    ['Tipo documental', tipoDe(ficha.documento.tipoDocumentalId)],
                    ['Gerencia propietaria', rutaGerencia(ficha.documento.gerenciaId, gerencias)],
                    ['Origen', ETIQUETAS_FORMATO_SOLICITUD[ficha.documento.formato]],
                    ['Etapa', ETAPAS.find((e) => e.id === ficha.etapa)!.titulo.slice(4)],
                    ['Páginas', String(ficha.documento.cantidadPaginas)],
                    ['Fecha de registro', formatearFecha(ficha.documento.fechaRegistro)],
                    ['Nivel de seguridad', ficha.documento.nivelSeguridad],
                  ] as const
                ).map(([nombre, valor]) => (
                  <div key={nombre}>
                    <dt className="text-xs text-muted-foreground">{nombre}</dt>
                    <dd className="font-medium">{valor}</dd>
                  </div>
                ))}
              </dl>
              <VisorImagenesDelDocumento documento={ficha.documento} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
