import { ArrowRight, FileText, Send, User, UserCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useConsulta } from '@/hooks/useConsulta'
import { esOperativo, ETIQUETAS_PROCESO_DE_CAJA, ETIQUETAS_ROL, type Documento, type EtapaDeEnvio, type Solicitud } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { listarCocidos } from '../cajas/cocidos'
import { QuienesAtendieron } from './QuienesAtendieron'
import { SelectoresDeCaja, ultimaCajaAnotada } from './SelectoresDeCaja'

/** Las etapas desde las que se puede enviar, y a dónde. */
export const ENVIOS: Partial<Record<EtapaDeEnvio, { destino: string; pestana: 'calidad' | 'digitalizacion' | 'archivo' }>> = {
  en_proceso: { destino: 'Control de Calidad', pestana: 'calidad' },
  en_calidad: { destino: 'Digitalización', pestana: 'digitalizacion' },
  en_digitalizacion: { destino: 'Archivo Intermedio', pestana: 'archivo' },
}

interface Props {
  solicitud: Solicitud
  /** En qué etapa están los que se envían. */
  etapa: EtapaDeEnvio
  /** Los que se van. */
  documentos: readonly Documento[]
  /** `true`: se marcaron algunos. `false`: va todo lo que la solicitud tiene en esa etapa. */
  algunos: boolean
  alCerrar: () => void
  alEnviar: () => void
}

const NOMBRE_DE_ETAPA: Partial<Record<EtapaDeEnvio, string>> = { en_proceso: 'Producción', en_calidad: 'Control de Calidad', en_digitalizacion: 'Digitalización' }

const codigoDe = (d: Documento) => d.codigoDocumento ?? d.codigoBarras

