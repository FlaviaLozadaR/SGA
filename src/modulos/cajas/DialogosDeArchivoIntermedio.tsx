import { Loader2, Truck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { esOperativo, ETIQUETAS_ROL, problemasDelNumero, puedeEnCajas, type Actor, type Caja, type Id } from '@/modelo'
import { servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import type { Envio, Ubicado } from './seleccionDeCajas'

const LISTA = 'h-10 w-full rounded-md border bg-background px-3 text-sm'

interface Comun {
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/** Poner lo marcado en un cocido, de la misma caja o de otra de la gerencia. `actualId` es la caja donde está, si es una sola. */
export function DialogoMoverACaja({ ids, cajas, actualId, actor, alCerrar, alTerminar }: Comun & { ids: readonly Id[]; cajas: readonly Caja[]; actualId?: Id | undefined }) {
  // Empieza en la caja donde está: para cambiar solo de cocido basta con escribirlo.
  const [cajaId, setCajaId] = useState(() => (cajas.some((c) => c.id === actualId) ? actualId! : ''))
  const [cocido, setCocido] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const caja = cajas.find((c) => c.id === cajaId)
  const problema = problemasDelNumero(cocido, 'el cocido')[0]

  async function mover(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (!caja || problema || guardando) return
    setGuardando(true)
    try {
      await servicios.documentos.moverEnArchivoIntermedio(ids, { cajaId: caja.id, contenedor: cocido }, actor)
      toast.success(`${ids.length} ${ids.length === 1 ? 'documento puesto' : 'documentos puestos'} en la caja ${caja.numero}, en «${cocido.trim()}».`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudieron mover los documentos.')
      setGuardando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={mover} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Cambiar de caja o cocido</DialogTitle>
            <DialogDescription>
              {ids.length} {ids.length === 1 ? 'documento' : 'documentos'}. Deja la misma caja para cambiar solo de cocido, o elige otra de su gerencia.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="mover-caja">
              Caja <span className="text-destructive">*</span>
            </Label>
            <select id="mover-caja" className={`${LISTA} font-mono ${intentado && !caja ? 'border-destructive' : ''}`} value={cajaId} onChange={(e) => setCajaId(e.target.value)}>
              <option value="">{cajas.length === 0 ? 'No hay cajas de esta gerencia' : 'Elige la caja…'}</option>
              {cajas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero}
                  {c.ubicacion ? ` · ${c.ubicacion}` : ''}
                  {c.id === actualId ? ' (donde están ahora)' : ''}
                </option>
              ))}
            </select>
            {cajas.length === 0 && <p className="text-xs text-muted-foreground">El Supervisor la crea en el menú «Cajas».</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mover-cocido">
              Cocido <span className="text-destructive">*</span>
            </Label>
            <Input id="mover-cocido" value={cocido} onChange={(e) => setCocido(e.target.value)} maxLength={20} autoComplete="off" placeholder="Número de cocido" className="font-mono" />
            {intentado && problema && <p className="text-xs text-destructive">{problema}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardando}>
              {guardando && <Loader2 className="animate-spin" aria-hidden />}
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Enviar a Archivo Externo cajas, cocidos o documentos sueltos. Una caja completa viaja con su número y sus cocidos; lo demás entra
 * en otra caja de la gerencia (cada documento con su cocido), y en la caja donde estaba queda el espacio libre.
 */
export function DialogoEnviarAExterno({ envio, todos, cajas, actor, alCerrar, alTerminar }: Comun & { envio: Envio; todos: readonly Ubicado[]; cajas: readonly Caja[] }) {
  const { usuarios } = useDatosComunes()
  const equipo = usuarios.filter((u) => u.activo && u.roles.some(esOperativo))
  const puedePrecintar = puedeEnCajas('modificar', actor.rol)
  const [responsableId, setResponsableId] = useState('')
  const [cajaId, setCajaId] = useState('')
  const [precintos, setPrecintos] = useState<Record<string, { uno: string; dos: string }>>(() => Object.fromEntries(envio.cajas.map(({ caja }) => [caja.id, { uno: caja.precinto1 ?? '', dos: caja.precinto2 ?? '' }])))
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  // Para los cocidos sueltos: otra caja de su gerencia, que no sea una de donde salen.
  const origenes = new Set(envio.cocidos.map((c) => c.caja.id))
  const destinos = envio.cocidos.length > 0 ? cajas.filter((c) => c.estado !== 'cerrada' && !c.cierre && c.gerenciaId === envio.cocidos[0]!.caja.gerenciaId && !origenes.has(c.id)) : []
  const destino = destinos.find((c) => c.id === cajaId)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (responsableId === '' || (envio.cocidos.length > 0 && !destino) || enviando) return
    setEnviando(true)
    try {
      if (puedePrecintar) {
        for (const { caja } of envio.cajas) {
          const { uno, dos } = precintos[caja.id]!
          if (uno.trim() !== (caja.precinto1 ?? '') || dos.trim() !== (caja.precinto2 ?? '')) await servicios.cajas.actualizar(caja.id, { precinto1: uno.trim() || null, precinto2: dos.trim() || null }, actor)
        }
      }
      const idsDe = (filtro: (u: Ubicado) => boolean) => todos.filter(filtro).map((u) => u.documento.id)
      let enviados = 0
      const deCajas = idsDe((u) => envio.cajas.some((c) => c.caja.id === u.caja?.id))
      if (deCajas.length > 0) enviados += (await servicios.documentos.despacharAArchivoExterno(deCajas, { responsableId }, actor)).length
      // Solo lo marcado, aunque en su cocido queden otros documentos.
      const deCocidos = envio.cocidos.flatMap((c) => c.ids)
      if (deCocidos.length > 0) enviados += (await servicios.documentos.despacharAArchivoExterno(deCocidos, { cajaExterna: destino!.numero, responsableId }, actor)).length
      toast.success(`${enviados} ${enviados === 1 ? 'documento enviado' : 'documentos enviados'} a Archivo Externo.`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Archivo Externo.')
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={enviar} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>Enviar a Archivo Externo</DialogTitle>
            <DialogDescription>Salen de Archivo Intermedio y pasan a custodia externa.</DialogDescription>
          </DialogHeader>

          {envio.cajas.map(({ caja, documentos }) => (
            <fieldset key={caja.id} className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <legend className="sr-only">Caja {caja.numero}</legend>
              <p className="font-medium">
                Caja <span className="font-mono text-primary">{caja.numero}</span> completa · {documentos} {documentos === 1 ? 'documento' : 'documentos'}
              </p>
              {puedePrecintar && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {(['uno', 'dos'] as const).map((cual, i) => (
                    <Input
                      key={cual}
                      aria-label={`Precinto ${i + 1} de la caja ${caja.numero}`}
                      placeholder={`Precinto ${i + 1} (opcional)`}
                      maxLength={30}
                      className="h-9 bg-background font-mono text-xs"
                      value={precintos[caja.id]![cual]}
                      onChange={(e) => setPrecintos((actuales) => ({ ...actuales, [caja.id]: { ...actuales[caja.id]!, [cual]: e.target.value } }))}
                    />
                  ))}
                </div>
              )}
            </fieldset>
          ))}

          {envio.cocidos.length > 0 && (
            <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
              <ul>
                {envio.cocidos.map((c) => (
                  <li key={`${c.caja.id}:${c.cocido}`}>
                    <span className="font-mono font-medium">{c.cocido}</span> de la caja <span className="font-mono">{c.caja.numero}</span> ·{' '}
                    {c.ids.length === c.total ? `completo, ${c.total} ${c.total === 1 ? 'documento' : 'documentos'}` : `${c.ids.length} de ${c.total} documentos`}
                  </li>
                ))}
              </ul>
              <div className="space-y-1.5">
                <Label htmlFor="externo-caja">
                  Van en la caja <span className="text-destructive">*</span>
                </Label>
                <select id="externo-caja" className={`${LISTA} font-mono ${intentado && !destino ? 'border-destructive' : ''}`} value={cajaId} onChange={(e) => setCajaId(e.target.value)}>
                  <option value="">{destinos.length === 0 ? 'No hay otra caja de esta gerencia' : 'Elige la caja externa…'}</option>
                  {destinos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero}
                      {c.ubicacion ? ` · ${c.ubicacion}` : ''}
                    </option>
                  ))}
                </select>
                {destinos.length === 0 && <p className="text-xs text-muted-foreground">El Supervisor la crea en el menú «Cajas».</p>}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="externo-responsable">
              Responsable del traslado <span className="text-destructive">*</span>
            </Label>
            <select id="externo-responsable" className={`${LISTA} ${intentado && responsableId === '' ? 'border-destructive' : ''}`} value={responsableId} onChange={(e) => setResponsableId(e.target.value)}>
              <option value="">Elige quién hace el traslado…</option>
              {equipo.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} ({u.roles.filter(esOperativo).map((rol) => ETIQUETAS_ROL[rol]).join(', ')})
                </option>
              ))}
            </select>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              {enviando ? <Loader2 className="animate-spin" aria-hidden /> : <Truck aria-hidden />}
              {enviando ? 'Enviando…' : 'Confirmar envío'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
