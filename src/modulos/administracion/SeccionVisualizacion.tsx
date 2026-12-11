import { Pencil, Search } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConsulta } from '@/hooks/useConsulta'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_ROL, type Gerencia, type Id, type Permiso, type UsuarioAdministrado } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'
import { gerenciasDe, GERENCIAS_SOLO_DE_RRHH, puedeAgregarLaGerencia } from '@/modelo/reglas/usuarios'
import { alcanceDeAdicional, gerenciasAdicionales, veTodo } from '@/modelo/reglas/visualizacion'

const MUESTRA = 4

/** Su visión está limitada si alguno de sus roles lo está. */
const limitada = (u: UsuarioAdministrado) => [u.rol, ...u.otrosRoles].some((rol) => !veTodo(rol))

/** Configuración › Permisos de visualización: qué gerencias, además de la suya, puede consultar cada persona. */
export function SeccionVisualizacion() {
  const actor = useActor()
  const [texto, setTexto] = useState('')
  const [editando, setEditando] = useState<UsuarioAdministrado | null>(null)
  const consulta = useConsulta(async () => {
    const [usuarios, gerencias, permisos] = await Promise.all([listarTodo(servicios.usuariosAdministrados), listarTodo(servicios.gerencias), listarTodo(servicios.permisos)])
    return { usuarios, gerencias, permisos }
  }, 'admin:visualizacion')

  const usuarios = consulta.datos?.usuarios ?? []
  const gerencias = consulta.datos?.gerencias ?? []
  const permisos: Permiso[] = consulta.datos?.permisos ?? []
  const filasDe = (id: Id) => permisos.filter((p) => p.usuarioId === id)
  const buscado = normalizarTexto(texto)
  // Primero a quienes sí se les puede configurar.
  const visibles = usuarios
    .filter((u) => buscado === '' || normalizarTexto(`${u.nombre} ${u.llave} ${ETIQUETAS_ROL[u.rol]} ${u.gerenciaPrincipalId ? rutaGerencia(u.gerenciaPrincipalId, gerencias) : ''}`).includes(buscado))
    .sort((a, b) => Number(limitada(b)) - Number(limitada(a)) || a.nombre.localeCompare(b.nombre, 'es'))
  const paginas = usePaginas(visibles, buscado)

  return (
    <section className="space-y-4" aria-label="Permisos de visualización">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Buscar colaborador" placeholder="Buscar por nombre, llave, rol o gerencia" className="pl-8" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>
      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />} esVacio={() => false}>
        {() => (
          <div className="overflow-hidden rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Colaborador</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Gerencia principal</TableHead>
                  <TableHead>Gerencias adicionales permitidas</TableHead>
                  <TableHead className="text-right">Editar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginas.filas.map((u) => {
                  const adicionales = gerenciasAdicionales(filasDe(u.id)).map((id) => rutaGerencia(id, gerencias))
                  return (
                    <TableRow key={u.id}>
                      <TableCell>
                        <span className="block font-medium">{u.nombre}</span>
                        <span className="block text-xs text-muted-foreground">
                          {u.llave}
                          {!u.activo && ' · Inactivo'}
                        </span>
                      </TableCell>
                      <TableCell>{ETIQUETAS_ROL[u.rol]}</TableCell>
                      <TableCell className="text-[13px] font-medium">{u.gerenciaPrincipalId ? rutaGerencia(u.gerenciaPrincipalId, gerencias) : '—'}</TableCell>
                      <TableCell className="whitespace-normal">
                        {!limitada(u) ? (
                          <span className="text-sm font-medium text-primary">Ve todo</span>
                        ) : adicionales.length === 0 ? (
                          <span className="text-sm text-muted-foreground italic">Ninguna gerencia adicional</span>
                        ) : (
                          <span className="flex flex-wrap gap-1" title={adicionales.join(', ')}>
                            {adicionales.slice(0, MUESTRA).map((ruta) => (
                              <span key={ruta} className="rounded-md border bg-muted/40 px-1.5 py-0.5 text-xs font-medium">
                                {ruta}
                              </span>
                            ))}
                            {adicionales.length > MUESTRA && <span className="text-xs text-muted-foreground">+{adicionales.length - MUESTRA}</span>}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {limitada(u) && (
                          <Button size="icon" variant="ghost" aria-label={`Editar permisos de visualización de ${u.nombre}`} title="Editar permisos" onClick={() => setEditando(u)}>
                            <Pencil aria-hidden />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
                {visibles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      Nadie coincide con la búsqueda.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Paginacion {...paginas} />
          </div>
        )}
      </EstadoBloque>
      {editando && (
        <DialogoVisualizacion
          usuario={editando}
          gerencias={gerencias}
          actuales={gerenciasAdicionales(filasDe(editando.id))}
          misGerencias={gerenciasDe(actor.usuarioId, permisos)}
          alCerrar={() => setEditando(null)}
          alGuardar={() => {
            setEditando(null)
            consulta.reintentar()
          }}
        />
      )}
    </section>
  )
}

function DialogoVisualizacion({ usuario, gerencias, actuales, misGerencias, alCerrar, alGuardar }: {
  usuario: UsuarioAdministrado
  gerencias: readonly Gerencia[]
  actuales: readonly Id[]
  misGerencias: readonly Id[]
  alCerrar: () => void
  alGuardar: () => void
}) {
  const actor = useActor()
  const [marcadas, setMarcadas] = useState<ReadonlySet<Id>>(() => new Set(actuales))
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const principal = usuario.gerenciaPrincipalId
  const deLaPrincipal = principal ? idsConSubareas(principal, gerencias) : new Set<Id>()
  const rutas = gerencias.map((g) => ({ id: g.id, ruta: rutaGerencia(g.id, gerencias), nombre: g.nombre })).sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'))
  const alcances = [...marcadas].map((id) => ({ id, alcance: alcanceDeAdicional(id, gerencias) }))
  /** La gerencia marcada que ya incluye a esta, si la hay. */
  const incluidaEn = (id: Id) => alcances.find((a) => a.id !== id && a.alcance.has(id))?.id ?? null
  const bloqueada = (id: Id) => !actuales.includes(id) && !puedeAgregarLaGerencia(id, misGerencias)
  const buscado = normalizarTexto(texto)
  const lista = rutas.filter((g) => buscado === '' || normalizarTexto(`${g.ruta} ${g.nombre}`).includes(buscado))

  // Con las gerencias de más arriba alcanza para verlas todas; las restringidas se marcan aparte.
  const todas = [...gerencias.filter((g) => !g.padreId).map((g) => g.id), ...GERENCIAS_SOLO_DE_RRHH].filter((id) => !deLaPrincipal.has(id) && !bloqueada(id) && gerencias.some((g) => g.id === id))
  const estanTodas = todas.length > 0 && todas.every((id) => marcadas.has(id))

  const marcar = (id: Id, valor: boolean) => {
    const siguiente = new Set(marcadas)
    if (valor) siguiente.add(id)
    else siguiente.delete(id)
    setMarcadas(siguiente)
  }

  async function guardar() {
    setEnviando(true)
    setError(null)
    try {
      await servicios.usuariosAdministrados.cambiarVisualizacion(usuario.id, [...marcadas], actor)
      toast.success(`Permisos de ${usuario.nombre} guardados.`)
      alGuardar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Permisos de visualización</DialogTitle>
          <DialogDescription>
            {usuario.nombre} ({principal ? rutaGerencia(principal, gerencias) : 'sin gerencia principal'})
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">Gerencias adicionales permitidas:</span>
          <button type="button" disabled={todas.length === 0} className="font-semibold text-primary hover:underline disabled:opacity-40" onClick={() => setMarcadas(estanTodas ? new Set() : new Set([...marcadas, ...todas]))}>
            {estanTodas ? 'Quitar todas' : 'Seleccionar todas'}
          </button>
        </div>
        <Input type="search" aria-label="Buscar gerencia" placeholder="Buscar gerencia" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <ul className="max-h-[40vh] overflow-y-auto rounded-lg border bg-muted/20 p-2">
          {lista.map((g) => {
            const propia = deLaPrincipal.has(g.id)
            const por = propia ? null : incluidaEn(g.id)
            const restringida = !propia && por === null && bloqueada(g.id)
            const nota = g.id === principal ? 'Principal' : propia ? 'Incluida en la principal' : por ? `Incluida en ${rutaGerencia(por, gerencias)}` : restringida ? 'Solo admin. de RR. HH.' : null
            return (
              <li key={g.id}>
                <label className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm ${propia ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60'}`}>
                  <Checkbox aria-label={g.ruta} checked={propia || por !== null || marcadas.has(g.id)} disabled={enviando || propia || por !== null || restringida} onCheckedChange={(v) => marcar(g.id, v === true)} />
                  <span className="font-medium" title={g.nombre}>
                    {g.ruta}
                  </span>
                  {nota && <span className="ml-auto text-xs text-muted-foreground">{nota}</span>}
                </label>
              </li>
            )
          })}
          {lista.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No hay gerencias con ese nombre.</li>}
        </ul>
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void guardar()} disabled={enviando}>
            Guardar cambios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