/** Enviar a la siguiente etapa, la solicitud o solo algunos documentos. Se ve quién los saca, y queda en el historial. */
export function DialogoDeEnvio({ solicitud, etapa, documentos, algunos, alCerrar, alEnviar }: Props) {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const envio = ENVIOS[etapa]!
  const alArchivo = etapa === 'en_digitalizacion'
  const aDigitalizacion = etapa === 'en_calidad'
  const conResponsable = alArchivo || aDigitalizacion
  const conCaja = alArchivo && solicitud.formato === 'fisico'
  const equipo = usuarios.filter((u) => u.activo && u.roles.some(esOperativo))
  const supervisores = usuarios.filter((u) => u.activo && u.roles.includes('colaborador'))
  const sugerido = aDigitalizacion ? solicitud.responsableDeProduccionId : solicitud.responsableId

  const [elegido, setElegido] = useState(() => (equipo.some((u) => u.id === sugerido) ? sugerido! : ''))
  const [atendieron, setAtendieron] = useState<string[]>(() => (supervisores.some((u) => u.id === actor.usuarioId) ? [actor.usuarioId] : []))
  const [conforme, setConforme] = useState(Boolean(solicitud.verificacionDeCalidad))
  const [cajaElegida, setCajaElegida] = useState<{ caja: string; contenedor: string } | null>(null)
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const cajas = useConsulta(async () => {
    if (!conCaja) return []
    const [creadas, todos, contenedores] = await Promise.all([listarTodo(servicios.cajas), listarTodo(servicios.documentos), listarTodo(servicios.contenedores)])
    const cocidos = listarCocidos(creadas, todos, contenedores)
    return creadas
      .filter((c) => c.estado !== 'cerrada' && !c.cierre && c.gerenciaId === solicitud.gerenciaId)
      .map((c) => ({ numero: c.numero, contenedores: cocidos.filter((k) => k.cajaId === c.id).map((k) => k.texto), detalle: `${ETIQUETAS_PROCESO_DE_CAJA[c.proceso]}${c.ubicacion ? ` · Ubicación ${c.ubicacion}` : ''}` }))
      .sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }))
  }, `envio:${solicitud.id}`)
  const ultima = ultimaCajaAnotada(documentos)
  const inicial = cajas.datos?.some((c) => c.numero === ultima?.caja) ? ultima : undefined
  const caja = cajaElegida?.caja ?? inicial?.caja ?? ''
  const contenedor = cajaElegida?.contenedor ?? inicial?.contenedor ?? ''

  const quienSaca = usuarios.find((u) => u.id === actor.usuarioId)?.nombre ?? 'Usuario desconocido'
  const cuantos = `${documentos.length} ${documentos.length === 1 ? 'documento' : 'documentos'}`

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()
    setIntentado(true)
    if (enviando || (conResponsable && !elegido) || (conCaja && (!caja || !contenedor)) || (aDigitalizacion && (!conforme || atendieron.length === 0))) return
    setEnviando(true)
    const ids = algunos ? documentos.map((d) => d.id) : undefined
    try {
      if (etapa === 'en_proceso') await servicios.solicitudes.enviarACalidad(solicitud.id, actor, ids)
      else if (aDigitalizacion) {
        if (!solicitud.verificacionDeCalidad) await servicios.solicitudes.verificarCalidad(solicitud.id, true, actor)
        await servicios.solicitudes.enviarADigitalizacion(solicitud.id, elegido, actor, atendieron, ids)
      } else await servicios.solicitudes.enviarAlArchivo(solicitud.id, elegido, 'AI', actor, conCaja ? { caja, contenedor } : undefined, ids)
      toast.success(`${solicitud.codigoGenerico}: ${cuantos} a ${envio.destino}.`)
      alEnviar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `No se pudo enviar a ${envio.destino}.`)
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <form onSubmit={confirmar} noValidate className="flex min-h-0 min-w-0 flex-col">
          <DialogHeader className="gap-2 border-b bg-muted/30 px-5 py-4 pr-12 text-left">
            <DialogTitle className="text-lg">Enviar a {envio.destino}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono font-semibold text-primary">{solicitud.codigoGenerico}</span>
              <span>{NOMBRE_DE_ETAPA[etapa]}</span>
              <ArrowRight className="size-3.5" aria-hidden />
              <span className="font-semibold text-foreground">{envio.destino}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <User className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Saca los documentos</p>
                <p className="truncate text-sm font-semibold">{quienSaca}</p>
              </div>
            </div>

            <section className="space-y-1.5">
              <h3 className="flex items-center justify-between text-sm font-medium">
                {algunos ? 'Documentos marcados' : 'Solicitud completa'}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">{cuantos}</span>
              </h3>
              <ul className="max-h-52 divide-y overflow-y-auto rounded-lg border" aria-label="Documentos que se envían">
                {documentos.map((d) => (
                  <li key={d.id} className="flex items-start gap-2.5 px-3 py-2">
                    <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-primary">{codigoDe(d)}</p>
                      <p className="line-clamp-2 text-xs leading-snug break-words">{d.titulo}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

          {aDigitalizacion && (
            <>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={conforme} disabled={Boolean(solicitud.verificacionDeCalidad)} onChange={(e) => setConforme(e.target.checked)} />
                <span>
                  Verificación de Control de Calidad conforme
                  {intentado && !conforme && <span className="block text-xs text-destructive">Márcala para continuar.</span>}
                </span>
              </label>
              <QuienesAtendieron supervisores={supervisores} elegidos={atendieron} alCambiar={setAtendieron} falta={intentado && atendieron.length === 0} />
            </>
          )}

          {conResponsable && (
            <div className="space-y-1.5">
              <Label htmlFor="envio-responsable" className="flex items-center gap-1.5">
                <UserCheck className="size-4 text-primary" aria-hidden />
                Responsable en {envio.destino} <span className="text-destructive">*</span>
              </Label>
              <select id="envio-responsable" className={`h-10 w-full rounded-md border bg-background px-3 text-sm ${intentado && !elegido ? 'border-destructive' : ''}`} value={elegido} onChange={(e) => setElegido(e.target.value)}>
                <option value="">Seleccionar…</option>
                {equipo.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre} ({ETIQUETAS_ROL[u.roles[0]!]})
                  </option>
                ))}
              </select>
              {intentado && !elegido && <p className="text-xs text-destructive">Elige a quién se los envías.</p>}
            </div>
          )}

          {conCaja && (
            <SelectoresDeCaja idCaja="envio-caja" idContenedor="envio-contenedor" etiquetaCaja="Caja" opciones={cajas.datos ?? []} caja={caja} contenedor={contenedor} alCambiar={(c, k) => setCajaElegida({ caja: c, contenedor: k })} intentado={intentado} ultima={inicial} />
          )}

          </div>

          <DialogFooter className="border-t px-5 py-3">
            <Button type="button" variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando}>
              <Send aria-hidden />
              {enviando ? 'Enviando…' : `Enviar a ${envio.destino}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
