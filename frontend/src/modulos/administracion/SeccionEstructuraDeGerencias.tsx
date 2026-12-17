import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearEntero } from '@/lib/numeros'
import type { Gerencia } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { filasDeGerencias, motivoNoSePuedeEliminarLaGerencia, NIVEL_MAXIMO_DE_GERENCIA, problemaDeLaSigla, siglaCompleta, type UsoDeUnaGerencia } from '@/modelo/reglas/estructuraDeGerencias'

/** Configuración › Estructura de Gerencias: el árbol de siglas propietarias de documentación y cuánto tiene archivado cada una. */
export function SeccionEstructuraDeGerencias() {
  const consulta = useConsulta(async () => {
    const [gerencias, documentos, solicitudes, cajas, permisos, tipos] = await Promise.all([
      listarTodo(servicios.gerencias),
      listarTodo(servicios.documentos),
      listarTodo(servicios.solicitudes),
      listarTodo(servicios.cajas),
      listarTodo(servicios.permisos),
      listarTodo(servicios.tiposDocumentales),
    ])
    const uso: UsoDeUnaGerencia = { gerencias, documentos, solicitudes, cajas, permisos, tipos }
    return { gerencias, uso, filas: filasDeGerencias(gerencias, documentos) }
  }, 'admin:gerencias')
  const recargarComunes = useRecargarDatosComunes()
  const [agregando, setAgregando] = useState(false)
  const [editando, setEditando] = useState<Gerencia | null>(null)
  const [eliminando, setEliminando] = useState<Gerencia | null>(null)
  /** Las demás pantallas leen las gerencias de los datos comunes. */
  const alCambiar = () => {
    consulta.reintentar()
    recargarComunes()
  }
  const filas = consulta.datos?.filas ?? []
  const raiz = filas.find((f) => f.superior === null)?.sigla ?? ''

  return (
    <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
      {() => (
        <section className="overflow-hidden rounded-xl border bg-card" aria-label="Estructura de gerencias">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
            <div>
              <h2 className="font-semibold">Estructura de Gerencias Propietarias ({raiz})</h2>
              <p className="text-xs text-muted-foreground">Catálogo jerárquico de {filas.length} siglas organizacionales habilitadas como propietarias de documentación.</p>
            </div>
            <Button onClick={() => setAgregando(true)}>
              <Plus aria-hidden />
              Nueva Sigla / Gerencia
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-6 py-2.5">Sigla Oficial</th>
                  <th scope="col" className="px-6 py-2.5">Dependencia Superior</th>
                  <th scope="col" className="px-6 py-2.5">Nivel</th>
                  <th scope="col" className="px-6 py-2.5 text-right">Docs. Archivados</th>
                  <th scope="col" className="px-6 py-2.5 text-right">Opciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="px-6 py-2.5 font-mono text-xs font-semibold whitespace-nowrap text-primary">
                      <span style={{ paddingLeft: `${f.nivel * 16}px` }}>
                        {f.nivel > 0 && (
                          <span className="mr-1.5 text-muted-foreground" aria-hidden>
                            └
                          </span>
                        )}
                        {f.sigla}
                      </span>
                    </td>
                    <td className="px-6 py-2.5 font-mono text-xs whitespace-nowrap text-muted-foreground">{f.superior ?? 'Raíz Corporativa'}</td>
                    <td className="px-6 py-2.5 text-xs whitespace-nowrap text-muted-foreground">Nivel {f.nivel}</td>
                    <td className="px-6 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">{formatearEntero(f.archivados)}</td>
                    <td className="px-6 py-1.5 text-right whitespace-nowrap">
                      {(() => {
                        const gerencia = consulta.datos!.gerencias.find((g) => g.id === f.id)
                        if (!gerencia) return null
                        return (
                          <>
                            <Button type="button" size="icon" variant="ghost" title={f.superior === null ? 'La raíz no se edita' : 'Editar gerencia'} aria-label={`Editar la gerencia ${f.sigla}`} disabled={f.superior === null} onClick={() => setEditando(gerencia)}>
                              <Pencil aria-hidden />
                            </Button>
                            <Button type="button" size="icon" variant="ghost" title="Eliminar gerencia" aria-label={`Eliminar la gerencia ${f.sigla}`} disabled={f.superior === null} onClick={() => setEliminando(gerencia)}>
                              <Trash2 className={f.superior === null ? '' : 'text-destructive'} aria-hidden />
                            </Button>
                          </>
                        )
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editando && <DialogoEditarGerencia gerencia={editando} gerencias={consulta.datos!.gerencias} alCerrar={() => setEditando(null)} alTerminar={() => { setEditando(null); alCambiar() }} />}
          {eliminando && <DialogoEliminarGerencia gerencia={eliminando} gerencias={consulta.datos!.gerencias} motivo={motivoNoSePuedeEliminarLaGerencia(eliminando.id, consulta.datos!.uso)} alCerrar={() => setEliminando(null)} alTerminar={() => { setEliminando(null); alCambiar() }} />}
          {agregando && (
            <DialogoNuevaGerencia
              gerencias={consulta.datos!.gerencias}
              alCerrar={() => setAgregando(false)}
              alTerminar={() => {
                setAgregando(false)
                consulta.reintentar()
                // Las demás pantallas leen las gerencias de los datos comunes.
                recargarComunes()
              }}
            />
          )}
        </section>
      )}
    </EstadoBloque>
  )
}

function DialogoNuevaGerencia({ gerencias, alCerrar, alTerminar }: { gerencias: readonly Gerencia[]; alCerrar: () => void; alTerminar: () => void }) {
  const actor = useActor()
  const [padreId, setPadre] = useState('')
  const [sigla, setSigla] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = problemaDeLaSigla(sigla, padreId, gerencias)
  const superiores = gerencias
    .filter((g) => g.nivel < NIVEL_MAXIMO_DE_GERENCIA)
    .map((g) => ({ id: g.id, sigla: siglaCompleta(g.id, gerencias) }))
    .sort((a, b) => a.sigla.localeCompare(b.sigla, 'es'))

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.gerencias.crear({ padreId, sigla }, actor)
      toast.success(`Gerencia «${siglaCompleta(padreId, gerencias)}/${sigla.trim().toUpperCase()}» agregada.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && alCerrar()}>
      <DialogContent>
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nueva Sigla / Gerencia</DialogTitle>
            <DialogDescription>Queda disponible como propietaria de documentación.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="gerencia-superior">Dependencia Superior</Label>
            <select id="gerencia-superior" className="h-10 w-full rounded-md border bg-background px-3 font-mono text-sm" value={padreId} onChange={(e) => setPadre(e.target.value)}>
              <option value="">Elige la dependencia…</option>
              {superiores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sigla}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gerencia-sigla">Sigla</Label>
            <Input id="gerencia-sigla" maxLength={10} className="h-10 font-mono uppercase" placeholder="Ej. TIC" value={sigla} onChange={(e) => setSigla(e.target.value)} />
          </div>
          {intentado && problema && <p className="text-sm text-destructive">{problema}</p>}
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

function DialogoEditarGerencia({ gerencia, gerencias, alCerrar, alTerminar }: { gerencia: Gerencia; gerencias: readonly Gerencia[]; alCerrar: () => void; alTerminar: () => void }) {
  const actor = useActor()
  const esRaiz = gerencia.padreId === null
  const [sigla, setSigla] = useState(gerencia.codigo)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const problema = esRaiz ? null : problemaDeLaSigla(sigla, gerencia.padreId!, gerencias, gerencia.id)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await servicios.gerencias.editar(gerencia.id, { sigla }, actor)
      toast.success('Gerencia actualizada.')
      alTerminar()
    } catch (e) {
      setError(e)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent>
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Editar Sigla / Gerencia</DialogTitle>
            <DialogDescription>{siglaCompleta(gerencia.id, gerencias)}. Los documentos, usuarios y tipos que la usan siguen con ella.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Dependencia Superior</Label>
            <p className="flex h-10 items-center rounded-md border bg-muted/40 px-3 font-mono text-sm text-muted-foreground">{gerencia.padreId ? siglaCompleta(gerencia.padreId, gerencias) : 'Raíz Corporativa'}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gerencia-editar-sigla">Sigla</Label>
            <Input id="gerencia-editar-sigla" maxLength={10} disabled={esRaiz} className="h-10 font-mono uppercase" value={sigla} onChange={(e) => setSigla(e.target.value)} />
            {esRaiz && <p className="text-xs text-muted-foreground">La sigla de la raíz no se cambia.</p>}
          </div>
          {intentado && problema && <p className="text-sm text-destructive">{problema}</p>}
          {error != null && <MensajeError error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={enviando} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              Guardar cambios
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogoEliminarGerencia({ gerencia, gerencias, motivo, alCerrar, alTerminar }: { gerencia: Gerencia; gerencias: readonly Gerencia[]; motivo: string | null; alCerrar: () => void; alTerminar: () => void }) {
  const actor = useActor()
  const [eliminando, setEliminando] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function eliminar() {
    setEliminando(true)
    setError(null)
    try {
      await servicios.gerencias.eliminar(gerencia.id, actor)
      toast.success(`Gerencia «${siglaCompleta(gerencia.id, gerencias)}» eliminada.`)
      alTerminar()
    } catch (e) {
      setError(e)
      setEliminando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !eliminando && alCerrar()}>
      <DialogContent onInteractOutside={(e) => eliminando && e.preventDefault()} onEscapeKeyDown={(e) => eliminando && e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle>¿Seguro que quieres eliminar esta gerencia?</DialogTitle>
          <DialogDescription>
            <span className="font-mono font-semibold text-foreground">{siglaCompleta(gerencia.id, gerencias)}</span> · {gerencia.nombre}
          </DialogDescription>
        </DialogHeader>
        {motivo ? (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {motivo} Cámbialo o quítalo primero.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No tiene nada asociado. Queda anotado en el historial.</p>
        )}
        {error != null && <MensajeError error={error} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={eliminando} onClick={alCerrar}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" disabled={eliminando || motivo !== null} aria-busy={eliminando} onClick={() => void eliminar()}>
            {eliminando && <Loader2 className="animate-spin" aria-hidden />}
            {eliminando ? 'Eliminando…' : 'Sí, eliminar gerencia'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
