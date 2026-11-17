import { Download, Eye, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatearFecha } from '@/lib/fechas'
import { hesDelDocumento, type Documento, type ModalidadPedido, type TipoDocumental } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useConsulta } from '@/hooks/useConsulta'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { descargarPaginasEnPdf, imagenesDelDocumento } from './imagenesDelDocumento'
import { MENSAJE_SIN_IMAGEN, VisorImagenesDelDocumento } from './VisorImagenesDelDocumento'
import {
  aniosDisponibles,
  ETIQUETAS_CLASE,
  filtrarDocumentos,
  FILTROS_VACIOS,
  hayFiltrosActivos,
  nombreArchivoDescarga,
  nombreArchivoPdf,
  type FiltrosBusqueda,
} from './busqueda'

const TODOS = ''
const UNIDAD_DOCUMENTOS = { singular: 'documento', plural: 'documentos', ninguno: 'Ningún documento' }
/** Un documento con escaneo se descarga en PDF, con las páginas limpias; uno de ejemplo, sin imagen, como ficha de texto. */
export async function descargarDoc(doc: Documento, tiposDocumentales: readonly TipoDocumental[]) {
  try {
    const imagenes = await imagenesDelDocumento(doc)
    if (imagenes.length === 0) return descargarFicha(doc, tiposDocumentales)
    await toast.promise(descargarPaginasEnPdf(imagenes, nombreArchivoPdf(doc)), {
      loading: `Preparando el PDF de ${doc.codigoBarras}…`,
      success: `${doc.codigoBarras}.pdf descargado (${imagenes.length} ${imagenes.length === 1 ? 'página' : 'páginas'}).`,
      error: (error: unknown) => (error instanceof Error ? error.message : 'No se pudo descargar el documento.'),
    })
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'No se pudo descargar el documento.')
  }
}

