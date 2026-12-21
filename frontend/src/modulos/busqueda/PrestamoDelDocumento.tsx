import { Check, HandHelping } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { formatearFecha } from '@/lib/fechas'
import { ETIQUETAS_ESTADO_PRESTAMO, motivoNoSePuedePedir, prestamoActivoDe, type Documento, type Prestamo } from '@/modelo'
import { servicios } from '@/servicios'
import { useActor } from '@/sesion/sesion'

interface Props {
  documento: Documento
  prestamos: readonly Prestamo[]
  alCambiar: () => void
  /** Cómo se muestra el código del documento. */
  codigo: string
  /** En la fila de la lista: un botón pequeño en todo documento físico; apagado, con el motivo al pasar el cursor, mientras todavía no se puede pedir (por ejemplo, si no llegó al Archivo Intermedio). */
  compacto?: boolean
  /** Si se pasa, el botón no envía el pedido: agrega o quita el documento del pedido que se arma en la lista (así varios llegan como uno solo). */
  alAlternar?: () => void
  marcado?: boolean
  /** En un digital: si la persona ya lo puede ver, no hay nada que pedir. */
  yaPuedeVer?: boolean
}

/**
 * En el detalle de un documento físico del Archivo Intermedio: el botón «Solicitar préstamo» o, si ya está pedido o prestado, cómo va.
 * Lo que sigue (reunir, entregar, recibir la devolución) lo hace el equipo de archivo en Operaciones › Préstamos.
 */
export function PrestamoDelDocumento({ documento, prestamos, alCambiar, codigo, compacto = false, alAlternar, marcado = false, yaPuedeVer = false }: Props) {
  const actor = useActor()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)

  const digital = documento.formato === 'digital'
  // De un digital solo cuenta el pedido propio: el acceso es de cada persona.
  const activo = prestamoActivoDe(documento.id, digital ? prestamos.filter((p) => p.solicitanteId === actor.usuarioId) : prestamos)
  const noSePuede = motivoNoSePuedePedir(documento, prestamos, actor.usuarioId)
  const pedirTexto = digital ? 'Solicitar acceso' : 'Solicitar préstamo'
  const estadoTexto = digital ? (activo?.estado === 'entregado' ? 'Con acceso' : 'Acceso pedido') : activo?.estado === 'entregado' ? 'Prestado' : 'Préstamo pedido'
  if ((digital && !activo && yaPuedeVer) || (!compacto && noSePuede && !activo)) return null

  async function pedir() {
    setEnviando(true)
    try {
      await servicios.prestamos.solicitar({ documentoIds: [documento.id], motivo }, actor)
      toast.success('Solicitud enviada.')
      setAbierto(false)
      setMotivo('')
      alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo enviar la solicitud.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      {compacto ? (
        activo ? (
          <span title={`Pedido ${activo.codigo}`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-100 px-2.5 text-xs font-medium text-amber-900">
            <HandHelping className="size-3.5" aria-hidden />
            {estadoTexto}
          </span>
        ) : alAlternar && noSePuede === null ? (
          <Button type="button" variant={marcado ? 'default' : 'outline'} size={marcado ? 'icon-sm' : 'sm'} aria-pressed={marcado} title={marcado ? 'Agregado: tocar para quitar' : 'Agregar al pedido de préstamo'} aria-label={`${marcado ? 'Quitar del pedido' : 'Agregar al pedido de préstamo'}: ${codigo}`} className={marcado ? '' : 'text-primary'} onClick={alAlternar}>
            {marcado ? (
              <Check aria-hidden />
            ) : (
              <>
                <HandHelping aria-hidden />
                {digital ? pedirTexto : 'Agregar a préstamo'}
              </>
            )}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" disabled={noSePuede !== null} title={noSePuede ?? pedirTexto} aria-label={`${pedirTexto} de ${codigo}`} className="text-primary" onClick={() => setAbierto(true)}>
            <HandHelping aria-hidden />
            {pedirTexto}
          </Button>
        )
      ) : activo ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-amber-900">
            <HandHelping className="size-4" aria-hidden />
            {estadoTexto}{!digital && ` · ${ETIQUETAS_ESTADO_PRESTAMO[activo.estado]}`}
          </p>
          <p className="mt-1 text-amber-900/80">
            Pedido <span className="font-mono">{activo.codigo}</span> el {formatearFecha(activo.fechaPedido.slice(0, 10))}.
            {activo.estado !== 'entregado' ? ' Archivo lo está atendiendo.' : digital ? ' Ya lo puedes ver y descargar.' : activo.destino ? ` Está en ${activo.destino}, lo recibió ${activo.recibidoPor}.` : ''}
          </p>
        </div>
      ) : alAlternar ? (
        <Button type="button" variant={marcado ? 'default' : 'outline'} aria-pressed={marcado} className="h-auto w-full justify-start gap-2 py-2.5" onClick={alAlternar}>
          {marcado ? <Check className="size-4 shrink-0" aria-hidden /> : <HandHelping className="size-4 shrink-0 text-primary" aria-hidden />}
          {marcado ? 'Agregado (tocar para quitar)' : 'Agregar al pedido de préstamo'}
        </Button>
      ) : (
        <Button type="button" variant="outline" className="h-auto w-full justify-start gap-2 py-2.5" onClick={() => setAbierto(true)}>
          <HandHelping className="size-4 shrink-0 text-primary" aria-hidden />
          {pedirTexto} {digital ? 'a' : 'de'} este documento
        </Button>
      )}

      <Dialog open={abierto} onOpenChange={(a) => !enviando && setAbierto(a)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pedirTexto}</DialogTitle>
            <DialogDescription>
              Archivo recibirá tu pedido de <span className="font-mono">{codigo}</span>{digital ? ' y, cuando lo apruebe, podrás verlo y descargarlo.' : ', buscará el papel en su caja y te avisará dónde retirarlo.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label htmlFor="motivo-prestamo" className="text-sm font-medium">
              ¿Para qué lo necesitas? <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <Textarea id="motivo-prestamo" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por ejemplo: revisión para una auditoría" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAbierto(false)} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="button" onClick={pedir} disabled={enviando}>
              {enviando ? 'Enviando…' : 'Enviar solicitud'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
