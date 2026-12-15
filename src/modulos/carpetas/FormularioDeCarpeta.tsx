import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import type { Carpeta } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

const SELECT = 'h-10 w-full rounded-md border bg-background px-3 text-sm font-normal outline-none focus-visible:border-ring'

interface Props {
  /** Con una carpeta se edita; sin ella se crea una nueva. */
  carpeta?: Carpeta
  alCerrar: () => void
  alGuardar: (carpeta: Carpeta) => void
}

/** Crear una carpeta de proceso (también antes de que lleguen sus documentos) o corregir sus datos. */
export function FormularioDeCarpeta({ carpeta, alCerrar, alGuardar }: Props) {
  const actor = useActor()
  const tipos = useConsulta(() => listarTodo(servicios.tiposDeCarpeta), 'tipos-de-carpeta').datos ?? []
  const [elegido, setTipo] = useState<string | null>(carpeta?.tipo ?? null)
  const tipo = elegido ?? tipos[0]?.id ?? ''
  const [numeroProceso, setNumeroProceso] = useState(carpeta?.numeroProceso ?? '')
  const [nombre, setNombre] = useState(carpeta?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(carpeta?.descripcion ?? '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const prefijo = tipos.find((t) => t.id === tipo)?.prefijo ?? ''

  async function guardar(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      const datos = { tipo, numeroProceso, nombre, descripcion }
      const guardada = carpeta ? await servicios.carpetas.editar(carpeta.id, datos, actor) : await servicios.carpetas.crear(datos, actor)
      toast.success(carpeta ? `Carpeta ${guardada.codigo} actualizada.` : `Carpeta ${guardada.codigo} creada.`)
      alGuardar(guardada)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la carpeta.')
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={guardar} noValidate className="space-y-4">
          <DialogHeader className="text-left">
            <DialogTitle>{carpeta ? `Editar carpeta ${carpeta.codigo}` : 'Creación anticipada de carpeta de proceso'}</DialogTitle>
            <DialogDescription>{carpeta ? 'El código de la carpeta no cambia.' : 'Puedes crearla antes de que lleguen los documentos y agregarlos después.'}</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1 text-sm font-medium">
            Tipo de carpeta *
            <select className={SELECT} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre} ({t.prefijo})
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Número de proceso o referencia *
            <Input className="h-10 font-normal" placeholder={`Ej. ${prefijo}2026-040`} value={numeroProceso} onChange={(e) => setNumeroProceso(e.target.value)} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Nombre de la carpeta o asunto *
            <Input className="h-10 font-normal" placeholder="Ej. Licitación Mantenimiento Plantas Sur 2026" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Descripción u observaciones
            <Textarea className="font-normal" rows={3} placeholder="Alcance, objetivos o notas adicionales de la carpeta…" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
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
              {carpeta ? 'Guardar cambios' : 'Crear carpeta'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
