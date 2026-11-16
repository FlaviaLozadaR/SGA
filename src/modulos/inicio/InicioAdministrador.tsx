import { FileText, Inbox, Monitor, Settings2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ETIQUETAS_FORMATO_SOLICITUD } from '@/lib/etiquetas'
import { formatearFecha } from '@/lib/fechas'
import { rutaGerencia } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'
import { archivadosDelMes, dos, ETAPAS, etapaDe, resumir, textosDelFlujo } from './etapas'
import { EtapasDelFlujo } from './InicioFlujo'

/**
 * Inicio del Administrador: bienvenida con accesos a lo que administra, cuatro números del flujo, las cinco etapas con cuántas
 * solicitudes hay en cada una y las solicitudes más recientes. El administrador solo mira el flujo: no lo opera.
 */
export function InicioAdministrador() {
  const { usuario } = useSesion()
  const { gerencias, usuarios, configuracion } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, lotes] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
      listarTodo(servicios.documentos),
      listarTodo(servicios.lotes),
    ])
    return { solicitudes, documentos, lotes }
  }, 'inicio-administrador')

  const resumen = useMemo(() => (consulta.datos ? resumir(consulta.datos.solicitudes, consulta.datos.documentos) : null), [consulta.datos])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')

  const archivados = consulta.datos ? archivadosDelMes(consulta.datos.lotes, consulta.datos.documentos, configuracion.fechaReferencia) : null
  const textos = resumen && archivados ? textosDelFlujo(resumen, archivados) : null
  const contadores =
    resumen && archivados && textos
      ? [
          { etiqueta: 'Solicitudes en ingreso', valor: resumen.porEtapa.ingreso, ayuda: textos.ingreso },
          { etiqueta: 'En proceso y control', valor: resumen.porEtapa.procesamiento + resumen.porEtapa.calidad, ayuda: textos.procesoYControl },
          { etiqueta: 'En digitalización', valor: resumen.porEtapa.digitalizacion, ayuda: textos.digitalizacion },
          { etiqueta: 'Archivados este mes', valor: archivados.total, ayuda: textos.archivados },
        ]
      : []

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="h-1.5 bg-gradient-to-r from-primary via-primary to-amber-400" aria-hidden />
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Sistema de Gestión de Archivo · Administrador</p>
            <h1 tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight outline-none">
              Bienvenido, {usuario.nombre}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Configuración de tipos documentales, campos, usuarios y gerencias.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={rutaDe({ pantallaId: 'entrega-documental' })}>
                <Inbox aria-hidden />
                Entrega documental
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'entrega-documentos' })}>
                <Monitor aria-hidden />
                Entrega de documentos
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={rutaDe({ pantallaId: 'catalogo-campos' })}>
                <Settings2 aria-hidden />
                Catálogo de campos
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() =>
          resumen && (
            <>
              <section aria-label="Contadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {contadores.map((c) => (
                  <div key={c.etiqueta} className="rounded-xl border bg-card p-5">
                    <p className="text-sm text-muted-foreground">{c.etiqueta}</p>
                    <p className="mt-2 font-mono text-4xl font-semibold tabular-nums">{dos(c.valor)}</p>
                    <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">{c.ayuda}</p>
                  </div>
                ))}
              </section>

              <EtapasDelFlujo resumen={resumen} />

              <section aria-label="Actividad reciente" className="rounded-xl border bg-card">
                <div className="p-5 pb-3">
                  <h2 className="text-lg font-semibold">Actividad reciente</h2>
                  <p className="text-sm text-muted-foreground">Las últimas solicitudes recibidas, con su etapa y su responsable.</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        {['Código solicitud', 'Solicitante', 'Origen', 'Gerencia', 'Etapa', 'Responsable'].map((t) => (
                          <th key={t} scope="col" className="px-5 py-2.5">
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {consulta.datos?.solicitudes.slice(0, 6).map((s) => {
                        const etapa = ETAPAS.find((e) => e.id === etapaDe(s, resumen.enCalidad))
                        return (
                          <tr key={s.id} className="border-b last:border-0">
                            <td className="px-5 py-3 font-mono text-xs font-semibold text-primary">{s.codigoGenerico}</td>
                            <td className="px-5 py-3">
                              <span className="block">{s.solicitante}</span>
                              <span className="text-xs text-muted-foreground">
                                {formatearEntero(s.cantidadDocumentos)} documentos · {formatearFecha(s.fechaRecepcion)}
                              </span>
                            </td>
                            <td className="px-5 py-3">
                              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                <FileText className="size-4" aria-hidden />
                                {ETIQUETAS_FORMATO_SOLICITUD[s.formato]}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-muted-foreground">{rutaGerencia(s.gerenciaId, gerencias)}</td>
                            <td className="px-5 py-3 font-medium text-primary">{etapa ? etapa.titulo.slice(4) : 'Cancelada'}</td>
                            <td className="px-5 py-3">{nombreDe(s.responsableId)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )
        }
      </EstadoBloque>
    </div>
  )
}
