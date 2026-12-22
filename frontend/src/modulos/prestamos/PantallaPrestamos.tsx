import { ArrowLeft, HandHelping, Search, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { rutaDe } from '@/navegacion/destinos'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Paginacion, usePaginas } from '@/components/comunes/Paginacion'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFechaHora } from '@/lib/fechas'
import { toast } from 'sonner'
import { ESTADOS_PRESTAMO, ETIQUETAS_ESTADO_PRESTAMO, esOperativo, esSupervisor, puedeAtenderPrestamos, type EstadoPrestamo } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { DetalleDelPrestamo } from './DetalleDelPrestamo'
import { plazoDelPrestamo, type PlazoDelPrestamo } from '@/modelo/prestamo'
import { formatearFecha } from '@/lib/fechas'
import { COLOR_ESTADO_PRESTAMO, filtrarPrestamos } from './prestamos'

/**
 * Vista propia (`soloMios`, para Gestor y Usuario): solo lo que la persona pidió, con la opción de retirar un pedido que todavía no se entregó.
 * «Préstamos»: Archivo atiende los pedidos de documentos físicos que se hacen desde Búsqueda. Reúne los documentos de sus cajas,
 * marca los incompletos, los entrega (anotando adónde van) y recibe la devolución.
 */
function TextoDelPlazo({ plazo }: { plazo: PlazoDelPrestamo }) {
  if (plazo.tipo === 'sin_plazo') return null
  if (plazo.tipo === 'vencido') {
    return (
      <p className="mt-1 text-xs font-medium text-red-700">
        Vencido · retraso de {plazo.dias} {plazo.dias === 1 ? 'día' : 'días'}
        <span className="block font-normal">Venció el {formatearFecha(plazo.fechaLimite)}</span>
      </p>
    )
  }
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      Vence el {formatearFecha(plazo.fechaLimite)} ({plazo.dias === 0 ? 'vence hoy' : `quedan ${plazo.dias} ${plazo.dias === 1 ? 'día' : 'días'}`})
    </p>
  )
}

export const PantallaMisPrestamos = () => <PantallaPrestamos soloMios />

