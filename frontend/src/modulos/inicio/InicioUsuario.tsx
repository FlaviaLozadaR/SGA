import { CheckCircle2, FileText, HandHelping, Plus, Search } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { COLOR_ORIGEN, ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFechaHora } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { prestamoEstaAbierto, ETIQUETAS_ROL } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { cargarVistaDeLaGerencia } from './gerenciaDelGestor'
import { COLOR_ETAPA, ETAPAS, etapaDe } from './etapas'
import { BienvenidaDelInicio } from './InicioFlujo'

/** Una cifra grande con su título arriba y una línea de apoyo abajo. */
function Cifra({ titulo, valor, ayuda }: { titulo: string; valor: number; ayuda: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{String(valor).padStart(2, '0')}</p>
      <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">{ayuda}</p>
    </div>
  )
}

/**
 * Inicio del Usuario: quien pide documentos. Cuatro cifras de lo suyo, sus solicitudes de entrega y sus préstamos físicos.
 * No ve el trabajo del equipo.
 */
export function InicioUsuario() {
  const { usuario, rol } = useSesion()
  const { gerencias, tiposDocumentales } = useDatosComunes()

  const consulta = useConsulta(async () => {
    const [propias, documentos, prestamos, vista] = await Promise.all([
      listarTodo(servicios.solicitudes, { filtros: { solicitanteId: usuario.id } }),
      listarTodo(servicios.documentos),
      listarTodo(servicios.prestamos),
      cargarVistaDeLaGerencia(servicios, usuario),
    ])
    const enCalidad = new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
    const recientes = [...propias].sort((a, b) => b.fechaRecepcion.localeCompare(a.fechaRecepcion)).slice(0, 5)
    const activos = prestamos.filter((p) => p.solicitanteId === usuario.id && prestamoEstaAbierto(p))
    const concluidas = propias.filter((s) => s.estado === 'completada').length
    const enProceso = propias.filter((s) => s.estado !== 'completada' && s.estado !== 'cancelada').length
    return { recientes, enCalidad, activos, concluidas, enProceso, documentos, enGerencia: vista.archivadosQueVe, gerenciaId: vista.gerenciaId }
  }, `inicio-usuario:${usuario.id}`)

  const gerenciaPropia = useMemo(() => {
    const id = consulta.datos?.gerenciaId
    return id ? rutaGerencia(id, gerencias) : ''
  }, [consulta.datos?.gerenciaId, gerencias])

  return (
    <div className="space-y-5">
      <BienvenidaDelInicio
        nombre={usuario.nombre}
        rol={ETIQUETAS_ROL[rol]}
        descripcion="Registre nuevas entregas documentales, haga seguimiento a sus solicitudes enviadas y consulte el archivo de su gerencia."
        etiquetaSuperior={`Sistema de Gestión de Archivo${gerenciaPropia ? ` · ${gerenciaPropia}` : ''}`}
        compacta
        conAccesosComunes={false}
        acciones={
          <>
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'nueva-solicitud' })}>
                <Plus aria-hidden />
                Nueva Entrega Documental
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'busqueda' })}>
                <Search aria-hidden />
                Buscar en Archivo
              </Link>
            </Button>
          </>
        }
      />

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {({ recientes, enCalidad, activos, concluidas, enProceso, enGerencia }) => (
          <>
            <section aria-label="Mis números" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Cifra titulo="Mis Entregas en Proceso" valor={enProceso} ayuda="En curso dentro del flujo de Archivo" />
              <Cifra titulo="Mis Entregas Concluidas" valor={concluidas} ayuda="Disponibles en repositorio documental" />
              <Cifra titulo="Mis Préstamos Activos" valor={activos.length} ayuda="Solicitudes y préstamos físicos vigentes" />
              <Cifra titulo="Documentos de mi Gerencia" valor={enGerencia} ayuda={`Consultables en ${gerenciaPropia || 'su gerencia'}`} />
            </section>

            <div className="grid gap-4 lg:grid-cols-3">
              <section aria-label="Mis solicitudes de entrega" className="min-h-[30rem] overflow-hidden rounded-xl border bg-card lg:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-2 p-5 pb-3">
                  <div>
                    <h2 className="text-lg font-semibold">Mis Solicitudes de Entrega</h2>
                    <p className="text-sm text-muted-foreground">Estado actual de las entregas generadas por usted.</p>
                  </div>
                  <Link to={rutaDe({ pantallaId: 'entrega-documental' })} className="text-sm font-medium text-primary hover:underline">
                    Ver Entrega Documental
                  </Link>
                </div>
                {recientes.length === 0 ? (
                  <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">Todavía no ha registrado entregas. Pulse «Nueva Entrega Documental» para empezar.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                          {['Cód. Solicitud', 'Descripción', 'Origen', 'Etapa', 'Actualizado'].map((t) => (
                            <th key={t} scope="col" className="px-5 py-2.5">
                              {t}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {recientes.map((s) => {
                          const etapa = ETAPAS.find((e) => e.id === etapaDe(s, enCalidad))
                          const Icono = etapa?.icono
                          const tipos = s.tipoDocumentalIds.map((id) => tiposDocumentales.find((t) => t.id === id)?.nombre).filter(Boolean).join(', ')
                          return (
                            <tr key={s.id} className="border-b last:border-0">
                              <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                              <td className="min-w-56 px-5 py-3">
                                <span className="block max-w-72 truncate font-medium">{tipos || 'Sin tipo documental'}</span>
                                <span className="text-xs text-muted-foreground">{s.cantidadDocumentos} documentos</span>
                              </td>
                              <td className="px-5 py-3">
                                <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${COLOR_ORIGEN[s.formato]}`}>
                                  <FileText className="size-3.5" aria-hidden />
                                  {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                                </span>
                              </td>
                              <td className="px-5 py-3">
                                <span className={`inline-flex items-center gap-1.5 font-medium ${etapa ? COLOR_ETAPA[etapa.id] : 'text-muted-foreground'}`}>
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

              <section aria-label="Mis préstamos físicos" className="min-h-[30rem] overflow-hidden rounded-xl border bg-card">
                <div className="flex items-center justify-between gap-3 border-b p-5">
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <HandHelping className="size-5 text-primary" aria-hidden />
                    Mis Préstamos Físicos
                  </h2>
                  <span className="font-mono text-xs text-muted-foreground">{activos.length} activos</span>
                </div>
                {activos.length === 0 ? (
                  <div className="flex flex-col items-center px-5 py-24 text-center">
                    <CheckCircle2 className="mb-3 size-9 text-primary" aria-hidden />
                    <p className="text-sm font-medium">No tiene préstamos físicos activos</p>
                    <p className="mt-2 text-xs text-muted-foreground">Cuando necesite documentos en físico, puede agregarlos a su cesta desde Búsqueda.</p>
                    <Link to={rutaDe({ pantallaId: 'busqueda' })} className="mt-4 text-sm font-medium text-primary hover:underline">
                      Ir a Búsqueda →
                    </Link>
                  </div>
                ) : (
                  <ul className="divide-y">
                    {activos.map((p) => (
                      <li key={p.id} className="px-5 py-3 text-sm">
                        <p className="font-mono text-xs font-semibold text-primary">{p.codigo}</p>
                        <p className="truncate font-medium">{consulta.datos?.documentos.find((d) => d.id === p.items[0]?.documentoId)?.titulo ?? 'Documento'}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.items.length} {p.items.length === 1 ? 'documento' : 'documentos'} · {p.estado === 'entregado' ? 'Prestado' : p.estado === 'preparando' ? 'Preparando' : 'Solicitado'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </EstadoBloque>
    </div>
  )
}
