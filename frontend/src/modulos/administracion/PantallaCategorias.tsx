import { FileText, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import { normalizarTexto } from '@/lib/texto'
import { siglaDelTipo } from '@/lib/tiposDocumentales'
import type { CategoriaDocumental, Gerencia, TipoDocumental } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

const mensaje = (e: unknown, por: string) => (e instanceof Error ? e.message : por)
const nombreDelTipo = (t: TipoDocumental) => t.subtipo ?? t.nombre
const categoriaDe = (t: TipoDocumental) => t.grupo ?? t.nombre
const cantidadDeCampos = (t: TipoDocumental) => t.camposBase.length + t.campos.length

/**
 * Configuración › Documentos › Categorías: las categorías documentales con su descripción, la sigla de los códigos DOC-AAA-0000
 * y los tipos que agrupan. El administrador las crea, edita y elimina (solo si ningún tipo las usa). A qué categoría
 * pertenece cada tipo se ve aquí, en «Tipos asociados».
 */
export function PantallaCategorias() {
  const consulta = useConsulta(async () => {
    const [categorias, tipos, gerencias] = await Promise.all([listarTodo(servicios.categorias), listarTodo(servicios.tiposDocumentales), listarTodo(servicios.gerencias)])
    return { categorias, tipos, gerencias }
  }, 'config-categorias')
  const [texto, setTexto] = useState('')
  const [editando, setEditando] = useState<CategoriaDocumental | 'nueva' | null>(null)
  const [eliminando, setEliminando] = useState<CategoriaDocumental | null>(null)
  const [viendo, setViendo] = useState<CategoriaDocumental | null>(null)
  const [tiposDeLaEliminada, setTiposDeLaEliminada] = useState(0)

  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean)
  const recargar = () => consulta.reintentar()

  return (
    <VistaDeConfiguracion titulo="Categorías" descripcion="Las categorías agrupan los tipos documentales corporativos. Solo el administrador puede cambiarlas.">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Buscar categorías" placeholder="Buscar categoría por nombre o descripción…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <Button type="button" onClick={() => setEditando('nueva')}>
          <Plus aria-hidden />
          Nueva categoría documental
        </Button>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ categorias, tipos, gerencias }) => {
          const tiposDe = (c: CategoriaDocumental) => tipos.filter((t) => normalizarTexto(categoriaDe(t)) === normalizarTexto(c.nombre))
          const visibles = categorias.filter((c) => {
            const indice = normalizarTexto([c.nombre, c.descripcion].join(' '))
            return palabras.every((p) => indice.includes(p))
          })
          return (
            <>
              <section className="overflow-hidden rounded-xl border bg-card" aria-label="Categorías documentales">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                      <th scope="col" className="px-4 py-2.5">Nombre de categoría</th>
                      <th scope="col" className="px-4 py-2.5">Descripción</th>
                      <th scope="col" className="px-4 py-2.5">Tipos asociados</th>
                      <th scope="col" className="px-4 py-2.5 text-right">Opciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {visibles.map((c) => {
                      const suyos = tiposDe(c)
                      const sigla = siglaDelTipo({ nombre: c.nombre, grupo: c.nombre })
                      return (
                        <tr key={c.id} className="align-middle">
                          <td className="px-4 py-3 font-medium">
                            {c.nombre} <span className="ml-1 rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted-foreground">{sigla}</span>
                          </td>
                          <td className="max-w-md px-4 py-3 text-muted-foreground">
                            <span className="line-clamp-2" title={c.descripcion}>{c.descripcion || '—'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-primary/15"
                              onClick={() => setViendo(c)}
                              aria-label={`Ver los tipos de ${c.nombre}`}
                            >
                              <FileText className="size-3.5" aria-hidden />
                              {suyos.length} {suyos.length === 1 ? 'tipo' : 'tipos'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Button type="button" variant="ghost" size="icon" title="Editar" aria-label={`Editar ${c.nombre}`} onClick={() => setEditando(c)}>
                              <Pencil className="size-4" aria-hidden />
                            </Button>
                            <Button type="button" variant="ghost" size="icon" title="Eliminar" aria-label={`Eliminar ${c.nombre}`} onClick={() => {
                                setTiposDeLaEliminada(suyos.length)
                                setEliminando(c)
                              }}>
                              <Trash2 className="size-4" aria-hidden />
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                    {visibles.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">
                          Ninguna categoría coincide.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </section>
              {viendo && <TiposDeLaCategoria categoria={viendo} tipos={tiposDe(viendo)} gerencias={gerencias} alCerrar={() => setViendo(null)} />}
            </>
          )
        }}
      </EstadoBloque>

      {editando && (
        <FormularioDeCategoria
          categoria={editando === 'nueva' ? undefined : editando}
          alCerrar={() => setEditando(null)}
          alGuardar={() => {
            setEditando(null)
            recargar()
          }}
        />
      )}
      {eliminando && (
        <DialogoEliminar
          categoria={eliminando}
          cuantosTipos={tiposDeLaEliminada}
          alCerrar={() => setEliminando(null)}
          alEliminar={() => {
            setEliminando(null)
            recargar()
          }}
        />
      )}
    </VistaDeConfiguracion>
  )
}

function TiposDeLaCategoria({ categoria, tipos, gerencias, alCerrar }: { categoria: CategoriaDocumental; tipos: TipoDocumental[]; gerencias: Gerencia[]; alCerrar: () => void }) {
  const codigos = (t: TipoDocumental) => t.gerenciaIds.map((g) => gerencias.find((x) => x.id === g)?.codigo ?? g).join(', ')
  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>Tipos documentales asociados</DialogTitle>
          <DialogDescription>
            Categoría: <span className="font-semibold text-foreground">{categoria.nombre}</span>
          </DialogDescription>
        </DialogHeader>
        {tipos.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Esta categoría todavía no tiene tipos documentales.</p>
        ) : (
          <ul className="max-h-[50vh] divide-y overflow-y-auto rounded-lg border">
            {tipos.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block text-sm font-medium">{nombreDelTipo(t)}</span>
                  {codigos(t) && <span className="block font-mono text-xs text-muted-foreground">Gerencia responsable: {codigos(t)}</span>}
                </span>
                <span className="shrink-0 rounded bg-primary/10 px-2 py-0.5 font-mono text-xs text-primary">{cantidadDeCampos(t)} campos</span>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button type="button" onClick={alCerrar}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FormularioDeCategoria({ categoria, alCerrar, alGuardar }: { categoria?: CategoriaDocumental; alCerrar: () => void; alGuardar: () => void }) {
  const actor = useActor()
  const [nombre, setNombre] = useState(categoria?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(categoria?.descripcion ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const renombra = useMemo(() => categoria !== undefined && nombre.trim() !== categoria.nombre, [categoria, nombre])

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      if (categoria) await servicios.categorias.editar(categoria.id, { nombre, descripcion }, actor)
      else await servicios.categorias.crear({ nombre, descripcion }, actor)
      toast.success(categoria ? 'Categoría actualizada.' : 'Categoría creada.')
      alGuardar()
    } catch (err) {
      setError(mensaje(err, 'No se pudo guardar la categoría.'))
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader className="text-left">
            <DialogTitle>{categoria ? 'Editar categoría documental' : 'Nueva categoría documental'}</DialogTitle>
            <DialogDescription>Agrupa tipos documentales parecidos.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm font-medium">
            Nombre de la categoría *
            <Input className="h-10 font-normal" placeholder="Ej. Proceso de Contratación" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            {renombra && <span className="block text-xs font-normal text-muted-foreground">Los tipos de esta categoría pasarán a llamarse con el nombre nuevo. Los documentos ya creados no cambian.</span>}
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Descripción *
            <Textarea className="font-normal" rows={3} placeholder="Defina el alcance y propósito de esta categoría…" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </label>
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
              {categoria ? 'Guardar cambios' : 'Guardar categoría'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoEliminar({ categoria, cuantosTipos, alCerrar, alEliminar }: { categoria: CategoriaDocumental; cuantosTipos: number; alCerrar: () => void; alEliminar: () => void }) {
  const actor = useActor()
  const [eliminando, setEliminando] = useState(false)
  const [fallo, setFallo] = useState<string | null>(null)

  async function eliminar() {
    setEliminando(true)
    setFallo(null)
    try {
      await servicios.categorias.eliminar(categoria.id, actor)
      toast.success(`Categoría «${categoria.nombre}» eliminada.`)
      alEliminar()
    } catch (e) {
      setFallo(mensaje(e, 'No se pudo eliminar la categoría.'))
      setEliminando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => eliminando && e.preventDefault()} onEscapeKeyDown={(e) => eliminando && e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle>¿Seguro que quieres eliminar esta categoría?</DialogTitle>
          <DialogDescription>{categoria.nombre}</DialogDescription>
        </DialogHeader>
        {cuantosTipos > 0 ? (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            No se puede eliminar: tiene {cuantosTipos} {cuantosTipos === 1 ? 'tipo asociado' : 'tipos asociados'}. Elimínalos primero en Tipos Documentales.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Solo se puede eliminar si ningún tipo documental la usa. Queda anotado en el historial.</p>
        )}
        {fallo && (
          <p role="alert" className="text-sm text-destructive">
            {fallo}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={eliminando} onClick={alCerrar}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" disabled={eliminando || cuantosTipos > 0} aria-busy={eliminando} onClick={() => void eliminar()}>
            {eliminando && <Loader2 className="animate-spin" aria-hidden />}
            {eliminando ? 'Eliminando…' : 'Sí, eliminar categoría'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
