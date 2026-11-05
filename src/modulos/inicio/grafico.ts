import { inicioSemana, sumarDias } from '@/lib/fechas'
import type { Lote, Rol } from '@/modelo'
import { lotesAprobados } from './pendientes'
import type { ContextoInicio, PuntoSemana, SerieSemanal } from './tipos'

type Metrica = (lote: Lote) => number

/** Suma por semana de aprobación, de lunes a domingo. Las semanas sin lotes valen 0. */
export function agruparPorSemana(lotes: readonly Lote[], hoy: string, semanas: number, metrica: Metrica): PuntoSemana[] {
  const ultima = inicioSemana(hoy)
  const puntos = Array.from({ length: semanas }, (_, i) => ({
    semana: sumarDias(ultima, (i - semanas + 1) * 7),
    valor: 0,
  }))
  const porSemana = new Map(puntos.map((punto) => [punto.semana, punto]))
  for (const lote of lotes) {
    if (!lote.fechaAprobado) continue
    const punto = porSemana.get(inicioSemana(lote.fechaAprobado))
    if (punto) punto.valor += metrica(lote)
  }
  return puntos
}

const SERIES: Partial<Record<Rol, { titulo: string; medida: string; metrica: Metrica }>> = {
  archivo_central: { titulo: 'Lotes aprobados por semana', medida: 'Lotes aprobados', metrica: () => 1 },
  produccion: {
    titulo: 'Documentos aprobados por semana',
    medida: 'Documentos aprobados',
    metrica: (lote) => lote.aprobados,
  },
  digitalizacion: { titulo: 'Páginas aprobadas por semana', medida: 'Páginas aprobadas', metrica: (lote) => lote.paginas },
  calidad: { titulo: 'Lotes aprobados por semana', medida: 'Lotes aprobados', metrica: () => 1 },
}

export const tieneGrafico = (rol: Rol) => rol in SERIES

export async function cargarSerieSemanal(ctx: ContextoInicio): Promise<SerieSemanal | null> {
  const serie = SERIES[ctx.rol]
  if (!serie) return null
  const lotes = await lotesAprobados(ctx)
  const { fechaReferencia, semanasGrafico } = ctx.configuracion
  return {
    titulo: serie.titulo,
    medida: serie.medida,
    puntos: agruparPorSemana(lotes, fechaReferencia, semanasGrafico, serie.metrica),
  }
}