function descargarFicha(doc: Documento, tiposDocumentales: readonly TipoDocumental[]) {
  const tipo = tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)?.nombre ?? doc.tipoDocumentalId
  const lineas = [
    `Título: ${doc.titulo}`,
    `Código de barras: ${doc.codigoBarras}`,
    `Tipo documental: ${tipo}`,
    `Fecha del documento: ${doc.fechaDocumento ?? 'No registrada'}`,
    `Número de pedido: ${doc.numeroPedido ?? '—'}`,
    `Contrato marco: ${doc.contratoMarco ?? '—'}`,
    `HES: ${hesDelDocumento(doc) ?? '—'}`,
    '',
    MENSAJE_SIN_IMAGEN,
    'En producción, aquí se descargaría el archivo PDF del documento escaneado.',
  ]
  const blob = new Blob([lineas.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivoDescarga(doc)
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function PantallaBusqueda() {
  const { tiposDocumentales, proveedores, campos } = useDatosComunes()
  const [filtros, setFiltros] = useState<FiltrosBusqueda>(FILTROS_VACIOS)
  const [avanzado, setAvanzado] = useState(false)
  const [docImagen, setDocImagen] = useState<Documento | null>(null)
  const actor = useActor()
  const navegar = useNavigate()
  // El documento que se está pidiendo al archivo y cómo se quiere.
  const [pidiendo, setPidiendo] = useState<Documento | null>(null)
  const [modalidad, setModalidad] = useState<ModalidadPedido>('digital')
  const [enviandoPedido, setEnviandoPedido] = useState(false)

  async function pedir() {
    if (!pidiendo) return
    setEnviandoPedido(true)
    try {
      await servicios.prestamos.solicitar(pidiendo.id, modalidad, actor)
      toast.success(`Pediste «${pidiendo.titulo}» (${modalidad === 'digital' ? 'copia digital' : 'papel'}).`, {
        action: { label: 'Ver mis pedidos', onClick: () => navegar(rutaDe({ pantallaId: 'pedidos-documentos' })) },
      })
      setPidiendo(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo hacer el pedido.')
    } finally {
      setEnviandoPedido(false)
    }
  }

  const consulta = useConsulta(() => listarTodo(servicios.documentos), 'busqueda:docs')
  const documentos = consulta.datos ?? []

  const catalogos = useMemo(() => ({ tiposDocumentales, proveedores }), [tiposDocumentales, proveedores])
  const resultados = useMemo(
    () => filtrarDocumentos(documentos, filtros, catalogos),
    [documentos, filtros, catalogos],
  )
  const anios = useMemo(() => aniosDisponibles(documentos), [documentos])

  const codigosPorId = useMemo(
    () => new Map(documentos.map((d) => [d.id, d.codigoBarras])),
    [documentos],
  )
  const conteoAdjuntos = useMemo(() => {
    const conteo = new Map<string, number>()
    for (const d of documentos) {
      if (d.estado === 'publicado' && d.documentoPadreId) {
        conteo.set(d.documentoPadreId, (conteo.get(d.documentoPadreId) ?? 0) + 1)
      }
    }
    return conteo
  }, [documentos])
  const hayFiltros = hayFiltrosActivos(filtros)

  function cambiar<K extends keyof FiltrosBusqueda>(clave: K, valor: FiltrosBusqueda[K]) {
    setFiltros((f) => ({ ...f, [clave]: valor }))
  }

  function limpiar() {
    setFiltros(FILTROS_VACIOS)
  }

  const columnas: ColumnaTabla<Documento>[] = useMemo(
    () => [
      {
        id: 'titulo',
        header: 'Título',
        accessorKey: 'titulo',
        enableSorting: true,
        cell: ({ row }) => {
          const d = row.original
          const codPadre = d.documentoPadreId ? (codigosPorId.get(d.documentoPadreId) ?? d.documentoPadreId) : null
          const nAdj = conteoAdjuntos.get(d.id) ?? 0
          return (
            <div>
              <span className="font-medium">{d.titulo}</span>
              {codPadre && (
                <span className="block text-xs text-muted-foreground">Adjunto de: {codPadre}</span>
              )}
              {nAdj > 0 && (
                <span className="block text-xs text-muted-foreground">
                  {nAdj} {nAdj === 1 ? 'adjunto' : 'adjuntos'}
                </span>
              )}
            </div>
          )
        },
      },
      {
        id: 'tipo',
        header: 'Tipo documental',
        accessorFn: (d) => tiposDocumentales.find((t) => t.id === d.tipoDocumentalId)?.nombre ?? '—',
        enableSorting: true,
      },
      {
        id: 'subtipo',
        header: 'Subtipo',
        accessorFn: (d) => ETIQUETAS_CLASE[d.clase ?? ''] ?? '—',
        enableSorting: true,
      },
      {
        id: 'fechaDocumento',
        header: 'Fecha del doc.',
        accessorKey: 'fechaDocumento',
        enableSorting: true,
        cell: ({ getValue }) => formatearFecha(getValue() as string | null),
      },
      {
        id: 'contrato',
        header: 'Contrato / Pedido',
        accessorFn: (d) => [d.contratoMarco, d.numeroPedido].filter(Boolean).join(' · ') || '—',
      },
      {
        id: 'hes',
        header: 'HES',
        accessorFn: (d) => hesDelDocumento(d) ?? '—',
      },
      {
        id: 'refGestor',
        header: 'Ref. gestor',
        accessorFn: (d) => d.codigoDocumento ?? '—',
      },
      {
        id: 'acciones',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const doc = row.original
          return (
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title="Ver imagen"
                onClick={() => setDocImagen(doc)}
              >
                <Eye className="size-4" aria-hidden />
                <span className="sr-only">Ver imagen</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title="Solicitar este documento"
                onClick={() => {
                  setModalidad('digital')
                  setPidiendo(doc)
                }}
              >
                <PackageSearch className="size-4" aria-hidden />
                <span className="sr-only">Solicitar</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title="Descargar"
                onClick={() => void descargarDoc(doc, tiposDocumentales)}
              >
                <Download className="size-4" aria-hidden />
                <span className="sr-only">Descargar</span>
              </Button>
            </div>
          )
        },
      },
    ],
    [tiposDocumentales, codigosPorId, conteoAdjuntos],
  )

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Búsqueda"
        descripcion="Encuentra documentos por palabra clave, proveedor, número de pedido o tipo documental."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          {/* Búsqueda inteligente */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={filtros.texto}
              onChange={(e) => cambiar('texto', e.target.value)}
              placeholder="Título, número de pedido, proveedor, tipo documental…"
              autoComplete="off"
              className="pl-9"
              aria-label="Búsqueda inteligente"
            />
          </div>

          {/* Fila de gestión + contador + botón avanzado */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground" htmlFor="filtro-anio">
                Gestión
              </label>
              <Select
                value={filtros.anio || TODOS}
                onValueChange={(v) => cambiar('anio', v === TODOS ? '' : v)}
              >
                <SelectTrigger id="filtro-anio" size="sm" className="w-28">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS}>Todos</SelectItem>
                  {anios.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground" htmlFor="filtro-desde">
                Desde
              </label>
              <CampoFecha id="filtro-desde" valor={filtros.desde} alCambiar={(iso) => cambiar('desde', iso || '')} className="h-8 w-40 text-sm" />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-muted-foreground" htmlFor="filtro-hasta">
                Hasta
              </label>
              <CampoFecha id="filtro-hasta" valor={filtros.hasta} alCambiar={(iso) => cambiar('hasta', iso || '')} className="h-8 w-40 text-sm" />
            </div>

            <p className="text-sm text-muted-foreground" aria-live="polite">
              <strong className="text-foreground">{resultados.length}</strong>{' '}
              {resultados.length === 1 ? 'documento' : 'documentos'}
            </p>

            <div className="ml-auto flex gap-2">
              {hayFiltros && (
                <Button type="button" variant="ghost" size="sm" onClick={limpiar}>
                  <X className="size-3.5" aria-hidden />
                  Limpiar
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAvanzado((v) => !v)}
                aria-expanded={avanzado}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden />
                Búsqueda avanzada
              </Button>
            </div>
          </div>

          {/* Filtros avanzados (plegables) */}
          {avanzado && (
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <label className="w-28 shrink-0 text-sm text-muted-foreground" htmlFor="filtro-tipo">
                  Tipo documental
                </label>
                <Select
                  value={filtros.tipoDocumentalId || TODOS}
                  onValueChange={(v) => cambiar('tipoDocumentalId', v === TODOS ? '' : v)}
                >
                  <SelectTrigger id="filtro-tipo" size="sm" className="flex-1">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {tiposDocumentales.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <label className="w-28 shrink-0 text-sm text-muted-foreground" htmlFor="filtro-clase">
                  Subtipo
                </label>
                <Select
                  value={filtros.clase || TODOS}
                  onValueChange={(v) => cambiar('clase', v === TODOS ? '' : v)}
                >
                  <SelectTrigger id="filtro-clase" size="sm" className="flex-1">
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    <SelectItem value="fiscalizacion">Fiscalización</SelectItem>
                    <SelectItem value="contrato">Contrato</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <label className="w-28 shrink-0 text-sm text-muted-foreground" htmlFor="filtro-campo">
                  Campo
                </label>
                <Select
                  value={filtros.campoId || TODOS}
                  onValueChange={(v) => {
                    cambiar('campoId', v === TODOS ? '' : v)
                    cambiar('valorCampo', '')
                  }}
                >
                  <SelectTrigger id="filtro-campo" size="sm" className="flex-1">
                    <SelectValue placeholder="Ninguno" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Ninguno</SelectItem>
                    {/* Solo los campos que algún tipo documental pide como propio (no los de ejemplo sin uso ni los datos fijos). */}
                    {campos.filter((c) => tiposDocumentales.some((t) => t.campos.some((x) => x.campoId === c.id))).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {filtros.campoId && (
                <div className="flex items-center gap-2">
                  <label className="w-28 shrink-0 text-sm text-muted-foreground" htmlFor="filtro-valor">
                    Valor
                  </label>
                  <Input
                    id="filtro-valor"
                    value={filtros.valorCampo}
                    onChange={(e) => cambiar('valorCampo', e.target.value)}
                    placeholder="Valor del campo…"
                    autoComplete="off"
                    className="h-8 flex-1 text-sm"
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabla de resultados */}
      <EstadoBloque consulta={consulta} esqueleto={<EsqueletoFilas filas={8} />} esVacio={() => false}>
        {() => (
          <Card className="overflow-hidden py-0">
            <div className="overflow-x-auto p-2">
            <TablaDatos
              titulo="Resultados de búsqueda"
              claseFila={() => 'even:bg-black/[0.035] hover:bg-primary/5 dark:even:bg-white/[0.04]'}
              datos={resultados}
              columnas={columnas}
              idFila={(d) => d.id}
              ordenInicial={{ id: 'fechaDocumento', desc: true }}
              tamanoPagina={10}
              unidad={UNIDAD_DOCUMENTOS}
              mensajeVacio={
                hayFiltros
                  ? 'Ningún documento coincide con los criterios de búsqueda.'
                  : 'No hay documentos publicados.'
              }
            />
            {hayFiltros && resultados.length === 0 && (
              <div className="mt-3 text-center">
                <Button variant="outline" size="sm" onClick={limpiar}>
                  Limpiar la búsqueda
                </Button>
              </div>
            )}
            </div>
          </Card>
        )}
      </EstadoBloque>

      {/* Diálogo Ver imagen */}
      <Dialog open={pidiendo !== null} onOpenChange={(abierto) => !abierto && !enviandoPedido && setPidiendo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pedir este documento</DialogTitle>
            {pidiendo && <DialogDescription>{pidiendo.titulo}</DialogDescription>}
          </DialogHeader>
          <RadioGroup value={modalidad} onValueChange={(v) => setModalidad(v as ModalidadPedido)} className="gap-3" aria-label="Cómo lo quieres">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm hover:bg-muted/50">
              <RadioGroupItem value="digital" className="mt-0.5" />
              <span>
                <span className="font-medium">Copia digital</span>
                <span className="block text-muted-foreground">Cuando te la entreguen, la descargas desde «Pedidos de documentos».</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm hover:bg-muted/50">
              <RadioGroupItem value="fisico" className="mt-0.5" />
              <span>
                <span className="font-medium">Papel</span>
                <span className="block text-muted-foreground">El archivo te entrega el documento físico.</span>
              </span>
            </label>
          </RadioGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPidiendo(null)} disabled={enviandoPedido}>
              Cancelar
            </Button>
            <Button onClick={() => void pedir()} disabled={enviandoPedido}>
              Pedir documento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={docImagen !== null} onOpenChange={(open) => { if (!open) setDocImagen(null) }}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Imagen del documento</DialogTitle>
            {docImagen && <DialogDescription>{docImagen.titulo}</DialogDescription>}
          </DialogHeader>
          {docImagen && <VisorImagenesDelDocumento documento={docImagen} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