export function PantallaPrestamos({ soloMios = false }: { soloMios?: boolean }) {
  const actor = useActor()
  const { usuarios, configuracion } = useDatosComunes()
  const hoy = configuracion.fechaReferencia
  const puedeAtender = puedeAtenderPrestamos(actor.rol)
  // Al volver de ver un documento del pedido, el pedido se abre solo (`?prestamo=`).
  const [parametros] = useSearchParams()
  const pedido = parametros.get('prestamo')
  const [estado, setEstado] = useState<EstadoPrestamo | ''>(soloMios || pedido ? '' : 'por_atender')
  const [texto, setTexto] = useState('')
  // «Vencidos»: los entregados que ya pasaron su fecha límite.
  const [soloMora, setSoloMora] = useState(false)
  const [abiertoId, setAbiertoId] = useState<string | null>(pedido)
  const [devolviendo, setDevolviendo] = useState<string | null>(null)

  /** Un pedido de solo documentos digitales no entrega papel: se aprueba y se quita el acceso. */
  const soloAcceso = (p: { items: readonly { documentoId: string }[] }, documentos: readonly { id: string; formato: string }[]) =>
    p.items.every((i) => documentos.find((d) => d.id === i.documentoId)?.formato === 'digital')

  async function devolver(id: string, acceso: boolean) {
    setDevolviendo(id)
    try {
      await servicios.prestamos.registrarDevolucion(id, actor)
      toast.success(acceso ? 'Acceso quitado.' : 'Devolución registrada.')
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo registrar.')
    } finally {
      setDevolviendo(null)
    }
  }

  const consulta = useConsulta(async () => {
    const [prestamos, documentos, cajas] = await Promise.all([listarTodo(servicios.prestamos), listarTodo(servicios.documentos), listarTodo(servicios.cajas)])
    return { prestamos, documentos, cajas }
  }, 'prestamos')

  const decide = esSupervisor(actor.rol)
  const equipo = usuarios.filter((u) => u.activo && u.roles.some((r) => esOperativo(r) || r === 'administrador'))
  async function asignar(id: string, responsableId: string | null) {
    try {
      await servicios.prestamos.asignar(id, responsableId, actor)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo asignar.')
    }
  }
  const nombre = (id: string | null) => usuarios.find((u) => u.id === id)?.nombre ?? '—'
  const todos = (consulta.datos?.prestamos ?? []).filter((p) => !soloMios || p.solicitanteId === actor.usuarioId)
  const cuenta = (e: EstadoPrestamo) => todos.filter((p) => p.estado === e).length
  const enMora = (p: (typeof todos)[number]) => plazoDelPrestamo(p, hoy).tipo === 'vencido'
  const visibles = useMemo(
    () => filtrarPrestamos(todos, { estado, texto }, consulta.datos?.documentos ?? [], usuarios).filter((p) => !soloMora || enMora(p)).sort((a, b) => b.fechaPedido.localeCompare(a.fechaPedido)),
    [todos, estado, texto, soloMora, hoy, consulta.datos?.documentos, usuarios],
  )
  const paginas = usePaginas(visibles, `${estado}|${texto}|${soloMora}`)
  const abierto = todos.find((p) => p.id === abiertoId) ?? null

  return (
    <div className="space-y-5">
      {soloMios && (
        <Link to={rutaDe({ pantallaId: actor.rol === 'gestor' ? 'busqueda-repositorio' : 'busqueda' })} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          Volver a Búsqueda
        </Link>
      )}
      <div>
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
            Préstamos
          </h1>
          <p className="text-sm text-muted-foreground">
            {soloMios ? 'Los documentos que pediste desde Búsqueda. Si te equivocaste, puedes retirar el pedido mientras no se haya entregado.' : 'Pedidos hechos desde Búsqueda: los documentos físicos se entregan y se devuelven; a los digitales se les aprueba el acceso.'}
          </p>
        </div>
      </div>

        {/* Quien pide (Gestor, Usuario) ve solo sus pedidos, todos juntos: sin pestañas por estado. */}
        {!soloMios && (
          <div role="tablist" aria-label="Estado del pedido" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
            {([...ESTADOS_PRESTAMO.filter((e) => e !== 'cancelado'), ''] as (EstadoPrestamo | '')[]).map((e) => (
              <button
                key={e || 'todos'}
                type="button"
                role="tab"
                aria-selected={estado === e && !soloMora}
                onClick={() => {
                  setSoloMora(false)
                  setEstado(e)
                }}
                className={`flex-auto rounded-md px-4 py-1.5 text-sm font-medium ${estado === e && !soloMora ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}
              >
                {e ? ETIQUETAS_ESTADO_PRESTAMO[e] : 'Todos'}
                <span className="ml-1.5 text-xs tabular-nums opacity-80">{e ? cuenta(e) : todos.length}</span>
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={soloMora}
              onClick={() => {
                setEstado('')
                setSoloMora(true)
              }}
              className={`flex-auto rounded-md px-4 py-1.5 text-sm font-medium ${soloMora ? 'bg-red-600 text-white shadow-sm' : 'text-red-700 hover:bg-background'}`}
            >
              Vencidos / en mora
              <span className="ml-1.5 text-xs tabular-nums opacity-80">{todos.filter(enMora).length}</span>
            </button>
          </div>
        )}

      <div className="relative w-full" role="search">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" aria-label="Buscar pedidos" placeholder="Buscar por cualquier dato: pedido, persona, documento, fecha, destino, estado…" className="h-10 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() =>
          visibles.length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
              <HandHelping className="mx-auto mb-2 size-6" aria-hidden />
              {todos.length === 0 ? (soloMios ? 'Todavía no pediste ningún préstamo. Se piden desde Búsqueda, con «Solicitar préstamo» en un documento físico.' : 'Todavía no hay pedidos de préstamo. Se piden desde Búsqueda, en el detalle de un documento físico.') : 'Ningún pedido coincide.'}
            </p>
          ) : (
            <section className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full min-w-[64rem] text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr>
                    {['Pedido', ...(soloMios ? [] : ['Solicitante']), 'Documentos', 'Estado', ...(soloMios ? [] : ['Atiende']), 'Dónde está / destino', 'Pedido el'].map((t) => (
                      <th key={t} className="px-4 py-2.5 font-medium">
                        {t}
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {paginas.filas.map((p) => (
                    <tr key={p.id} onClick={() => setAbiertoId(p.id)} className={`cursor-pointer hover:bg-accent/30 ${enMora(p) ? 'bg-red-50/60' : ''}`}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{p.codigo}</td>
                      {!soloMios && <td className="px-4 py-3">{nombre(p.solicitanteId)}</td>}
                      <td className="px-4 py-3">{p.items.length}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO_PRESTAMO[p.estado]}`}>{ETIQUETAS_ESTADO_PRESTAMO[p.estado]}</span>
                        <TextoDelPlazo plazo={plazoDelPrestamo(p, hoy)} />
                      </td>
                      {!soloMios && (
                        <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                          {decide && (p.estado === 'por_atender' || p.estado === 'preparando') ? (
                            <select
                              aria-label={`Quién atiende ${p.codigo}`}
                              value={p.atendidoPorId ?? ''}
                              onChange={(e) => void asignar(p.id, e.target.value || null)}
                              className="h-9 w-full max-w-56 rounded-md border bg-background px-2 text-sm outline-none focus-visible:border-ring"
                            >
                              <option value="">Sin asignar</option>
                              {equipo.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.nombre}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className={p.atendidoPorId ? '' : 'text-muted-foreground'}>{p.atendidoPorId ? nombre(p.atendidoPorId) : 'Sin asignar'}</span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-muted-foreground">{p.estado === 'entregado' || p.estado === 'devuelto' ? p.destino : '—'}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatearFechaHora(p.fechaPedido)}</td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-3">
                          <button type="button" onClick={() => setAbiertoId(p.id)} className="text-sm font-medium text-primary hover:underline">
                            {soloMios && (p.estado === 'por_atender' || p.estado === 'preparando') ? 'Ver o retirar' : puedeAtender && (p.estado === 'por_atender' || p.estado === 'preparando' || p.estado === 'entregado') ? 'Atender' : 'Ver'}
                          </button>
                          {puedeAtender && !soloMios && p.estado === 'entregado' && (
                            <Button type="button" size="sm" className="bg-sky-700 text-white hover:bg-sky-800" disabled={devolviendo === p.id} onClick={() => void devolver(p.id, soloAcceso(p, consulta.datos?.documentos ?? []))}>
                              <Undo2 aria-hidden /> {soloAcceso(p, consulta.datos?.documentos ?? []) ? 'Quitar acceso' : 'Devolución'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Paginacion {...paginas} />
            </section>
          )
        }
      </EstadoBloque>

      {abierto && consulta.datos && <DetalleDelPrestamo prestamo={abierto} datos={consulta.datos} puedeAtender={puedeAtender} alCambiar={consulta.reintentar} alCerrar={() => setAbiertoId(null)} />}
    </div>
  )
}
