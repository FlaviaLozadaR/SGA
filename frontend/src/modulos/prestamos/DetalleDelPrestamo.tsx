import { Check, Eye, HandHelping, PackageSearch, Route } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useConsulta } from '@/hooks/useConsulta'
import { toast } from 'sonner'
import { PLAZOS_DE_PRESTAMO, recorridoDelPedido, sumarDiasHabiles } from '@/modelo/prestamo'
import { SelectorConBuscador } from '@/components/comunes/SelectorConBuscador'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { esOperativo, ETIQUETAS_ESTADO_ITEM_PRESTAMO, ETIQUETAS_ESTADO_PRESTAMO, type Caja, type Documento, type Id, type ItemDePrestamo, type Prestamo } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { COLOR_ESTADO_PRESTAMO } from './prestamos'

interface Props {
  prestamo: Prestamo
  datos: { documentos: Documento[]; cajas: Caja[] }
  puedeAtender: boolean
  alCambiar: () => void
  alCerrar: () => void
}

const error = (e: unknown, por: string) => (e instanceof Error ? e.message : por)

/** El pedido por dentro: dónde está cada documento, cómo va y lo que Archivo hace en cada paso. */
export function DetalleDelPrestamo({ prestamo, datos, puedeAtender, alCambiar, alCerrar }: Props) {
  const actor = useActor()
  const { usuarios, configuracion } = useDatosComunes()
  const nombre = (id: Id | null) => usuarios.find((u) => u.id === id)?.nombre ?? '—'
  const [entregando, setEntregando] = useState(false)
  const [destino, setDestino] = useState('')
  const [recibe, setRecibe] = useState('')
  // Plazo máximo de devolución: 5 o 10 días hábiles, o una fecha a elección.
  const hoy = configuracion.fechaReferencia
  const [fechaEntrega, setFechaEntrega] = useState('')
  const [plazo, setPlazo] = useState<string>('estandar')
  const [fechaPropia, setFechaPropia] = useState('')
  const entregaDia = (fechaEntrega || `${hoy}T09:00`).slice(0, 10)
  const diasDelPlazo = PLAZOS_DE_PRESTAMO.find((p) => p.id === plazo)?.dias
  const fechaLimite = diasDelPlazo ? sumarDiasHabiles(entregaDia, diasDelPlazo) : fechaPropia
  const [ocupado, setOcupado] = useState(false)
  // Todo el recorrido del pedido, de quien lo pidió a quien lo recibe de vuelta (lo que cada paso anotó en el historial).
  const recorrido = useConsulta(() => listarTodo(servicios.historial, { filtros: { entidad: 'prestamo', entidadId: prestamo.id } }), `recorrido-prestamo:${prestamo.id}:${prestamo.estado}:${prestamo.items.map((i) => i.estado).join('')}`)
  const [retirando, setRetirando] = useState(false)
  // Antes de empezar a preparar se elige, a la vista, quién atiende.
  const [eligiendo, setEligiendo] = useState(false)
  const [responsableId, setResponsableId] = useState('')
  const equipo = usuarios.filter((u) => u.activo && u.roles.some((r) => esOperativo(r) || r === 'administrador'))

  const hacer = async (accion: () => Promise<unknown>, exito: string | null, falla: string) => {
    setOcupado(true)
    try {
      await accion()
      if (exito) toast.success(exito)
      alCambiar()
      return true
    } catch (e) {
      toast.error(error(e, falla))
      return false
    } finally {
      setOcupado(false)
    }
  }
  const marcar = (item: ItemDePrestamo, estado: ItemDePrestamo['estado'], razon?: string) =>
    hacer(() => servicios.prestamos.marcarDocumento(prestamo.id, item.documentoId, estado, razon, actor), null, 'No se pudo anotar.')

  const marcarTodos = () =>
    hacer(
      async () => {
        for (const item of prestamo.items.filter((i) => i.estado !== 'listo')) {
          await servicios.prestamos.marcarDocumento(prestamo.id, item.documentoId, 'listo', undefined, actor)
        }
      },
      'Todos marcados como completos.',
      'No se pudo anotar.',
    )

  const listos = prestamo.items.filter((i) => i.estado === 'listo').length
  // Solo se entrega cuando todos los documentos que se pidieron están completos.
  const faltan = prestamo.items.length - listos
  // Un pedido solo de digitales no entrega papel: se aprueba el acceso y después se quita.
  const soloAcceso = prestamo.items.every((i) => datos.documentos.find((d) => d.id === i.documentoId)?.formato === 'digital')
  const aprobarAcceso = () => hacer(() => servicios.prestamos.entregar(prestamo.id, { destino: 'Acceso en pantalla', recibidoPor: nombre(prestamo.solicitanteId) }, actor), 'Acceso aprobado.', 'No se pudo aprobar.')
  const puedeCancelar = (prestamo.estado === 'por_atender' || prestamo.estado === 'preparando') && (puedeAtender || prestamo.solicitanteId === actor.usuarioId)

  return (
    <>
      <Sheet open onOpenChange={(abierto) => !abierto && !entregando && !retirando && !eligiendo && alCerrar()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-xl">
          <header className="flex items-start gap-4 border-b px-6 py-5 pr-14">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <HandHelping className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 space-y-1">
              <SheetDescription asChild>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">{prestamo.codigo}</span>
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO_PRESTAMO[prestamo.estado]}`}>{ETIQUETAS_ESTADO_PRESTAMO[prestamo.estado]}</span>
                </div>
              </SheetDescription>
              <SheetTitle className="text-lg">
                {prestamo.items.length} {prestamo.items.length === 1 ? 'documento pedido' : 'documentos pedidos'}
              </SheetTitle>
            </div>
          </header>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-neutral-50 px-6 py-5">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ['Pidió', nombre(prestamo.solicitanteId)],
                ['Pedido el', formatearFechaHora(prestamo.fechaPedido)],
                ['Atiende', prestamo.atendidoPorId ? nombre(prestamo.atendidoPorId) : 'Sin asignar'],
                ...(prestamo.fechaEntrega ? [['Entregado el', formatearFechaHora(prestamo.fechaEntrega)]] : []),
                ...(prestamo.destino ? [['Prestado a', `${prestamo.destino} · recibió ${prestamo.recibidoPor}`]] : []),
                ...(prestamo.fechaDevolucion ? [['Devuelto el', formatearFechaHora(prestamo.fechaDevolucion)]] : []),
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border bg-white px-3 py-2">
                  <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="mt-0.5 font-medium">{v}</dd>
                </div>
              ))}
              {prestamo.motivo && (
                <div className="col-span-2 rounded-lg border bg-white px-3 py-2">
                  <dt className="text-[11px] text-muted-foreground">Para qué lo necesita</dt>
                  <dd className="mt-0.5">{prestamo.motivo}</dd>
                </div>
              )}
            </dl>

            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <PackageSearch className="size-3.5 text-primary" aria-hidden />
                Documentos del pedido
                {puedeAtender && prestamo.estado === 'preparando' && faltan > 0 && prestamo.items.length > 1 && (
                  <Button type="button" variant="outline" size="sm" className="ml-auto h-7 text-xs tracking-normal normal-case" disabled={ocupado} onClick={() => void marcarTodos()}>
                    Marcar todos como completos
                  </Button>
                )}
              </h3>
              <ul className="space-y-2">
                {prestamo.items.map((item) => {
                  const d = datos.documentos.find((x) => x.id === item.documentoId)
                  const lugar = d ? cajaActualDe(d, datos.cajas) : null
                  const trabajando = puedeAtender && prestamo.estado === 'preparando'
                  return (
                    <li key={item.documentoId} className="rounded-xl border bg-white p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-primary">{d ? (d.codigoDocumento ?? d.codigoBarras) : item.documentoId}</p>
                          <p className="text-sm font-medium">{d?.titulo}</p>
                        </div>
                        {/* El equipo de archivo abre el documento completo (datos e imágenes) para comprobar que es el que corresponde. */}
                        {puedeAtender && d && (
                          <Button asChild type="button" variant="ghost" size="icon-sm" className="shrink-0 text-primary hover:text-primary" title="Ver todo el documento (datos e imágenes)">
                            <Link to={rutaDe({ pantallaId: 'nuevo-documento', filtros: { solicitud: d.solicitudId, documento: d.id, desde: 'prestamos', prestamo: prestamo.id } })} aria-label={`Ver todo el documento ${d.codigoDocumento ?? d.codigoBarras}`}>
                              <Eye aria-hidden />
                            </Link>
                          </Button>
                        )}
                      </div>
                      <div className="mt-1 flex items-end justify-between gap-3">
                        <p className="min-w-0 text-xs text-muted-foreground">{d?.formato === 'digital' ? 'Digital: al entregar podrá verlo y descargarlo' : lugar ? `Caja ${lugar.caja.numero}${lugar.contenedor ? ` · cosido ${lugar.contenedor}` : ''} · ${lugar.caja.ubicacion || 'sin ubicación'}` : 'Sin caja asignada'}</p>
                        {trabajando ? (
                          <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium">
                            <span className={item.estado === 'listo' ? 'text-emerald-700' : 'text-red-700'}>{item.estado === 'listo' ? 'Completo' : 'Incompleto'}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={item.estado === 'listo'}
                              aria-label={`${d?.codigoDocumento ?? d?.codigoBarras ?? 'Documento'}: ${item.estado === 'listo' ? 'completo' : 'incompleto'}`}
                              disabled={ocupado}
                              onClick={() => void marcar(item, item.estado === 'listo' ? 'no_disponible' : 'listo')}
                              className={`relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${item.estado === 'listo' ? 'bg-emerald-500' : 'bg-red-500'}`}
                            >
                              <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${item.estado === 'listo' ? 'left-[1.125rem]' : 'left-0.5'}`} />
                            </button>
                          </label>
                        ) : (
                          item.estado !== 'pendiente' && <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${item.estado === 'listo' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{ETIQUETAS_ESTADO_ITEM_PRESTAMO[item.estado]}</span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {prestamo.estado === 'preparando' && (
                <p className="text-xs text-muted-foreground">
                  {faltan > 0 ? `Faltan ${faltan} de ${prestamo.items.length} por marcar como completos: solo se entrega cuando están todos.` : 'Todos completos: ya se puede entregar.'}
                </p>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <Route className="size-3.5 text-primary" aria-hidden />
                Recorrido del pedido
              </h3>
              {(recorrido.datos ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">{recorrido.cargando ? 'Cargando…' : 'Todavía no hay movimientos.'}</p>
              ) : (
                <ol className="space-y-0">
                  {recorridoDelPedido(recorrido.datos ?? [], prestamo.atendidoPorId ? nombre(prestamo.atendidoPorId) : null)
                    .map((e, i, todos) => (
                      <li key={e.id} className="relative flex gap-2.5 pb-2 last:pb-0">
                        {i < todos.length - 1 && <span className="absolute top-5 left-[9px] h-[calc(100%-1rem)] w-0.5 bg-primary/30" aria-hidden />}
                        <span className="z-10 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3" aria-hidden />
                        </span>
                        <div className="min-w-0 text-sm">
                          <p className="leading-5 font-medium">
                            {e.accion}
                            {e.detalle && <span className="font-normal text-muted-foreground"> · {e.detalle}</span>}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatearFechaHora(e.fecha)} · {nombre(e.usuarioId)}
                          </p>
                        </div>
                      </li>
                    ))}
                </ol>
              )}
            </section>
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t bg-background p-4">
            {puedeCancelar && (
              <Button type="button" variant="outline" disabled={ocupado} onClick={() => setRetirando(true)}>
                {prestamo.solicitanteId === actor.usuarioId ? 'Retirar mi solicitud' : 'Cancelar pedido'}
              </Button>
            )}
            {puedeAtender && prestamo.estado === 'por_atender' && (
              <Button type="button" disabled={ocupado} onClick={() => {
                setResponsableId(prestamo.atendidoPorId ?? '')
                setEligiendo(true)
              }}>
                Atender solicitud
              </Button>
            )}
            {puedeAtender && prestamo.estado === 'preparando' && (
              <Button type="button" disabled={ocupado || faltan > 0} onClick={() => (soloAcceso ? void aprobarAcceso() : setEntregando(true))}>
                {soloAcceso ? 'Aprobar acceso' : 'Entregar'}
              </Button>
            )}
            {puedeAtender && prestamo.estado === 'entregado' && (
              <Button type="button" disabled={ocupado} onClick={() => void hacer(() => servicios.prestamos.registrarDevolucion(prestamo.id, actor), soloAcceso ? 'Acceso quitado.' : 'Devolución registrada.', 'No se pudo registrar.')}>
                {soloAcceso ? 'Quitar acceso' : 'Registrar devolución'}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={alCerrar}>
              Cerrar
            </Button>
          </footer>
        </SheetContent>
      </Sheet>

      <Dialog open={retirando} onOpenChange={(a) => !ocupado && setRetirando(a)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{prestamo.solicitanteId === actor.usuarioId ? 'Retirar la solicitud' : 'Cancelar el pedido'}</DialogTitle>
            <DialogDescription>
              {prestamo.solicitanteId === actor.usuarioId ? `Ya no se prestará lo que pediste en ${prestamo.codigo}.` : `Se cancela ${prestamo.codigo} y los documentos quedan libres para pedirse de nuevo.`} Los documentos siguen en su caja. Queda anotado en el historial.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRetirando(false)} disabled={ocupado}>
              Volver
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={ocupado}
              onClick={async () => {
                if (await hacer(() => servicios.prestamos.cancelar(prestamo.id, actor), 'Solicitud retirada.', 'No se pudo retirar.')) {
                  setRetirando(false)
                  alCerrar()
                }
              }}
            >
              {ocupado ? 'Retirando…' : 'Sí, retirar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={eligiendo} onOpenChange={(a) => !ocupado && setEligiendo(a)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Asignar responsable de la solicitud</DialogTitle>
            <DialogDescription>Seleccione quién atenderá la solicitud {prestamo.codigo}. La persona elegida reunirá los documentos pedidos.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 text-sm font-medium">
            <label htmlFor="responsable-prestamo">Responsable</label>
            <SelectorConBuscador
              id="responsable-prestamo"
              opciones={equipo}
              valor={responsableId}
              alCambiar={(id) => setResponsableId(id)}
              valorDe={(u) => u.id}
              textoBusqueda={(u) => u.nombre}
              etiqueta={(u) => u.nombre}
              renderOpcion={(u) => u.nombre}
              placeholder="Seleccione una persona…"
              placeholderBusqueda="Buscar por nombre…"
              etiquetaBusqueda="Buscar responsable"
              etiquetaDialogo="Elegir responsable"
              textoVacio="No hay nadie con ese nombre."
              pistaAcotar="Escriba más para acotar."
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEligiendo(false)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={ocupado || responsableId === ''}
              onClick={async () => {
                if (await hacer(() => servicios.prestamos.tomar(prestamo.id, actor, responsableId), null, 'No se pudo asignar.')) setEligiendo(false)
              }}
            >
              {ocupado ? 'Asignando…' : 'Confirmar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={entregando} onOpenChange={(a) => !ocupado && setEntregando(a)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Entregar el préstamo</DialogTitle>
            <DialogDescription>
              Se entregan {listos} {listos === 1 ? 'documento' : 'documentos'}. Anota adónde van para saber dónde están.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1.5 text-sm font-medium">
              Adónde se presta
              <Input value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Oficina, gerencia o piso" />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Quién lo recibe
              <Input value={recibe} onChange={(e) => setRecibe(e.target.value)} placeholder="Nombre de quien retira" />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Fecha y hora de entrega
              <Input type="datetime-local" value={fechaEntrega || `${hoy}T09:00`} onChange={(e) => setFechaEntrega(e.target.value)} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Plazo máximo de devolución
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm font-normal" value={plazo} onChange={(e) => setPlazo(e.target.value)}>
                {PLAZOS_DE_PRESTAMO.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo} ({p.ayuda})
                  </option>
                ))}
                <option value="personalizado">Personalizado (elegir fecha)</option>
              </select>
            </label>
            {plazo === 'personalizado' ? (
              <label className="block space-y-1.5 text-sm font-medium">
                Fecha límite
                <Input type="date" min={entregaDia} value={fechaPropia} onChange={(e) => setFechaPropia(e.target.value)} />
              </label>
            ) : (
              <p className="text-sm text-muted-foreground">
                Vence el <span className="font-medium text-foreground">{formatearFecha(fechaLimite)}</span>
              </p>
            )}
            <p className="text-xs text-muted-foreground">Entrega: {nombre(prestamo.atendidoPorId ?? actor.usuarioId)}</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEntregando(false)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={ocupado || destino.trim() === '' || recibe.trim() === '' || !fechaLimite}
              onClick={async () => {
                if (await hacer(() => servicios.prestamos.entregar(prestamo.id, { destino, recibidoPor: recibe, fechaLimite, fechaEntrega: fechaEntrega || `${hoy}T09:00` }, actor), 'Préstamo entregado.', 'No se pudo entregar.')) setEntregando(false)
              }}
            >
              {ocupado ? 'Entregando…' : 'Entregar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
