import { Loader2, Truck, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { esOperativo, ETIQUETAS_ROL, problemasDelNumero, type Actor, type Caja, type Id, puedeEnCajas } from '@/modelo'
import { rutaGerencia } from '@/lib/gerencias'
import { servicios } from '@/servicios'
import { DialogoCaja } from './DialogoCaja'
import { useDatosComunes } from '@/sesion/datos-comunes'
import type { Envio, Ubicado } from './seleccionDeCajas'

const LISTA = 'h-10 w-full rounded-md border bg-background px-3 text-sm'

interface Comun {
  actor: Actor
  alCerrar: () => void
  alTerminar: () => void
}

/** Poner lo marcado en un cosido, de la misma caja o de otra de la gerencia. `actualId` es la caja donde está, si es una sola. */
export function DialogoMoverACaja({ ids, cajas, actualId, actor, alCerrar, alTerminar }: Comun & { ids: readonly Id[]; cajas: readonly Caja[]; actualId?: Id | undefined }) {
  // Empieza en la caja donde está: para cambiar solo de cosido basta con escribirlo.
  const [cajaId, setCajaId] = useState(() => (cajas.some((c) => c.id === actualId) ? actualId! : ''))
  const [cocido, setCocido] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const caja = cajas.find((c) => c.id === cajaId)
  const problema = problemasDelNumero(cocido, 'el cosido')[0]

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
            <DialogTitle>Cambiar de caja o cosido</DialogTitle>
            <DialogDescription>
              {ids.length} {ids.length === 1 ? 'documento' : 'documentos'}. Deja la misma caja para cambiar solo de cosido, o elige otra de su gerencia.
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
            <Label htmlFor="mover-cosido">
              Cosido <span className="text-destructive">*</span>
            </Label>
            <Input id="mover-cosido" value={cocido} onChange={(e) => setCocido(e.target.value)} maxLength={20} autoComplete="off" placeholder="Número de cosido" className="font-mono" />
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
 * Enviar a Archivo Final cajas, cosidos o documentos sueltos, de una vez. El destino es una caja de Archivo Final de la misma
 * gerencia (se puede crear aquí mismo). Una caja completa también puede viajar con su propio número; en la caja de donde sale
 * algo queda el espacio libre.
 */
export function DialogoEnviarAExterno({ envio, todos, cajas, actor, alCerrar, alTerminar }: Comun & { envio: Envio; todos: readonly Ubicado[]; cajas: readonly Caja[] }) {
  const { usuarios, gerencias, configuracion } = useDatosComunes()
  const equipo = usuarios.filter((u) => u.activo && u.roles.some(esOperativo))
  const [responsableId, setResponsableId] = useState('')
  // La caja elegida para cada caja completa (vacío: viaja ella misma) y la de lo suelto.
  const [paraCompletas, setParaCompletas] = useState<Record<string, string>>({})
  const [cajaId, setCajaId] = useState('')
  // Las creadas desde esta ventana, que todavía no están en la lista que llegó.
  const [creadas, setCreadas] = useState<readonly Caja[]>([])
  const [creando, setCreando] = useState<{ gerenciaId: string; para: string } | null>(null)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const origenes = new Set([...envio.cocidos.map((c) => c.caja.id), ...envio.cajas.map((c) => c.caja.id)])
  const externasDe = (gerenciaId: string) => [...cajas, ...creadas].filter((c) => c.proceso === 'CE' && c.estado !== 'cerrada' && !c.cierre && c.gerenciaId === gerenciaId && !origenes.has(c.id))
  const gerenciaSuelta = envio.cocidos[0]?.caja.gerenciaId ?? ''
  const destinos = gerenciaSuelta ? externasDe(gerenciaSuelta) : []
  const destino = destinos.find((c) => c.id === cajaId)
  const total = envio.cajas.reduce((n, c) => n + c.documentos, 0) + envio.cocidos.reduce((n, c) => n + c.ids.length, 0)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (responsableId === '' || (envio.cocidos.length > 0 && !destino) || enviando) return
    setEnviando(true)
    try {
      const idsDe = (filtro: (u: Ubicado) => boolean) => todos.filter(filtro).map((u) => u.documento.id)
      let enviados = 0
      for (const { caja } of envio.cajas) {
        const ids = idsDe((u) => u.caja?.id === caja.id)
        const otra = externasDe(caja.gerenciaId).find((c) => c.id === paraCompletas[caja.id])
        if (ids.length > 0) enviados += (await servicios.documentos.despacharAArchivoExterno(ids, { ...(otra ? { cajaExterna: otra.numero } : {}), responsableId }, actor)).length
      }
      // Solo lo marcado, aunque en su cosido queden otros documentos.
      const deCocidos = envio.cocidos.flatMap((c) => c.ids)
      if (deCocidos.length > 0) enviados += (await servicios.documentos.despacharAArchivoExterno(deCocidos, { cajaExterna: destino!.numero, responsableId }, actor)).length
      toast.success(`${enviados} ${enviados === 1 ? 'documento enviado' : 'documentos enviados'} a Archivo Final.`)
      alTerminar()
      alCerrar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo enviar a Archivo Final.')
      setEnviando(false)
    }
  }

  const nueva = (gerenciaId: string, para: string) =>
    puedeEnCajas('crear', actor.rol, actor.esReemplazo) && (
      <Button type="button" variant="outline" className="h-9 shrink-0" onClick={() => setCreando({ gerenciaId, para })}>
        <Plus aria-hidden />
        Nueva caja de Archivo Final
      </Button>
    )
  const etiquetaDe = (c: Caja) => `${c.numero}${c.ubicacion ? ` · ${c.ubicacion}` : ''}`

  return (
    <>
      <Dialog open onOpenChange={(abierto) => !abierto && !enviando && !creando && alCerrar()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <form onSubmit={enviar} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Enviar a Archivo Final</DialogTitle>
              <DialogDescription>
                {total} {total === 1 ? 'documento sale' : 'documentos salen'} de Archivo Intermedio y pasan a custodia externa.
              </DialogDescription>
            </DialogHeader>

            {envio.cajas.map(({ caja, documentos }) => (
              <fieldset key={caja.id} className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
                <legend className="sr-only">Caja {caja.numero}</legend>
                <p className="font-medium">
                  Caja <span className="font-mono text-primary">{caja.numero}</span> completa · {documentos} {documentos === 1 ? 'documento' : 'documentos'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`Destino de la caja ${caja.numero}`} className={`${LISTA} min-w-0 flex-1 bg-background font-mono`} value={paraCompletas[caja.id] ?? ''} onChange={(e) => setParaCompletas((a) => ({ ...a, [caja.id]: e.target.value }))}>
                    <option value="">Viaja en esta misma caja</option>
                    {externasDe(caja.gerenciaId).map((c) => (
                      <option key={c.id} value={c.id}>
                        Pasa a la caja {etiquetaDe(c)}
                      </option>
                    ))}
                  </select>
                  {nueva(caja.gerenciaId, caja.id)}
                </div>
              </fieldset>
            ))}

            {envio.cocidos.length > 0 && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
                <ul className="max-h-32 overflow-y-auto">
                  {envio.cocidos.map((c) => (
                    <li key={`${c.caja.id}:${c.cocido}`}>
                      Cosido <span className="font-mono font-medium">{c.cocido}</span> de la caja <span className="font-mono">{c.caja.numero}</span> ·{' '}
                      {c.ids.length === c.total ? `completo, ${c.total} ${c.total === 1 ? 'documento' : 'documentos'}` : `${c.ids.length} de ${c.total} documentos`}
                    </li>
                  ))}
                </ul>
                <div className="space-y-1.5">
                  <Label htmlFor="externo-caja">
                    Van en la caja de Archivo Final de {rutaGerencia(gerenciaSuelta, gerencias)} <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <select id="externo-caja" className={`${LISTA} min-w-0 flex-1 bg-background font-mono ${intentado && !destino ? 'border-destructive' : ''}`} value={cajaId} onChange={(e) => setCajaId(e.target.value)}>
                      <option value="">{destinos.length === 0 ? 'Todavía no hay: crea una' : 'Elige la caja de Archivo Final…'}</option>
                      {destinos.map((c) => (
                        <option key={c.id} value={c.id}>
                          {etiquetaDe(c)}
                        </option>
                      ))}
                    </select>
                    {nueva(gerenciaSuelta, '')}
                  </div>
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
      {creando && (
        <DialogoCaja
          caja={null}
          archivoInicial="CE"
          gerenciaInicial={creando.gerenciaId}
          conDocumentos={false}
          actor={actor}
          hoy={configuracion.fechaReferencia}
          alCerrar={() => setCreando(null)}
          alTerminar={(creada) => {
            if (!creada) return
            setCreadas((a) => [...a, creada])
            // Queda elegida donde se pidió crearla, si es de esa gerencia y de Archivo Final.
            if (creada.proceso !== 'CE' || creada.gerenciaId !== creando.gerenciaId) return
            if (creando.para) setParaCompletas((a) => ({ ...a, [creando.para]: creada.id }))
            else setCajaId(creada.id)
          }}
        />
      )}
    </>
  )
}
