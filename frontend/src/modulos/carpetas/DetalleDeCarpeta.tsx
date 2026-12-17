import { Check, ChevronDown, FileText, FolderOpen, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { COLOR_ORIGEN } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { carpetaAdmiteCambios, ESTADOS_CARPETA, ETIQUETAS_PROCESO_DE_CAJA, ETIQUETAS_ESTADO_CARPETA, nombreDelTipoDeCarpeta, type Caja, type Carpeta, type Documento, type Solicitud, type TipoDeCarpeta } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { empresaDe } from '../busqueda/motorDeBusqueda'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { FormularioDeCarpeta } from './FormularioDeCarpeta'
import { candidatosParaCarpeta, coincideConElDocumento, colorDeEtapaEnTexto, COLOR_ESTADO_CARPETA, documentosDeLaCarpeta, etapaEnTexto } from './carpetas'

export interface DatosDeCarpetas {
  carpetas: Carpeta[]
  tiposDeCarpeta: TipoDeCarpeta[]
  documentos: Documento[]
  solicitudes: Solicitud[]
  cajas: Caja[]
}

interface Props {
  carpeta: Carpeta
  datos: DatosDeCarpetas
  puedeGestionar: boolean
  alCambiar: () => void
  alCerrar: () => void
}

const error = (e: unknown, por: string) => (e instanceof Error ? e.message : por)

/** El detalle de una carpeta: sus documentos con su ubicación y etapa, y (para el equipo de archivo) agregar, quitar y cambiar el estado. */
export function DetalleDeCarpeta({ carpeta, datos, puedeGestionar, alCambiar, alCerrar }: Props) {
  const actor = useActor()
  const { tiposDocumentales, usuarios } = useDatosComunes()
  const [agregando, setAgregando] = useState(false)
  const [editando, setEditando] = useState(false)
  const [buscado, setBuscado] = useState('')
  const [eliminando, setEliminando] = useState(false)
  const documentos = useMemo(() => documentosDeLaCarpeta(datos.documentos, carpeta.id), [datos.documentos, carpeta.id])
  const fisicos = documentos.filter((d) => d.formato !== 'digital').length
  const extraDe = useExtraDeDocumento(datos)
  const mostrados = documentos.filter((d) => coincideConElDocumento(d, buscado, extraDe(d)))
  const solicitudDe = (d: Documento) => datos.solicitudes.find((s) => s.id === d.solicitudId)
  const abierta = carpetaAdmiteCambios(carpeta)

  async function cambiarEstado(estado: Carpeta['estado']) {
    try {
      await servicios.carpetas.cambiarEstado(carpeta.id, estado, actor)
      alCambiar()
    } catch (e) {
      toast.error(error(e, 'No se pudo cambiar el estado.'))
    }
  }
  async function quitar(d: Documento) {
    try {
      await servicios.carpetas.quitarDocumento(carpeta.id, d.id, actor)
      toast.success(`${d.codigoDocumento ?? d.codigoBarras} salió de la carpeta.`)
      alCambiar()
    } catch (e) {
      toast.error(error(e, 'No se pudo quitar el documento.'))
    }
  }

  return (
    <>
      <Sheet open onOpenChange={(abierto) => !abierto && !agregando && !editando && !eliminando && alCerrar()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(76rem,94vw)]">
          <div className="flex items-start gap-4 border-b bg-muted/30 px-6 py-5 pr-14">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FolderOpen className="size-6" aria-hidden />
            </span>
            <div className="min-w-0 space-y-1.5">
              <SheetDescription asChild>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs">
                  <span className="rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary">{carpeta.codigo}</span>
                  <span className="text-muted-foreground">N.º proc.: {carpeta.numeroProceso}</span>
                </div>
              </SheetDescription>
              <SheetTitle className="text-xl leading-7 font-semibold">{carpeta.nombre}</SheetTitle>
              <p className="text-sm text-muted-foreground">{nombreDelTipoDeCarpeta(carpeta.tipo, datos.tiposDeCarpeta)}</p>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs font-medium text-muted-foreground">Estado de la carpeta</dt>
                <dd className="mt-1.5">
                  {puedeGestionar ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label={`Estado de la carpeta: ${ETIQUETAS_ESTADO_CARPETA[carpeta.estado]}. Cambiar`} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${COLOR_ESTADO_CARPETA[carpeta.estado]}`}>
                          {ETIQUETAS_ESTADO_CARPETA[carpeta.estado]}
                          <ChevronDown className="size-4" aria-hidden />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-44">
                        {ESTADOS_CARPETA.map((estado) => (
                          <DropdownMenuItem key={estado} onSelect={() => void cambiarEstado(estado)} className="justify-between gap-3">
                            {ETIQUETAS_ESTADO_CARPETA[estado]}
                            {estado === carpeta.estado && <Check className="size-4 text-primary" aria-hidden />}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <span className={`rounded-md px-2.5 py-1 text-sm font-medium ${COLOR_ESTADO_CARPETA[carpeta.estado]}`}>{ETIQUETAS_ESTADO_CARPETA[carpeta.estado]}</span>
                  )}
                </dd>
              </div>
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs font-medium text-muted-foreground">Documentos vinculados</dt>
                <dd className="mt-1">
                  <span className="text-2xl leading-8 font-semibold tabular-nums">{documentos.length}</span>
                  {documentos.length > 0 && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {fisicos} {fisicos === 1 ? 'físico' : 'físicos'} · {documentos.length - fisicos} {documentos.length - fisicos === 1 ? 'digital' : 'digitales'}
                    </span>
                  )}
                </dd>
              </div>
              <div className="rounded-xl border bg-card p-3.5">
                <dt className="text-xs font-medium text-muted-foreground">Creada</dt>
                <dd className="mt-1.5 text-sm">
                  <span className="font-medium">{formatearFecha(carpeta.fechaCreacion)}</span>
                  <span className="block text-xs text-muted-foreground">por {usuarios.find((u) => u.id === carpeta.creadaPorId)?.nombre ?? 'un usuario'}</span>
                </dd>
              </div>
              {carpeta.descripcion && (
                <div className="sm:col-span-3">
                  <dt className="sr-only">Descripción del asunto</dt>
                  <dd className="rounded-xl border-l-4 border-primary/40 bg-muted/30 px-4 py-3 text-sm leading-relaxed text-muted-foreground">{carpeta.descripcion}</dd>
                </div>
              )}
            </dl>

            <section className="overflow-hidden rounded-xl border bg-card" aria-label="Documentos de la carpeta">
              <div className="flex flex-wrap items-center gap-3 border-b bg-muted/20 px-4 py-3">
                <h3 className="text-sm font-semibold">Documentos</h3>
                {documentos.length > 0 && (
                  <div className="relative min-w-60 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input type="search" aria-label="Buscar en los documentos de la carpeta" placeholder="Buscar por cualquier dato del documento…" className="h-9 bg-background pl-9" value={buscado} onChange={(e) => setBuscado(e.target.value)} />
                  </div>
                )}
                {puedeGestionar && abierta && (
                  <Button type="button" size="sm" className="ml-auto" onClick={() => setAgregando(true)}>
                    <Plus aria-hidden />
                    Agregar documentos
                  </Button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                      {['Documento', 'Origen', 'Ubicación', 'Etapa', ...(puedeGestionar && abierta ? [''] : [])].map((t, i) => (
                        <th key={`${t}${i}`} scope="col" className="px-4 py-2.5">
                          {t || <span className="sr-only">Acciones</span>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {mostrados.map((d) => {
                      const solicitud = solicitudDe(d)
                      const actual = d.formato === 'digital' ? null : cajaActualDe(d, datos.cajas)
                      return (
                        <tr key={d.id} className="align-top transition-colors hover:bg-accent/30">
                          <td className="min-w-80 px-4 py-3">
                            <span className="block font-mono text-xs font-semibold text-primary">{d.codigoDocumento ?? d.codigoBarras}</span>
                            <span className="mt-0.5 block font-medium">{d.titulo}</span>
                            <span className="block text-xs text-muted-foreground">{tiposDocumentales.find((t) => t.id === d.tipoDocumentalId)?.nombre ?? '—'}</span>
                          </td>
                          <td className={`px-4 py-3 text-sm ${COLOR_ORIGEN[d.formato]}`}>{d.formato === 'digital' ? 'Digital' : 'Físico'}</td>
                          <td className="min-w-48 px-4 py-3 text-xs">
                            {actual ? (
                              <>
                                <span className="block">
                                  <span className="text-muted-foreground">Caja: </span>
                                  <span className="font-mono font-semibold">{actual.caja.numero}</span>
                                </span>
                                {actual.contenedor && (
                                  <span className="block">
                                    <span className="text-muted-foreground">Contenedor: </span>
                                    <span className="font-mono">{actual.contenedor}</span>
                                  </span>
                                )}
                                <span className="block text-muted-foreground">{actual.caja.ubicacion || ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso]}</span>
                              </>
                            ) : (
                              <span className="text-muted-foreground">{d.formato === 'digital' ? 'Repositorio Digital' : 'Sin caja todavía'}</span>
                            )}
                          </td>
                          <td className={`px-4 py-3 text-sm font-medium whitespace-nowrap ${colorDeEtapaEnTexto(d, solicitud)}`}>{etapaEnTexto(d, solicitud)}</td>
                          {puedeGestionar && abierta && (
                            <td className="px-2 py-2 text-right">
                              <Button type="button" variant="ghost" size="icon" title="Quitar de la carpeta" aria-label={`Quitar ${d.codigoDocumento ?? d.codigoBarras} de la carpeta`} onClick={() => void quitar(d)}>
                                <X className="size-4" aria-hidden />
                              </Button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                    {mostrados.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">
                          <FileText className="mx-auto mb-2 size-6" aria-hidden />
                          {documentos.length > 0 ? 'Ningún documento de la carpeta coincide.' : `No hay documentos vinculados a esta carpeta todavía.${puedeGestionar && abierta ? ' Usa «Agregar documentos» para buscarlos.' : ''}`}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {puedeGestionar && (
            <div className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-6 py-3">
              <Button type="button" variant="outline" onClick={() => setEditando(true)}>
                <Pencil aria-hidden />
                Editar carpeta
              </Button>
              <Button type="button" variant="outline" className="text-destructive hover:bg-destructive/5 hover:text-destructive" onClick={() => setEliminando(true)}>
                <Trash2 aria-hidden />
                Eliminar carpeta
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
      {agregando && <DialogoAgregarDocumentos carpeta={carpeta} datos={datos} alCerrar={() => setAgregando(false)} alAgregar={alCambiar} />}
      {editando && (
        <FormularioDeCarpeta
          carpeta={carpeta}
          alCerrar={() => setEditando(false)}
          alGuardar={() => {
            setEditando(false)
            alCambiar()
          }}
        />
      )}
      {eliminando && (
        <DialogoEliminarCarpeta
          carpeta={carpeta}
          documentos={documentos.length}
          alCerrar={() => setEliminando(false)}
          alEliminar={() => {
            alCambiar()
            alCerrar()
          }}
        />
      )}
    </>
  )
}

/** Pide confirmar antes de eliminar y muestra que el proceso está en marcha mientras se hace. */
function DialogoEliminarCarpeta({ carpeta, documentos, alCerrar, alEliminar }: { carpeta: Carpeta; documentos: number; alCerrar: () => void; alEliminar: () => void }) {
  const actor = useActor()
  const [eliminando, setEliminando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  async function eliminar() {
    setEliminando(true)
    setFallo(null)
    try {
      await servicios.carpetas.eliminar(carpeta.id, actor)
      toast.success(`Carpeta ${carpeta.codigo} eliminada.`)
      alEliminar()
    } catch (e) {
      setFallo(error(e, 'No se pudo eliminar la carpeta. Vuelve a intentarlo.'))
      setEliminando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => eliminando && e.preventDefault()} onEscapeKeyDown={(e) => eliminando && e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle>¿Seguro que quieres eliminar esta carpeta?</DialogTitle>
          <DialogDescription>
            <span className="font-mono font-semibold text-foreground">{carpeta.codigo}</span> · {carpeta.nombre}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {documentos > 0
            ? `Tiene ${documentos} ${documentos === 1 ? 'documento vinculado' : 'documentos vinculados'}: no se borran, solo quedan sin carpeta. `
            : 'No tiene documentos vinculados. '}
          Esta acción no se puede deshacer; queda anotada en el historial.
        </p>
        {fallo && (
          <p role="alert" className="text-sm text-destructive">
            {fallo}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={eliminando} onClick={alCerrar}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" disabled={eliminando} aria-busy={eliminando} onClick={() => void eliminar()}>
            {eliminando && <Loader2 className="animate-spin" aria-hidden />}
            {eliminando ? 'Eliminando carpeta…' : 'Sí, eliminar carpeta'}
          </Button>
        </DialogFooter>
        <span role="status" className="sr-only">
          {eliminando ? 'Eliminando la carpeta, espera un momento.' : ''}
        </span>
      </DialogContent>
    </Dialog>
  )
}

/** Los datos que no están dentro del documento, en palabras: tipo, gerencia, empresa, solicitud, caja y etapa. */
function useExtraDeDocumento(datos: DatosDeCarpetas): (d: Documento) => string {
  const { tiposDocumentales, gerencias, proveedores } = useDatosComunes()
  return (d) => {
    const solicitud = datos.solicitudes.find((s) => s.id === d.solicitudId)
    const tipo = tiposDocumentales.find((t) => t.id === d.tipoDocumentalId)
    const actual = cajaActualDe(d, datos.cajas)
    return [tipo?.nombre, tipo?.grupo, rutaGerencia(d.gerenciaId, gerencias), empresaDe(d, proveedores), solicitud?.codigoGenerico, actual?.caja.numero, actual?.contenedor, actual?.caja.ubicacion, etapaEnTexto(d, solicitud)].filter(Boolean).join(' ')
  }
}

const MAXIMO_VISIBLE = 50

function DialogoAgregarDocumentos({ carpeta, datos, alCerrar, alAgregar }: { carpeta: Carpeta; datos: DatosDeCarpetas; alCerrar: () => void; alAgregar: () => void }) {
  const actor = useActor()
  const [texto, setTexto] = useState('')
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set())
  const [guardando, setGuardando] = useState(false)
  const extraDe = useExtraDeDocumento(datos)
  const candidatos = candidatosParaCarpeta(datos.documentos, carpeta, texto, extraDe)
  const codigoDeCarpeta = (id: string | null | undefined) => datos.carpetas.find((c) => c.id === id)?.codigo
  const enOtra = datos.documentos.filter((d) => marcados.has(d.id) && d.carpetaId && d.carpetaId !== carpeta.id).length

  const alternar = (id: string) =>
    setMarcados((actual) => {
      const nuevo = new Set(actual)
      if (!nuevo.delete(id)) nuevo.add(id)
      return nuevo
    })

  async function agregar() {
    setGuardando(true)
    try {
      const cuantos = await servicios.carpetas.agregarDocumentos(carpeta.id, [...marcados], actor, { mover: true })
      toast.success(`${cuantos} ${cuantos === 1 ? 'documento agregado' : 'documentos agregados'} a ${carpeta.codigo}.`)
      alAgregar()
      alCerrar()
    } catch (e) {
      toast.error(error(e, 'No se pudieron agregar los documentos.'))
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="gap-2 border-b bg-muted/30 px-5 py-4 pr-12 text-left">
          <DialogTitle>Agregar documentos a {carpeta.codigo}</DialogTitle>
          <DialogDescription>Busca por cualquier dato del documento y marca los que pertenecen a este asunto.</DialogDescription>
          <Input autoFocus type="search" aria-label="Buscar documentos" placeholder="Buscar documentos…" className="h-10 bg-background" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </DialogHeader>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {candidatos.slice(0, MAXIMO_VISIBLE).map((d) => {
            const otra = codigoDeCarpeta(d.carpetaId)
            return (
              <li key={d.id}>
                <label className="flex cursor-pointer items-start gap-3 px-5 py-2.5 text-sm hover:bg-accent/40">
                  <input type="checkbox" className="mt-1 size-4 accent-[var(--primary)]" checked={marcados.has(d.id)} onChange={() => alternar(d.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-xs font-semibold">{d.codigoDocumento ?? d.codigoBarras}</span>
                    <span className="block">{d.titulo}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[d.numeroPedido && `Pedido ${d.numeroPedido}`, d.contratoMarco && `Contrato ${d.contratoMarco}`, d.formato === 'digital' ? 'Digital' : 'Físico'].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {otra && <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Ya está en {otra}</span>}
                </label>
              </li>
            )
          })}
          {candidatos.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted-foreground">Ningún documento coincide.</li>}
          {candidatos.length > MAXIMO_VISIBLE && <li className="px-5 py-2 text-center text-xs text-muted-foreground">Se muestran {MAXIMO_VISIBLE} de {candidatos.length}: escribe más para acotar.</li>}
        </ul>
        <DialogFooter className="items-center border-t px-5 py-3 sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {marcados.size === 0 ? 'Marca los documentos que quieras agregar.' : `${marcados.size} ${marcados.size === 1 ? 'marcado' : 'marcados'}`}
            {enOtra > 0 && <span className="block font-medium text-amber-800">{enOtra === 1 ? '1 pasará' : `${enOtra} pasarán`} de otra carpeta a esta: un documento va en una sola carpeta.</span>}
          </span>
          <span className="flex gap-2">
            <Button type="button" variant="outline" disabled={guardando} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="button" disabled={guardando || marcados.size === 0} onClick={() => void agregar()}>
              Agregar a la carpeta
            </Button>
          </span>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
