import { Plus } from 'lucide-react'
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
import { filasDeGerencias, NIVEL_MAXIMO_DE_GERENCIA, problemaDeLaSigla, siglaCompleta } from '@/modelo/reglas/estructuraDeGerencias'

/** Configuración › Estructura de Gerencias: el árbol de siglas propietarias de documentación y cuánto tiene archivado cada una. */
export function SeccionEstructuraDeGerencias() {
  const consulta = useConsulta(async () => {
    const [gerencias, documentos] = await Promise.all([listarTodo(servicios.gerencias), listarTodo(servicios.documentos)])
    return { gerencias, filas: filasDeGerencias(gerencias, documentos) }
  }, 'admin:gerencias')
  const recargarComunes = useRecargarDatosComunes()
  const [agregando, setAgregando] = useState(false)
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
  const [nombre, setNombre] = useState('')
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
      await servicios.gerencias.crear({ padreId, sigla, nombre }, actor)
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
          <div className="space-y-1.5">
            <Label htmlFor="gerencia-nombre">Nombre (opcional)</Label>
            <Input id="gerencia-nombre" maxLength={80} className="h-10" value={nombre} onChange={(e) => setNombre(e.target.value)} />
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
