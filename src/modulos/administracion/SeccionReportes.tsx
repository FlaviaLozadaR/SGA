import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Campo } from '@/components/comunes/Campo'
import { EsqueletoFilas } from '@/components/comunes/EsqueletoFilas'
import { MensajeError } from '@/components/comunes/MensajeError'
import { TablaDatos, type ColumnaTabla } from '@/components/comunes/TablaDatos'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useConsulta } from '@/hooks/useConsulta'
import type { Reporte } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { ordenarRoles, problemasDelReporte, resumenDeRoles } from './reportes'

const textoDeBusqueda = (r: Reporte) => [r.nombre, r.url, ...r.roles].join(' ')

export function SeccionReportes() {
  const { configuracion } = useDatosComunes()
  const consulta = useConsulta(() => listarTodo(servicios.reportes), 'admin:reportes')
  const [creando, setCreando] = useState(false)
  const [editando, setEditando] = useState<Reporte | null>(null)
  const [eliminando, setEliminando] = useState<Reporte | null>(null)

  const reportes = useMemo(() => consulta.datos ?? [], [consulta.datos])
  const terminar = (cerrar: () => void) => () => {
    cerrar()
    consulta.reintentar()
  }

  const columnas: ColumnaTabla<Reporte>[] = [
    { id: 'nombre', header: 'Nombre del reporte', accessorKey: 'nombre', cell: ({ row }) => <span className="font-medium">{row.original.nombre}</span> },
    { id: 'url', header: 'Dirección URL', accessorKey: 'url', cell: ({ row }) => <span className="break-all font-mono text-xs">{row.original.url}</span> },
    {
      id: 'roles',
      header: 'Roles',
      accessorFn: (r) => resumenDeRoles(r.roles),
      cell: ({ row }) => (
        <span className="flex flex-wrap gap-1">
          {row.original.roles.map((rol) => (
            <span key={rol} className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              {rol}
            </span>
          ))}
        </span>
      ),
    },
    {
      id: 'opciones',
      header: 'Opciones',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label={`Editar el reporte ${row.original.nombre}`} title="Editar reporte" onClick={() => setEditando(row.original)}>
            <Pencil aria-hidden />
          </Button>
          <Button size="icon" variant="ghost" aria-label={`Eliminar el reporte ${row.original.nombre}`} title="Eliminar reporte" onClick={() => setEliminando(row.original)}>
            <Trash2 aria-hidden />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <section className="space-y-4" aria-label="Administración de reportes">
      <div className="rounded-lg border border-dashed bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Datos de ejemplo.</strong> Los reportes de la lista son inventados. Los roles son los nombres que usa el SGA actual; su
        significado exacto está sin confirmar. Cada cambio queda en la bitácora.
      </div>

      <div className="flex justify-end">
        <Button onClick={() => setCreando(true)}>
          <Plus aria-hidden /> Agregar reporte
        </Button>
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<EsqueletoFilas filas={4} />} esVacio={() => false}>
        {() => (
          <div className="rounded-lg border bg-card p-3">
            <TablaDatos
              titulo="Reportes"
              datos={reportes}
              columnas={columnas}
              idFila={(r) => r.id}
              busqueda={{ etiqueta: 'Buscar', placeholder: 'Nombre, dirección o rol', textoDe: textoDeBusqueda }}
              unidad={{ singular: 'reporte', plural: 'reportes', ninguno: 'Ningún reporte' }}
              mensajeVacio="Todavía no hay reportes. Usa «Agregar reporte» para crear el primero."
              tamanoPagina={10}
            />
          </div>
        )}
      </EstadoBloque>

      {creando && <DialogoReporte reportes={reportes} roles={configuracion.rolesDeReporte} alCerrar={() => setCreando(false)} alTerminar={terminar(() => setCreando(false))} />}
      {editando && <DialogoReporte reporte={editando} reportes={reportes} roles={configuracion.rolesDeReporte} alCerrar={() => setEditando(null)} alTerminar={terminar(() => setEditando(null))} />}
      {eliminando && <DialogoEliminar reporte={eliminando} alCerrar={() => setEliminando(null)} alTerminar={terminar(() => setEliminando(null))} />}
    </section>
  )
}

