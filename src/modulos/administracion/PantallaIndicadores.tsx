import { BarChart3, Building2, Clock, FileSpreadsheet, Printer, Users, type LucideIcon } from 'lucide-react'
import { cloneElement, useEffect, useMemo, useState, type ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { CampoFecha } from '@/components/comunes/CampoFecha'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { SelectorGerencia } from '@/components/comunes/SelectorGerencia'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { ahoraLocalISO, formatearFechaHora } from '@/lib/fechas'
import { formatearDecimal, formatearEntero } from '@/lib/numeros'
import { ETIQUETAS_ROL, type Rol } from '@/modelo'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes } from '@/sesion/datos-comunes'
import {
  cargaPorResponsable,
  FILTROS_INDICADORES_VACIOS,
  matrizDeReporte,
  nombreDeArchivo,
  origenPorMes,
  resumenDeFiltros,
  tiemposPorEtapa,
  volumenPorGerencia,
} from './indicadores'

type Reporte = 'volumen' | 'tiempos' | 'origen' | 'carga'

const REPORTES: { id: Reporte; titulo: string; descripcion: string; icono: LucideIcon }[] = [
  { id: 'volumen', titulo: 'Volumen documental por gerencia', descripcion: 'Documentos ingresados, digitalizados y archivados según gerencia propietaria y tipo documental.', icono: Building2 },
  { id: 'tiempos', titulo: 'Tiempos de atención por etapa', descripcion: 'Cuántos días pasan entre Ingreso, Procesamiento, Control de Calidad, Digitalización y Archivo.', icono: Clock },
  { id: 'origen', titulo: 'Distribución origen físico vs digital', descripcion: 'Comparativo mensual de entregas digitales directas frente a recolecciones físicas.', icono: BarChart3 },
  { id: 'carga', titulo: 'Carga operativa por responsable', descripcion: 'Seguimiento de solicitudes y documentos de cada colaborador y auxiliar de archivo.', icono: Users },
]

