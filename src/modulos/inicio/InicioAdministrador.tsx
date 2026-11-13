import { Archive, ClipboardCheck, FileText, Inbox, Layers, Monitor, ScanLine, Settings2, type LucideIcon } from 'lucide-react'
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
import type { Documento, Solicitud } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import { useSesion } from '@/sesion/sesion'

const dos = (n: number) => String(n).padStart(2, '0')

type Etapa = 'ingreso' | 'procesamiento' | 'calidad' | 'digitalizacion' | 'archivo'

export const ETAPAS: { id: Etapa; titulo: string; ayuda: string; icono: LucideIcon; barra: string }[] = [
  { id: 'ingreso', titulo: '01. Ingreso', ayuda: 'Solicitud registrada o recolección pendiente', icono: Inbox, barra: 'bg-sky-600' },
  { id: 'procesamiento', titulo: '02. Procesamiento', ayuda: 'Clasificación y carga de metadatos', icono: Layers, barra: 'bg-teal-500' },
  { id: 'calidad', titulo: '03. Control de calidad', ayuda: 'Verificación de campos y legibilidad', icono: ClipboardCheck, barra: 'bg-amber-500' },
  { id: 'digitalizacion', titulo: '04. Digitalización', ayuda: 'Escaneo y limpieza de las imágenes', icono: ScanLine, barra: 'bg-sky-500' },
  { id: 'archivo', titulo: '05. Archivo', ayuda: 'Resguardo definitivo y disponible para consulta', icono: Archive, barra: 'bg-primary' },
]

/** En qué etapa del flujo está una solicitud. Calidad no es un estado de la solicitud: sale de sus documentos. */
export function etapaDe(solicitud: Solicitud, enCalidad: ReadonlySet<string>): Etapa | null {
  switch (solicitud.estado) {
    case 'enviada':
    case 'recibida':
      return 'ingreso'
    case 'asignada':
    case 'en_proceso':
      return 'procesamiento'
    case 'en_digitalizacion':
      return enCalidad.has(solicitud.id) ? 'calidad' : 'digitalizacion'
    case 'completada':
      return 'archivo'
    default:
      return null
  }
}

function resumir(solicitudes: readonly Solicitud[], documentos: readonly Documento[]) {
  const enCalidad = new Set(documentos.filter((d) => d.estado === 'en_calidad').map((d) => d.solicitudId))
  const porEtapa: Record<Etapa, number> = { ingreso: 0, procesamiento: 0, calidad: 0, digitalizacion: 0, archivo: 0 }
  for (const s of solicitudes) {
    const etapa = etapaDe(s, enCalidad)
    if (etapa) porEtapa[etapa] += 1
  }
  const ingreso = solicitudes.filter((s) => etapaDe(s, enCalidad) === 'ingreso')
  return {
    porEtapa,
    enCalidad,
    fisicas: ingreso.filter((s) => s.formato !== 'digital').length,
    digitales: ingreso.filter((s) => s.formato === 'digital').length,
    publicados: documentos.filter((d) => d.estado === 'publicado').length,
  }
}

/**
 * Inicio del Administrador: bienvenida con accesos a lo que administra, cuatro números del flujo, las cinco etapas con cuántas
 * solicitudes hay en cada una y las solicitudes más recientes. El administrador solo mira el flujo: no lo opera.
 */
export function InicioAdministrador() {
  const { usuario } = useSesion()
  const { gerencias, usuarios } = useDatosComunes()
  const consulta = useConsulta(async () => {
    const [solicitudes, documentos] = await Promise.all([
      listarTodo(servicios.solicitudes, { orden: { campo: 'fechaRecepcion', direccion: 'desc' } }),
      listarTodo(servicios.documentos),
    ])
    return { solicitudes, documentos }
  }, 'inicio-administrador')

  const resumen = useMemo(() => (consulta.datos ? resumir(consulta.datos.solicitudes, consulta.datos.documentos) : null), [consulta.datos])
  const nombreDe = (id: string | null) => (id ? (usuarios.find((u) => u.id === id)?.nombre ?? 'Usuario desconocido') : 'Pendiente de asignar')

  const contadores = resumen
    ? [
        { etiqueta: 'Solicitudes en ingreso', valor: resumen.porEtapa.ingreso, ayuda: `${resumen.fisicas} físicas por recoger · ${resumen.digitales} digitales` },
        { etiqueta: 'En proceso y control', valor: resumen.porEtapa.procesamiento + resumen.porEtapa.calidad, ayuda: 'Registro y revisión de calidad' },
        { etiqueta: 'En digitalización', valor: resumen.porEtapa.digitalizacion, ayuda: 'Solicitudes en escaneo y limpieza' },
        { etiqueta: 'Documentos publicados', valor: resumen.publicados, ayuda: 'Visibles y con código de barras' },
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
            <p className="mt-1 text-sm text-muted-foreground">Configuración de tipos documentales, campos, usuarios, reportes y gerencias.</p>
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

              <section aria-label="Etapas del flujo documental" className="rounded-xl border bg-card p-5">
                <h2 className="text-lg font-semibold">Etapas del flujo documental</h2>
                <p className="text-sm text-muted-foreground">Trazabilidad continua desde la recepción de la solicitud hasta su archivo definitivo.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {ETAPAS.map(({ id, titulo, ayuda, icono: Icono, barra }) => {
                    const total = Object.values(resumen.porEtapa).reduce((a, b) => a + b, 0) || 1
                    return (
                      <div key={id} className="rounded-lg border p-4">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-primary">
                          <Icono className="size-4" aria-hidden />
                          {titulo}
                        </p>
                        <p className="mt-2 flex items-baseline justify-between">
                          <span className="font-mono text-3xl font-semibold tabular-nums">{dos(resumen.porEtapa[id])}</span>
                          <span className="text-xs text-muted-foreground">solicitudes</span>
                        </p>
                        <div className="mt-3 h-1.5 rounded-full bg-muted" aria-hidden>
                          <div className={`h-full rounded-full ${barra}`} style={{ width: `${(resumen.porEtapa[id] / total) * 100}%` }} />
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">{ayuda}</p>
                      </div>
                    )
                  })}
                </div>
              </section>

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
