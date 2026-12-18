import { ArrowLeft, ArrowRight, Check, FolderOpen, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import type { TipoDeCarpeta, TipoAdministrado } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

const mensaje = (e: unknown, por: string) => (e instanceof Error ? e.message : por)

/** Configuración › Documentos › Carpetas de Proceso: los tipos de carpeta (plantillas) con su prefijo y cuántas carpetas tiene cada uno. */
export function PantallaTiposDeCarpeta() {
  const consulta = useConsulta(async () => {
    const [tipos, carpetas, documentales, documentos] = await Promise.all([listarTodo(servicios.tiposDeCarpeta), listarTodo(servicios.carpetas), listarTodo(servicios.tiposAdministrados), listarTodo(servicios.documentos)])
    return { tipos, carpetas, documentales, documentos }
  }, 'config-tipos-de-carpeta')
  const [editando, setEditando] = useState<TipoDeCarpeta | 'nuevo' | null>(null)
  const [eliminando, setEliminando] = useState<TipoDeCarpeta | null>(null)
  const datosDoc = consulta.datos?.documentales ?? []

  return (
    <VistaDeConfiguracion titulo="Carpetas de Proceso" descripcion="Los tipos de carpeta que se pueden crear en «Carpetas»: su nombre y el prefijo de sus números de proceso.">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setEditando('nuevo')}>
          <Plus aria-hidden />
          Nuevo tipo de carpeta
        </Button>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ tipos, carpetas, documentales }) => (
          <section className="overflow-hidden rounded-xl border bg-card" aria-label="Tipos de carpeta">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5">Nombre del tipo</th>
                  <th scope="col" className="px-4 py-2.5">Prefijo</th>
                  <th scope="col" className="px-4 py-2.5">Carpetas creadas</th>
                  <th scope="col" className="px-4 py-2.5">Tipos documentales permitidos</th>
                  <th scope="col" className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tipos.map((t) => {
                  const cuantas = carpetas.filter((c) => c.tipo === t.id).length
                  return (
                    <tr key={t.id}>
                      <td className="px-4 py-3">
                        <span className="block font-medium">{t.nombre}</span>
                        {t.descripcion && <span className="block text-xs text-muted-foreground">{t.descripcion}</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{t.prefijo}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                          <FolderOpen className="size-3.5" aria-hidden />
                          {cuantas} {cuantas === 1 ? 'carpeta' : 'carpetas'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-sm flex-wrap gap-1">
                          {t.tiposPermitidos.map((id) => (
                            <span key={id} className="rounded border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {nombreCorto(documentales.find((d) => d.id === id), id)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button type="button" variant="ghost" size="icon" title="Editar" aria-label={`Editar ${t.nombre}`} onClick={() => setEditando(t)}>
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar ${t.nombre}`} onClick={() => setEliminando(t)}>
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  )
                })}
                {tipos.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      Todavía no hay tipos de carpeta.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        )}
      </EstadoBloque>

      {editando && (
        <FormularioDeTipo
          documentales={datosDoc}
          enUso={editando === 'nuevo' ? [] : tiposEnUso(editando, consulta.datos?.carpetas ?? [], consulta.datos?.documentos ?? [])}
          tipo={editando === 'nuevo' ? undefined : editando}
          alCerrar={() => setEditando(null)}
          alGuardar={() => {
            setEditando(null)
            consulta.reintentar()
          }}
        />
      )}
      {eliminando && (
        <DialogoEliminarTipo
          tipo={eliminando}
          alCerrar={() => setEliminando(null)}
          alEliminar={() => {
            setEliminando(null)
            consulta.reintentar()
          }}
        />
      )}
    </VistaDeConfiguracion>
  )
}

function FormularioDeTipo({ tipo, documentales, enUso, alCerrar, alGuardar }: { tipo?: TipoDeCarpeta; documentales: TipoAdministrado[]; enUso: string[]; alCerrar: () => void; alGuardar: () => void }) {
  const actor = useActor()
  const [nombre, setNombre] = useState(tipo?.nombre ?? '')
  const [prefijo, setPrefijo] = useState(tipo?.prefijo ?? '')
  const [descripcion, setDescripcion] = useState(tipo?.descripcion ?? '')
  const [permitidos, setPermitidos] = useState<string[]>(tipo?.tiposPermitidos ?? [])
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const datos = { nombre, prefijo, descripcion, tiposPermitidos: permitidos }
      if (tipo) await servicios.tiposDeCarpeta.editar(tipo.id, datos, actor)
      else await servicios.tiposDeCarpeta.crear(datos, actor)
      toast.success(tipo ? 'Tipo de carpeta actualizado.' : 'Tipo de carpeta creado.')
      alGuardar()
    } catch (err) {
      setError(mensaje(err, 'No se pudo guardar el tipo de carpeta.'))
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-3xl">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader className="text-left">
            <DialogTitle>{tipo ? 'Editar tipo de carpeta' : 'Nuevo tipo de carpeta'}</DialogTitle>
            <DialogDescription>Es la plantilla con la que se crean las carpetas de proceso.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm font-medium">
            Nombre del tipo *
            <Input className="h-10 font-normal" placeholder="Ej. Proceso de Contratación" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Prefijo *
            <Input className="h-10 w-32 font-mono font-normal" placeholder="PC-" maxLength={5} value={prefijo} onChange={(e) => setPrefijo(e.target.value.toUpperCase())} />
            <span className="block text-xs font-normal text-muted-foreground">De una a cuatro letras y un guion. Va al inicio del número de proceso, por ejemplo PC-2026-035.</span>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Descripción
            <Textarea className="font-normal" rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </label>
          <SelectorDeTipos documentales={documentales} permitidos={permitidos} alCambiar={setPermitidos} bloqueados={enUso} />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={guardando} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {tipo ? 'Guardar cambios' : 'Crear tipo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Los tipos documentales que ya tienen documentos metidos en alguna carpeta de este tipo de carpeta. */
const tiposEnUso = (tipo: TipoDeCarpeta, carpetas: { id: string; tipo: string }[], documentos: { carpetaId?: string | null; tipoDocumentalId: string }[]) => {
  const ids = new Set(carpetas.filter((c) => c.tipo === tipo.id).map((c) => c.id))
  return tipo.tiposPermitidos.filter((t) => documentos.some((d) => d.tipoDocumentalId === t && d.carpetaId && ids.has(d.carpetaId)))
}

const nombreCorto = (t: TipoAdministrado | undefined, id: string) => (t?.nombre ?? id).split(' › ').pop() ?? id

/** Dos listas: los tipos documentales disponibles y los permitidos en este tipo de carpeta. */
function SelectorDeTipos({ documentales, permitidos, alCambiar, bloqueados }: { documentales: TipoAdministrado[]; permitidos: string[]; alCambiar: (ids: string[]) => void; bloqueados: string[] }) {
  const [buscaDisp, setBuscaDisp] = useState('')
  const [buscaPerm, setBuscaPerm] = useState('')
  const coincide = (t: TipoAdministrado, q: string) => nombreCorto(t, t.id).toLowerCase().includes(q.trim().toLowerCase())
  const disponibles = documentales.filter((t) => !permitidos.includes(t.id) && coincide(t, buscaDisp))
  const elegidos = permitidos.map((id) => documentales.find((t) => t.id === id)).filter((t): t is TipoAdministrado => !!t && coincide(t, buscaPerm))
  const quitables = permitidos.filter((id) => !bloqueados.includes(id))
  const caja = 'flex h-64 flex-col rounded-xl border bg-white'
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-medium">Tipos documentales permitidos *</p>
        <span className="text-xs text-muted-foreground">{permitidos.length} seleccionados</span>
      </div>
      {bloqueados.length > 0 && <p className="text-xs text-amber-700">Los que dicen «En uso» ya tienen documentos en carpetas de este tipo y no se pueden quitar. Los demás sí.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={caja}>
          <div className="flex items-center justify-between px-3 pt-2 text-sm font-medium">
            Disponibles ({documentales.length - permitidos.length})
            <button type="button" className="text-xs font-medium text-primary" onClick={() => alCambiar([...permitidos, ...documentales.filter((t) => !permitidos.includes(t.id)).map((t) => t.id)])}>
              Pasar todos <ArrowRight className="inline size-3" aria-hidden />
            </button>
          </div>
          <label className="relative m-2 block">
            <Search className="absolute top-2.5 left-2 size-3.5 text-muted-foreground" aria-hidden />
            <Input className="h-8 pl-7 text-xs" placeholder="Buscar disponibles..." value={buscaDisp} onChange={(e) => setBuscaDisp(e.target.value)} />
          </label>
          <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
            {disponibles.map((t) => (
              <li key={t.id}>
                <button type="button" className="group flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors outline-none hover:border-primary hover:bg-primary/5 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 active:bg-primary/10" onClick={() => alCambiar([...permitidos, t.id])}>
                  {nombreCorto(t, t.id)}
                  <span className="flex size-6 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-white group-focus-visible:bg-primary group-focus-visible:text-white">
                    <ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className={caja}>
          <div className="flex items-center justify-between px-3 pt-2 text-sm font-medium">
            <span className="flex items-center gap-1"><Check className="size-3.5 text-primary" aria-hidden /> Permitidos ({permitidos.length})</span>
            {quitables.length > 0 && (
              <button type="button" className="text-xs font-medium text-destructive" onClick={() => alCambiar(permitidos.filter((id) => bloqueados.includes(id)))}>
                Quitar todos
              </button>
            )}
          </div>
          <label className="relative m-2 block">
            <Search className="absolute top-2.5 left-2 size-3.5 text-muted-foreground" aria-hidden />
            <Input className="h-8 pl-7 text-xs" placeholder="Buscar permitidos..." value={buscaPerm} onChange={(e) => setBuscaPerm(e.target.value)} />
          </label>
          <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
            {elegidos.map((t) => {
              const fijo = bloqueados.includes(t.id)
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    disabled={fijo}
                    title={fijo ? 'Ya hay documentos de este tipo en carpetas de este tipo de carpeta: no se puede quitar.' : undefined}
                    className="group flex w-full items-center gap-2 rounded-lg border border-transparent bg-primary/10 px-3 py-2 text-left text-sm font-medium text-primary transition-colors outline-none enabled:hover:border-primary enabled:hover:bg-primary/15 enabled:focus-visible:border-primary enabled:focus-visible:ring-2 enabled:focus-visible:ring-primary/30 disabled:opacity-70"
                    onClick={() => alCambiar(permitidos.filter((id) => id !== t.id))}
                  >
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary text-white">
                      <ArrowLeft className="size-3.5" aria-hidden />
                    </span>
                    <span className="flex-1">{nombreCorto(t, t.id)}</span>
                    {fijo && <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">En uso</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}

function DialogoEliminarTipo({ tipo, alCerrar, alEliminar }: { tipo: TipoDeCarpeta; alCerrar: () => void; alEliminar: () => void }) {
  const actor = useActor()
  const [eliminando, setEliminando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  async function eliminar() {
    setEliminando(true)
    setFallo(null)
    try {
      await servicios.tiposDeCarpeta.eliminar(tipo.id, actor)
      toast.success(`Tipo «${tipo.nombre}» eliminado.`)
      alEliminar()
    } catch (e) {
      setFallo(mensaje(e, 'No se pudo eliminar el tipo de carpeta.'))
      setEliminando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => eliminando && e.preventDefault()} onEscapeKeyDown={(e) => eliminando && e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle>¿Seguro que quieres eliminar este tipo de carpeta?</DialogTitle>
          <DialogDescription>
            <span className="font-mono font-semibold text-foreground">{tipo.prefijo}</span> {tipo.nombre}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">Solo se puede eliminar si ninguna carpeta lo usa. Queda anotado en el historial.</p>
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
            {eliminando ? 'Eliminando…' : 'Sí, eliminar tipo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
