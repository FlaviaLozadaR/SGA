import { FileText, HandHelping, Plus, Search } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { plazoDelPrestamo, prestamoEstaAbierto } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { COLOR_ETAPA, ETAPAS, etapaDe, resumir } from './etapas'
import { cargarVistaDeLaGerencia } from './gerenciaDelGestor'
import { BienvenidaDelInicio } from './InicioFlujo'

const MAXIMO_FILAS = 8

function Cifra({ titulo, valor, ayuda, rojo = false }: { titulo: string; valor: number; ayuda: string; rojo?: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${rojo ? 'text-red-600' : ''}`}>{String(valor).padStart(2, '0')}</p>
      <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{ayuda}</p>
    </div>
  )
}

function Estado({ titulo, valor, total, ayuda, color, barra }: { titulo: string; valor: number; total: number; ayuda: string; color: string; barra: string }) {
  return (
    <div className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className={`text-sm font-medium ${color}`}>{titulo}</p>
        <p className="font-mono text-xl font-semibold tabular-nums">{String(valor).padStart(2, '0')}</p>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={`h-full rounded-full ${barra}`} style={{ width: `${total === 0 ? 0 : Math.round((valor / total) * 100)}%` }} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{ayuda}</p>
    </div>
  )
}

/**
 * Inicio del Gestor: el enlace de una Gerencia. Ve, de un vistazo, cómo van todas las entregas y los préstamos físicos de su Gerencia
 * (no solo lo que pidió él), en qué etapa está cada entrega y quién la pidió.
 */
export function InicioGestor() {
  const { usuario } = useSesion()
  const { usuarios, tiposDocumentales, configuracion } = useDatosComunes()
  const hoy = configuracion.fechaReferencia

  const consulta = useConsulta(async () => {
    const [vista, prestamos] = await Promise.all([cargarVistaDeLaGerencia(servicios, usuario), listarTodo(servicios.prestamos)])
    const ids = new Set(vista.documentos.map((d) => d.id))
    const delaGerencia = prestamos.filter((p) => p.items.some((i) => ids.has(i.documentoId)))
    return { vista, prestamos: delaGerencia, enCalidad: new Set(vista.documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId)), resumen: resumir(vista.solicitudes, vista.documentos) }
  }, `inicio-gestor:${usuario.id}`)

  const gerencia = useMemo(
    () => (consulta.datos?.vista.gerenciaId ? rutaGerencia(consulta.datos.vista.gerenciaId, consulta.datos.vista.gerencias) : ''),
    [consulta.datos],
  )

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol="Gestor"
        descripcion={`Seguimiento consolidado de todas las entregas documentales y préstamos físicos de la gerencia${gerencia ? ` ${gerencia}` : ''}.`}
        etiquetaSuperior={`Gestión Documental de Área${gerencia ? ` · Gestor de ${gerencia}` : ''}`}
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                <Plus aria-hidden />
                Nueva Entrega
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'busqueda-repositorio' })}>
                <Search aria-hidden />
                Buscar en Archivo
              </Link>
            </Button>
          </>
        }
      />

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ vista, prestamos, enCalidad, resumen }) => {
          const p = resumen.porEtapa
          const recoleccion = p.recoleccion + p.ingreso
          const enProceso = p.procesamiento + p.calidad + p.digitalizacion
          const concluidas = p.archivo
          const total = recoleccion + enProceso + concluidas
          const abiertos = prestamos.filter(prestamoEstaAbierto).sort((a, b) => b.fechaPedido.localeCompare(a.fechaPedido))
          const vencidos = abiertos.filter((x) => plazoDelPrestamo(x, hoy).tipo === 'vencido').length
          return (
            <>
              <section aria-label="Números de mi Gerencia" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Cifra titulo="Entregas Activas de la Gerencia" valor={recoleccion + enProceso} ayuda={`En flujo de Archivo${gerencia ? ` (${gerencia})` : ''}`} />
                <Cifra titulo="Entregas Concluidas" valor={concluidas} ayuda="Procesadas y cerradas por Archivo" />
                <Cifra titulo="Préstamos de la Gerencia" valor={abiertos.length} rojo={vencidos > 0} ayuda={vencidos > 0 ? `${vencidos} vencido(s) por devolver` : 'Sin préstamos vencidos'} />
                <Cifra titulo="Documentos Archivados" valor={vista.archivadosQueVe} ayuda={`Repositorio consultable${gerencia ? ` de ${gerencia}` : ''}`} />
              </section>

              <section aria-label="Estado de entregas" className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">Estado de Entregas{gerencia ? ` de ${gerencia}` : ''}</h2>
                    <p className="text-sm text-muted-foreground">Resumen agrupado únicamente con las solicitudes pertenecientes a su gerencia.</p>
                  </div>
                  <Link to={rutaDe({ pantallaId: 'entrega-documental' })} className="text-sm font-medium text-primary hover:underline">
                    Ver detalle completo
                  </Link>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  <Estado titulo="Recolección / Ingreso" valor={recoleccion} total={total} color="text-sky-700" barra="bg-sky-500" ayuda="Pendientes de retiro o recepción inicial" />
                  <Estado titulo="En Proceso en Archivo" valor={enProceso} total={total} color="text-orange-600" barra="bg-orange-500" ayuda="Producción, Control de Calidad, Digitalización o Intermedio" />
                  <Estado titulo="Concluidas / Archivadas" valor={concluidas} total={total} color="text-emerald-700" barra="bg-primary" ayuda="Documentos finalizados y disponibles para consulta" />
                </div>
              </section>

              <div className="grid gap-4 lg:grid-cols-3">
                <section aria-label="Entregas recientes" className="min-h-[30rem] overflow-hidden rounded-xl border bg-card lg:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-2 p-5 pb-3">
                    <div>
                      <h2 className="text-lg font-semibold">Entregas Recientes{gerencia ? ` de ${gerencia}` : ''}</h2>
                      <p className="text-sm text-muted-foreground">Solicitudes registradas por todos los colaboradores de su gerencia.</p>
                    </div>
                    <Link to={rutaDe({ pantallaId: 'entrega-documental' })} className="text-sm font-medium text-primary hover:underline">
                      Ver Entrega Documental
                    </Link>
                  </div>
                  {vista.gerenciaId === null ? (
                    <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Su usuario todavía no tiene una Gerencia asignada. Pida al administrador que la asigne.</p>
                  ) : vista.solicitudes.length === 0 ? (
                    <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Su Gerencia todavía no tiene entregas. Pulse «Nueva Entrega» para empezar.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                            {['Cód. Solicitud', 'Descripción', 'Solicitante', 'Origen', 'Etapa', 'Actualizado'].map((t) => (
                              <th key={t} scope="col" className="px-5 py-2.5">
                                {t}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {vista.solicitudes.slice(0, MAXIMO_FILAS).map((s) => {
                            const etapa = ETAPAS.find((e) => e.id === etapaDe(s, enCalidad))
                            const Icono = etapa?.icono
                            const tipos = s.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ')
                            return (
                              <tr key={s.id} className="border-b last:border-0">
                                <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                                <td className="min-w-56 px-5 py-3">
                                  <span className="block max-w-64 truncate font-medium">{tipos || 'Sin tipo documental'}</span>
                                  <span className="text-xs text-muted-foreground">{s.cantidadDocumentos} documentos</span>
                                </td>
                                <td className="px-5 py-3">{usuarios.find((u) => u.id === s.solicitanteId)?.nombre ?? '—'}</td>
                                <td className="px-5 py-3">
                                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${COLOR_ORIGEN[s.formato]}`}>
                                    <FileText className="size-3.5" aria-hidden />
                                    {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                                  </span>
                                </td>
                                <td className="px-5 py-3">
                                  <span className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'}`}>
                                    {Icono && <Icono className="size-4" aria-hidden />}
                                    {etapa ? etapa.titulo.slice(4) : 'Cancelada'}
                                  </span>
                                </td>
                                <td className="px-5 py-3 font-mono text-xs whitespace-nowrap">{formatearFechaHora(s.fechaRecepcion)}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section aria-label="Préstamos de la gerencia" className="min-h-[30rem] overflow-hidden rounded-xl border bg-card">
                  <div className="flex items-center justify-between gap-3 border-b p-5">
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      <HandHelping className="size-5 text-primary" aria-hidden />
                      Préstamos{gerencia ? ` de ${gerencia}` : ''}
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground">{abiertos.length} activos</span>
                  </div>
                  {abiertos.length === 0 ? (
                    <p className="px-5 py-24 text-center text-sm text-muted-foreground">Su gerencia no tiene préstamos físicos activos.</p>
                  ) : (
                    <ul className="space-y-3 p-4">
                      {abiertos.map((x) => {
                        const plazo = plazoDelPrestamo(x, hoy)
                        const vencido = plazo.tipo === 'vencido'
                        const primero = vista.documentos.find((d) => d.id === x.items[0]?.documentoId)
                        return (
                          <li key={x.id} className={`rounded-lg border p-3 text-sm ${vencido ? 'border-red-200 bg-red-50/60' : ''}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-primary">{x.codigo}</span>
                              {vencido && <span className="rounded border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Vencido</span>}
                            </div>
                            <p className="mt-1 font-medium">
                              {primero?.titulo ?? 'Documento'}
                              {x.items.length > 1 ? ` (+${x.items.length - 1} más)` : ''}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">Solicita: {usuarios.find((u) => u.id === x.solicitanteId)?.nombre ?? '—'}</p>
                            {plazo.tipo !== 'sin_plazo' && <p className={`mt-2 font-mono text-xs ${vencido ? 'text-red-700' : 'text-muted-foreground'}`}>Vencimiento: {formatearFecha(plazo.fechaLimite)}</p>}
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )
        }}
      </EstadoBloque>
    </div>
  )
}
