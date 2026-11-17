import { Download, PackageCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { EncabezadoPagina } from '@/components/comunes/EncabezadoPagina'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearFecha } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import type { Prestamo } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes } from '@/modelo/permisos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'
import { descargarDoc } from '../busqueda/PantallaBusqueda'
import { contarPedidos, ETAPAS_DE_PEDIDO, ETIQUETAS_DE_MODALIDAD, modalidadDe, pedidosDeLaEtapa, type EtapaDePedido } from './pedidos'

/**
 * «Pedidos de documentos». El Usuario ve los suyos y, si pidió una copia digital, la descarga cuando se la entregan. El Supervisor
 * asigna cada pedido a quien lo prepara, y quien lo tiene asignado (o el Supervisor) lo marca como entregado.
 */
export function PantallaPedidos() {
  const actor = useActor()
  const { usuarios, tiposDocumentales } = useDatosComunes()
  const esUsuario = actor.rol === 'usuario'
  const puedeAsignar = puedeAsignarSolicitudes(actor.rol, actor.esReemplazo)
  const [etapa, setEtapa] = useState<EtapaDePedido>('por_asignar')

  const consulta = useConsulta(async () => {
    const prestamos = await listarTodo(servicios.prestamos, esUsuario ? { filtros: { solicitanteId: actor.usuarioId } } : undefined)
    const pedidos = prestamos.filter((p) => p.estado === 'en_proceso' || p.estado === 'en_mi_poder')
    const documentos = pedidos.length > 0 ? await listarTodo(servicios.documentos, { filtros: { id: pedidos.map((p) => p.documentoId) } }) : []
    return { pedidos, documentos }
  }, `pedidos:${actor.rol}:${actor.usuarioId}`)

  const pedidos = useMemo(() => consulta.datos?.pedidos ?? [], [consulta.datos])
  const cuenta = contarPedidos(pedidos)
  const lista = pedidosDeLaEtapa(pedidos, etapa)
  const equipo = useMemo(() => usuarios.filter((u) => u.activo && (u.roles.includes('auxiliar') || u.roles.includes('colaborador'))), [usuarios])
  const nombreDe = (id: string | null | undefined) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : null)
  const documentoDe = (p: Prestamo) => consulta.datos?.documentos.find((d) => d.id === p.documentoId)

  async function asignar(p: Prestamo, responsableId: string) {
    try {
      await servicios.prestamos.asignar([p.id], responsableId, actor)
      toast.success(`Pedido asignado a ${nombreDe(responsableId)}.`)
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo asignar el pedido.')
    }
  }

  async function entregar(p: Prestamo) {
    try {
      await servicios.prestamos.entregar(p.id, actor)
      toast.success('Pedido entregado. Quien lo pidió ya lo ve en «Entregados».')
      setEtapa('entregado')
      consulta.reintentar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo entregar el pedido.')
    }
  }

  const puedeEntregar = (p: Prestamo) => esOperativo(actor.rol) && !!p.responsableId && (actor.rol !== 'auxiliar' || p.responsableId === actor.usuarioId)

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Pedidos de documentos"
        descripcion={
          esUsuario
            ? 'Los documentos que pediste al archivo, digitales o físicos, y en qué paso va cada uno. Para pedir uno nuevo, búscalo en Búsqueda.'
            : 'Los documentos que piden las gerencias: asígnalos a quien los prepara y márcalos como entregados.'
        }
      />

      <Card>
        <CardContent className="space-y-4">
          <div role="tablist" aria-label="Etapa del pedido" className="flex flex-wrap gap-2">
            {ETAPAS_DE_PEDIDO.map((e) => (
              <button
                key={e.id}
                type="button"
                role="tab"
                aria-selected={etapa === e.id}
                onClick={() => setEtapa(e.id)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                  etapa === e.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
                )}
              >
                {e.titulo}
                <span className={cn('ml-1.5 tabular-nums', etapa === e.id ? 'opacity-90' : 'text-muted-foreground')}>({consulta.datos ? cuenta[e.id] : 0})</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{ETAPAS_DE_PEDIDO.find((e) => e.id === etapa)?.ayuda}</p>

          <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-40 w-full rounded-xl" role="status" aria-label="Cargando" />}>
            {() =>
              lista.length === 0 ? (
                <p role="status" className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                  {esUsuario && etapa === 'por_asignar' ? 'No tienes pedidos esperando. Busca un documento en Búsqueda y pulsa «Solicitar».' : 'No hay pedidos en esta etapa.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        {['Código de barras', 'Documento', ...(esUsuario ? [] : ['Pidió']), 'Cómo', 'Responsable', 'Fecha', 'Acciones'].map((t) => (
                          <th key={t} scope="col" className="px-4 py-2.5">
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map((p) => {
                        const doc = documentoDe(p)
                        const modalidad = modalidadDe(p)
                        const responsable = nombreDe(p.responsableId)
                        return (
                          <tr key={p.id} className="border-b last:border-0 even:bg-black/[0.025]">
                            <td className="px-4 py-3 font-mono text-xs tabular-nums">{doc?.codigoBarras ?? p.documentoId}</td>
                            <td className="min-w-56 px-4 py-3">{doc?.titulo ?? 'Documento no disponible'}</td>
                            {!esUsuario && <td className="px-4 py-3">{nombreDe(p.solicitanteId)}</td>}
                            <td className="px-4 py-3">
                              <span className="rounded-full border bg-background px-2 py-0.5 text-xs font-medium">{ETIQUETAS_DE_MODALIDAD[modalidad]}</span>
                            </td>
                            <td className="px-4 py-3">
                              {puedeAsignar && etapa !== 'entregado' ? (
                                <select
                                  aria-label={`Responsable del pedido ${doc?.codigoBarras ?? p.id}`}
                                  className="h-9 w-48 max-w-full rounded-md border bg-background px-2 text-sm"
                                  value={p.responsableId ?? ''}
                                  onChange={(e) => void asignar(p, e.target.value)}
                                >
                                  {!p.responsableId && (
                                    <option value="" disabled>
                                      Pendiente de asignar
                                    </option>
                                  )}
                                  {equipo.map((u) => (
                                    <option key={u.id} value={u.id}>
                                      {u.nombre}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                (responsable ?? <span className="text-muted-foreground">Pendiente de asignar</span>)
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs whitespace-nowrap tabular-nums text-muted-foreground">
                              {p.fechaEntrega ? `Entregado el ${formatearFecha(p.fechaEntrega)}` : p.fechaEnvio ? `Pedido el ${formatearFecha(p.fechaEnvio)}` : '—'}
                            </td>
                            <td className="px-4 py-3">
                              {etapa === 'en_preparacion' && puedeEntregar(p) && (
                                <Button size="sm" onClick={() => void entregar(p)}>
                                  <PackageCheck aria-hidden />
                                  Entregar
                                </Button>
                              )}
                              {etapa === 'entregado' &&
                                (modalidad === 'digital' && doc ? (
                                  <Button size="sm" variant="outline" onClick={() => void descargarDoc(doc, tiposDocumentales)}>
                                    <Download aria-hidden />
                                    Descargar
                                  </Button>
                                ) : (
                                  <span className="text-xs text-muted-foreground">{esUsuario ? 'En tu poder' : 'Papel entregado'}</span>
                                ))}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            }
          </EstadoBloque>
        </CardContent>
      </Card>
    </div>
  )
}
