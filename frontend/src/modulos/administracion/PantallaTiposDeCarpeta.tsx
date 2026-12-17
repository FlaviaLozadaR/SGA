import { FolderOpen, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import type { TipoDeCarpeta } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { VistaDeConfiguracion } from './VistaDeConfiguracion'

const mensaje = (e: unknown, por: string) => (e instanceof Error ? e.message : por)

/** Configuración › Documentos › Carpetas de Proceso: los tipos de carpeta (plantillas) con su prefijo y cuántas carpetas tiene cada uno. */
export function PantallaTiposDeCarpeta() {
  const consulta = useConsulta(async () => {
    const [tipos, carpetas] = await Promise.all([listarTodo(servicios.tiposDeCarpeta), listarTodo(servicios.carpetas)])
    return { tipos, carpetas }
  }, 'config-tipos-de-carpeta')
  const [editando, setEditando] = useState<TipoDeCarpeta | 'nuevo' | null>(null)
  const [eliminando, setEliminando] = useState<TipoDeCarpeta | null>(null)

  return (
    <VistaDeConfiguracion titulo="Carpetas de Proceso" descripcion="Los tipos de carpeta que se pueden crear en «Carpetas»: su nombre y el prefijo de sus números de proceso.">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setEditando('nuevo')}>
          <Plus aria-hidden />
          Nuevo tipo de carpeta
        </Button>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ tipos, carpetas }) => (
          <section className="overflow-hidden rounded-xl border bg-card" aria-label="Tipos de carpeta">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5">Nombre del tipo</th>
                  <th scope="col" className="px-4 py-2.5">Prefijo</th>
                  <th scope="col" className="px-4 py-2.5">Carpetas creadas</th>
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
                    <td colSpan={4} className="px-4 py-10 text-center text-muted-foreground">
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

function FormularioDeTipo({ tipo, alCerrar, alGuardar }: { tipo?: TipoDeCarpeta; alCerrar: () => void; alGuardar: () => void }) {
  const actor = useActor()
  const [nombre, setNombre] = useState(tipo?.nombre ?? '')
  const [prefijo, setPrefijo] = useState(tipo?.prefijo ?? '')
  const [descripcion, setDescripcion] = useState(tipo?.descripcion ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const datos = { nombre, prefijo, descripcion }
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
      <DialogContent className="sm:max-w-lg">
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