interface PropsDialogo {
  alCerrar: () => void
  alTerminar: () => void
}

/** «Nuevo reporte» (o, con `reporte`, editarlo): nombre, dirección URL y los roles que lo pueden ver. */
function DialogoReporte({
  reporte,
  reportes,
  roles,
  alCerrar,
  alTerminar,
}: PropsDialogo & { reporte?: Reporte; reportes: readonly Reporte[]; roles: readonly string[] }) {
  const actor = useActor()
  const [nombre, setNombre] = useState(reporte?.nombre ?? '')
  const [url, setUrl] = useState(reporte?.url ?? '')
  const [marcados, setMarcados] = useState<string[]>(reporte?.roles ?? [])
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problemas = problemasDelReporte({ nombre, url, roles: marcados }, reportes, roles, reporte?.id)

  const cambiar = (rol: string, marcado: boolean) => setMarcados((actuales) => ordenarRoles(marcado ? [...actuales, rol] : actuales.filter((r) => r !== rol), roles))

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (Object.keys(problemas).length > 0) return
    setEnviando(true)
    setError(null)
    try {
      const datos = { nombre, url, roles: marcados }
      if (reporte) await servicios.reportes.actualizar(reporte.id, datos, actor)
      else await servicios.reportes.crear(datos, actor)
      toast.success(reporte ? `Reporte «${nombre.trim()}» actualizado.` : `Reporte «${nombre.trim()}» creado.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={(e) => void enviar(e)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{reporte ? 'Editar reporte' : 'Nuevo reporte'}</DialogTitle>
            <DialogDescription>Escribe el nombre y la dirección del reporte y marca los roles que lo pueden ver.</DialogDescription>
          </DialogHeader>
          <Campo etiqueta="Nombre del reporte" obligatorio error={intentado ? problemas.nombre : undefined}>
            {(c) => <Input {...c} autoComplete="off" maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} />}
          </Campo>
          <Campo etiqueta="Dirección URL del reporte" obligatorio ayuda="Una dirección completa (https://…) o una ruta del sistema que empiece con «/»." error={intentado ? problemas.url : undefined}>
            {(c) => <Textarea {...c} rows={3} value={url} onChange={(e) => setUrl(e.target.value)} />}
          </Campo>

          <fieldset className="space-y-2">
            <legend className="flex w-full items-center justify-between text-sm font-medium">
              <span>
                Roles <span className="text-destructive">*</span>
              </span>
              <span className="flex gap-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setMarcados([...roles])}>
                  Marcar todos
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setMarcados([])}>
                  Quitar todos
                </Button>
              </span>
            </legend>
            <div className="grid max-h-60 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
              {roles.map((rol) => (
                <label key={rol} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={marcados.includes(rol)} onCheckedChange={(v) => cambiar(rol, v === true)} aria-label={`Rol ${rol}`} />
                  {rol}
                </label>
              ))}
            </div>
            {intentado && problemas.roles && <p className="text-sm text-destructive">{problemas.roles}</p>}
          </fieldset>

          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoEliminar({ reporte, alCerrar, alTerminar }: PropsDialogo & { reporte: Reporte }) {
  const actor = useActor()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function eliminar() {
    setEnviando(true)
    setError(null)
    try {
      await servicios.reportes.eliminar(reporte.id, actor)
      toast.success(`Reporte «${reporte.nombre}» eliminado.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Eliminar el reporte «{reporte.nombre}»?</DialogTitle>
          <DialogDescription>Deja de estar disponible para sus roles. Esta acción no se puede deshacer.</DialogDescription>
        </DialogHeader>
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button variant="outline" onClick={alCerrar}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={enviando} onClick={() => void eliminar()}>
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
