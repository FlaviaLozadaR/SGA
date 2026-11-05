import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EstadoBloque, TarjetaBloque } from '@/components/comunes/Bloque'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { formatearDiaMes, formatearFecha } from '@/lib/fechas'
import { formatearCompacto, formatearEntero } from '@/lib/numeros'
import { cargarSerieSemanal } from './grafico'
import type { ContextoInicio, PuntoSemana, SerieSemanal } from './tipos'

const ALTO_GRAFICO = 208

export function BloqueGrafico({ ctx, clave }: { ctx: ContextoInicio; clave: string }) {
  const consulta = useConsulta(() => cargarSerieSemanal(ctx), `grafico:${clave}`)
  const titulo = consulta.datos?.titulo ?? 'Aprobaciones por semana'
  return (
    <TarjetaBloque titulo={titulo}>
      <EstadoBloque
        consulta={consulta}
        esqueleto={<Skeleton className="w-full" style={{ height: ALTO_GRAFICO }} />}
        esVacio={(serie) => !serie || serie.puntos.every((punto) => punto.valor === 0)}
        mensajeVacio="No hubo aprobaciones en las últimas semanas."
      >
        {(serie) => (serie ? <Grafico serie={serie} /> : null)}
      </EstadoBloque>
    </TarjetaBloque>
  )
}

function resumir({ medida, puntos }: SerieSemanal): string {
  const total = puntos.reduce((suma, punto) => suma + punto.valor, 0)
  const mayor = puntos.reduce((max, punto) => (punto.valor > max.valor ? punto : max), puntos[0] as PuntoSemana)
  return `${medida}: ${formatearEntero(total)} en ${puntos.length} semanas (cada barra empieza el lunes indicado). La semana con más fue la del ${formatearFecha(mayor.semana)}, con ${formatearEntero(mayor.valor)}.`
}

function Grafico({ serie }: { serie: SerieSemanal }) {
  const resumen = resumir(serie)
  return (
    <figure className="space-y-3">
      <div style={{ height: ALTO_GRAFICO }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={serie.puntos} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} title={serie.titulo} desc={resumen}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="semana"
              tickFormatter={formatearDiaMes}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatearCompacto}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)' }}
              content={({ active, payload }) => {
                const punto = payload?.[0]?.payload as PuntoSemana | undefined
                if (!active || !punto) return null
                return (
                  <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
                    <p className="text-xs text-muted-foreground">Semana del {formatearFecha(punto.semana)}</p>
                    <p className="font-medium">
                      {formatearEntero(punto.valor)} {serie.medida.toLowerCase()}
                    </p>
                  </div>
                )
              }}
            />
            <Bar
              dataKey="valor"
              name={serie.medida}
              fill="var(--primary)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-xs text-muted-foreground">{resumen}</figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          Ver los datos en una tabla
        </summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{serie.titulo}</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="py-1 font-medium">
                Semana del
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                {serie.medida}
              </th>
            </tr>
          </thead>
          <tbody>
            {serie.puntos.map((punto) => (
              <tr key={punto.semana} className="border-b last:border-0">
                <td className="py-1 tabular-nums">{formatearFecha(punto.semana)}</td>
                <td className="py-1 text-right tabular-nums">{formatearEntero(punto.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