const VERDE = 'var(--primary)'
const AZUL = '#0ea5e9'
const AMBAR = '#f59e0b'
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const nombreDelMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1] ?? mes.slice(5, 7)} ${mes.slice(0, 4)}`
const TODOS = '__todos__'

interface Tabla {
  encabezados: string[]
  /** Lo que se ve en pantalla. */
  filas: (string | number)[][]
  /** Lo que se descarga: los números sin dar formato. */
  filasDescarga: (string | number)[][]
}

/**
 * «Reportes e indicadores de gestión»: cuatro reportes con los datos reales del flujo, con filtros de fechas, gerencia y tipo, un
 * gráfico y una tabla. Cada uno se descarga en Excel, o se imprime (o guarda como PDF) con su gráfico.
 */
export function PantallaIndicadores() {
  const { gerencias, tiposDocumentales, usuarios } = useDatosComunes()
  const [reporte, setReporte] = useState<Reporte>('volumen')
  const [filtros, setFiltros] = useState(FILTROS_INDICADORES_VACIOS)
  // Mientras se imprime, los gráficos se dibujan con el ancho de la hoja: si no, salen cortados o muy chicos.
  const [imprimiendo, setImprimiendo] = useState(false)
  useEffect(() => {
    const terminar = () => setImprimiendo(false)
    window.addEventListener('afterprint', terminar)
    return () => window.removeEventListener('afterprint', terminar)
  }, [])
  const cambiar = (cambio: Partial<typeof filtros>) => setFiltros((f) => ({ ...f, ...cambio }))

  const consulta = useConsulta(async () => {
    const [solicitudes, documentos, historial] = await Promise.all([listarTodo(servicios.solicitudes), listarTodo(servicios.documentos), listarTodo(servicios.historial)])
    return { solicitudes, documentos, historial }
  }, 'indicadores')

  const tipoNombre = (id: string) => tiposDocumentales.find((t) => t.id === id)?.nombre ?? id
  const definicion = REPORTES.find((r) => r.id === reporte)!

  const datos = useMemo(() => {
    if (!consulta.datos) return null
    const { solicitudes, documentos, historial } = consulta.datos
    return {
      volumen: volumenPorGerencia(documentos, gerencias, filtros),
      tiempos: tiemposPorEtapa(solicitudes, documentos, historial, gerencias, filtros),
      origen: origenPorMes(solicitudes, gerencias, filtros),
      carga: cargaPorResponsable(solicitudes, documentos, usuarios, (rol) => ETIQUETAS_ROL[rol as Rol] ?? rol, gerencias, filtros),
    }
  }, [consulta.datos, gerencias, usuarios, filtros])

  const tabla: Tabla | null = useMemo(() => {
    if (!datos) return null
    switch (reporte) {
      case 'volumen':
        return {
          encabezados: ['Gerencia', 'Ingresados', 'Digitalizados', 'Archivados'],
          filas: datos.volumen.map((f) => [f.gerencia, formatearEntero(f.ingresados), formatearEntero(f.digitalizados), formatearEntero(f.archivados)]),
          filasDescarga: datos.volumen.map((f) => [f.gerencia, f.ingresados, f.digitalizados, f.archivados]),
        }
      case 'tiempos':
        return {
          encabezados: ['Etapa', 'Qué mide', 'Casos medidos', 'Promedio (días)', 'Mediana (días)', 'Mínimo (días)', 'Máximo (días)'],
          filas: datos.tiempos.map((f) => [f.etapa, f.mide, f.muestras, ...[f.promedio, f.mediana, f.minimo, f.maximo].map((v) => (v === null ? '—' : formatearDecimal(v)))]),
          filasDescarga: datos.tiempos.map((f) => [f.etapa, f.mide, f.muestras, ...[f.promedio, f.mediana, f.minimo, f.maximo].map((v) => (v === null ? '' : Math.round(v * 100) / 100))]),
        }
      case 'origen':
        return {
          encabezados: ['Mes', 'Físicas', 'Digitales', 'Total', '% digital'],
          filas: datos.origen.map((f) => [nombreDelMes(f.mes), f.fisico, f.digital, f.total, `${f.porcentajeDigital}%`]),
          filasDescarga: datos.origen.map((f) => [f.mes, f.fisico, f.digital, f.total, f.porcentajeDigital]),
        }
      case 'carga':
        return {
          encabezados: ['Responsable', 'Rol', 'Solicitudes activas', 'Documentos guardados', 'En borrador', 'Devueltos', 'Publicados'],
          filas: datos.carga.map((f) => [f.responsable, f.rol, f.solicitudesActivas, f.documentos, f.enBorrador, f.devueltos, f.publicados]),
          filasDescarga: datos.carga.map((f) => [f.responsable, f.rol, f.solicitudesActivas, f.documentos, f.enBorrador, f.devueltos, f.publicados]),
        }
    }
  }, [datos, reporte])

  const resumen = resumenDeFiltros(filtros, gerencias, tipoNombre)
  const armarMatriz = () => matrizDeReporte(definicion.titulo, resumen, formatearFechaHora(ahoraLocalISO()), tabla!.encabezados, tabla!.filasDescarga)

  async function descargarExcel() {
    if (!tabla) return
    const XLSX = await import('xlsx')
    const libro = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(armarMatriz()), 'Reporte')
    XLSX.writeFile(libro, `${nombreDeArchivo(definicion.titulo)}.xlsx`)
    toast.success('Se descargó el reporte en Excel.')
  }

  function imprimir() {
    setImprimiendo(true)
    // Se espera a que el gráfico se vuelva a dibujar con el ancho de la hoja antes de abrir la impresión.
    window.setTimeout(() => window.print(), 300)
  }

  const hayDatos = (tabla?.filas.length ?? 0) > 0

  return (
    <div className="space-y-6">
      {/* La hoja se imprime horizontal, para que los gráficos y las tablas anchas quepan. */}
      {imprimiendo && <style>{'@media print { @page { size: A4 landscape; margin: 12mm } }'}</style>}
      <div className="print:hidden">
        <p className="text-xs font-medium tracking-widest text-amber-700 uppercase dark:text-amber-500">Gestión</p>
        <h1 tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight outline-none">
          Reportes e indicadores de gestión
        </h1>
        <p className="text-sm text-muted-foreground">Elige un reporte, ajusta los filtros y descárgalo o imprímelo. Usa los datos reales del flujo.</p>
      </div>

      <section className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden" aria-label="Filtros">
        <div className="space-y-1.5">
          <Label htmlFor="ind-desde">Desde</Label>
          <CampoFecha id="ind-desde" valor={filtros.desde} alCambiar={(iso) => cambiar({ desde: iso || '' })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ind-hasta">Hasta</Label>
          <CampoFecha id="ind-hasta" valor={filtros.hasta} alCambiar={(iso) => cambiar({ hasta: iso || '' })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ind-gerencia">Gerencia (con sus subáreas)</Label>
          <SelectorGerencia id="ind-gerencia" gerencias={gerencias} valor={filtros.gerenciaId || null} alCambiar={(id) => cambiar({ gerenciaId: id ?? '' })} textoVacio="Todas las gerencias" permiteVaciar />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ind-tipo">Tipo documental</Label>
          <Select value={filtros.tipoDocumentalId || TODOS} onValueChange={(v) => cambiar({ tipoDocumentalId: v === TODOS ? '' : v })} disabled={reporte !== 'volumen'}>
            <SelectTrigger id="ind-tipo" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los tipos</SelectItem>
              {tiposDocumentales.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {reporte !== 'volumen' && <p className="text-xs text-muted-foreground">Solo aplica al volumen documental.</p>}
        </div>
      </section>

      <div role="tablist" aria-label="Reportes" className="grid gap-4 sm:grid-cols-2 print:hidden">
        {REPORTES.map(({ id, titulo, descripcion, icono: Icono }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={reporte === id}
            onClick={() => setReporte(id)}
            className={`flex gap-4 rounded-xl border bg-card p-5 text-left transition-colors hover:border-primary/50 ${reporte === id ? 'border-primary ring-1 ring-primary' : ''}`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icono className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block font-semibold">{titulo}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{descripcion}</span>
            </span>
          </button>
        ))}
      </div>

      <EstadoBloque consulta={consulta} esqueleto={<Skeleton className="h-80 w-full rounded-xl" role="status" aria-label="Cargando" />}>
        {() =>
          datos &&
          tabla && (
            <section className="space-y-5 rounded-xl border bg-card p-6" aria-label={definicion.titulo}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{definicion.titulo}</h2>
                  <p className="text-sm text-muted-foreground">Filtros: {resumen}.</p>
                </div>
                <div className="flex flex-wrap gap-2 print:hidden">
                  <Button type="button" variant="outline" size="sm" disabled={!hayDatos} onClick={() => void descargarExcel()}>
                    <FileSpreadsheet aria-hidden />
                    Descargar Excel
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={!hayDatos} onClick={imprimir}>
                    <Printer aria-hidden />
                    Imprimir / PDF
                  </Button>
                </div>
              </div>

              {!hayDatos ? (
                <p role="status" className="rounded-lg border bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
                  No hay datos con estos filtros. Prueba con otro rango de fechas o con todas las gerencias.
                </p>
              ) : (
                <>
                  <Grafico reporte={reporte} datos={datos} ancho={imprimiendo ? ANCHO_DE_LA_HOJA : undefined} />
                  {reporte === 'tiempos' && (
                    <p className="text-xs text-muted-foreground">
                      Es una aproximación: se calcula con los hitos que quedaron registrados en el Historial, y solo cuentan los casos que tienen los dos extremos de cada etapa.
                      Archivo es el final del recorrido, por eso no tiene duración.
                    </p>
                  )}
                  <div className="overflow-x-auto rounded-lg border print:overflow-visible print:break-inside-avoid">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                          {tabla.encabezados.map((t, i) => (
                            <th key={t} scope="col" className={`px-4 py-2.5 ${i > 0 && reporte !== 'tiempos' && reporte !== 'carga' ? 'text-right' : ''}`}>
                              {t}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {tabla.filas.map((fila, i) => (
                          <tr key={i} className="border-t">
                            {fila.map((celda, j) => (
                              <td key={j} className={`px-4 py-2.5 ${j > 0 && reporte !== 'tiempos' && reporte !== 'carga' ? 'text-right tabular-nums' : ''} ${j === 0 ? 'font-medium' : ''}`}>
                                {celda}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          )
        }
      </EstadoBloque>
    </div>
  )
}

const EJE = { fill: 'var(--muted-foreground)', fontSize: 12 }
/** Ancho útil de una hoja A4 horizontal, en píxeles. */
const ANCHO_DE_LA_HOJA = 980

function Marco({ ancho, alto, children }: { ancho: number | undefined; alto: number; children: ReactElement<{ width?: number; height?: number }> }) {
  if (ancho) return <div className="print:break-inside-avoid">{cloneElement(children, { width: ancho, height: alto })}</div>
  return (
    <ResponsiveContainer width="100%" height="100%">
      {children}
    </ResponsiveContainer>
  )
}

interface DatosDeIndicadores {
  volumen: ReturnType<typeof volumenPorGerencia>
  tiempos: ReturnType<typeof tiemposPorEtapa>
  origen: ReturnType<typeof origenPorMes>
  carga: ReturnType<typeof cargaPorResponsable>
}

function Grafico({ reporte, datos, ancho }: { reporte: Reporte; datos: DatosDeIndicadores; ancho: number | undefined }) {
  const comun = { margin: { top: 8, right: 16, bottom: 0, left: 0 } }
  const rejilla = <CartesianGrid vertical={false} stroke="var(--border)" />
  const tip = <Tooltip cursor={{ fill: 'var(--muted)' }} />
  const leyenda = <Legend verticalAlign="top" height={32} />

  if (reporte === 'volumen') {
    const alto = Math.max(220, datos.volumen.length * 56 + 60)
    return (
      <div style={{ height: alto }} role="img" aria-label="Documentos ingresados, digitalizados y archivados por gerencia">
        <Marco ancho={ancho} alto={alto}>
          <BarChart data={datos.volumen} layout="vertical" margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" allowDecimals={false} tick={EJE} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="gerencia" width={170} tick={EJE} tickLine={false} axisLine={false} />
            {tip}
            {leyenda}
            <Bar dataKey="ingresados" name="Ingresados" fill={AZUL} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
            <Bar dataKey="digitalizados" name="Digitalizados" fill={AMBAR} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
            <Bar dataKey="archivados" name="Archivados" fill={VERDE} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
          </BarChart>
        </Marco>
      </div>
    )
  }
  if (reporte === 'tiempos') {
    const filas = datos.tiempos.map((f) => ({ etapa: f.etapa, promedio: f.promedio === null ? 0 : Math.round(f.promedio * 100) / 100 }))
    return (
      <div style={{ height: 240 }} role="img" aria-label="Días promedio de cada etapa">
        <Marco ancho={ancho} alto={240}>
          <BarChart data={filas} {...comun}>
            {rejilla}
            <XAxis dataKey="etapa" tick={EJE} tickLine={false} axisLine={{ stroke: 'var(--border)' }} />
            <YAxis tick={EJE} tickLine={false} axisLine={false} width={44} label={{ value: 'días', angle: -90, position: 'insideLeft', fill: 'var(--muted-foreground)', fontSize: 12 }} />
            {tip}
            <Bar dataKey="promedio" name="Promedio (días)" fill={VERDE} radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} />
          </BarChart>
        </Marco>
      </div>
    )
  }
  if (reporte === 'origen') {
    const filas = datos.origen.map((f) => ({ mes: nombreDelMes(f.mes), fisico: f.fisico, digital: f.digital }))
    return (
      <div style={{ height: 260 }} role="img" aria-label="Entregas físicas y digitales por mes">
        <Marco ancho={ancho} alto={260}>
          <BarChart data={filas} {...comun}>
            {rejilla}
            <XAxis dataKey="mes" tick={EJE} tickLine={false} axisLine={{ stroke: 'var(--border)' }} />
            <YAxis allowDecimals={false} tick={EJE} tickLine={false} axisLine={false} width={36} />
            {tip}
            {leyenda}
            <Bar dataKey="fisico" name="Físicas" stackId="origen" fill={AMBAR} maxBarSize={48} isAnimationActive={false} />
            <Bar dataKey="digital" name="Digitales" stackId="origen" fill={VERDE} radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} />
          </BarChart>
        </Marco>
      </div>
    )
  }
  const alto = Math.max(220, datos.carga.length * 56 + 60)
  return (
    <div style={{ height: alto }} role="img" aria-label="Solicitudes activas y documentos guardados por responsable">
      <Marco ancho={ancho} alto={alto}>
        <BarChart data={datos.carga} layout="vertical" margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} tick={EJE} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="responsable" width={150} tick={EJE} tickLine={false} axisLine={false} />
          {tip}
          {leyenda}
          <Bar dataKey="solicitudesActivas" name="Solicitudes activas" fill={AZUL} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
          <Bar dataKey="documentos" name="Documentos guardados" fill={VERDE} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
        </BarChart>
      </Marco>
    </div>
  )
}
