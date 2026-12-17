import { sumarDias } from './fechas'

/** Lo que necesita el calendario de los campos de fecha: meses en español y la rejilla de un mes, con lunes primero. */

export const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const

/** Lunes a domingo. */
export const DIAS_SEMANA_CORTOS = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'] as const

export interface DiaDelCalendario {
  iso: string
  /** Falso para los días de los meses vecinos que completan la primera y la última semana. */
  delMes: boolean
}

const dos = (numero: number) => String(numero).padStart(2, '0')

/** Año y mes (0 a 11) de una fecha ISO. */
export function mesDe(iso: string): { anio: number; mes: number } {
  return { anio: Number(iso.slice(0, 4)), mes: Number(iso.slice(5, 7)) - 1 }
}

/** El mes en seis semanas de siete días, de lunes a domingo, para que la rejilla no cambie de alto. */
export function semanasDelMes(anio: number, mes: number): DiaDelCalendario[][] {
  const primero = `${anio}-${dos(mes + 1)}-01`
  const diaSemana = new Date(`${primero}T00:00:00Z`).getUTCDay() // 0 = domingo
  const inicio = sumarDias(primero, -((diaSemana + 6) % 7))
  return Array.from({ length: 6 }, (_, semana) =>
    Array.from({ length: 7 }, (_, dia) => {
      const iso = sumarDias(inicio, semana * 7 + dia)
      return { iso, delMes: mesDe(iso).mes === mes }
    }),
  )
}

/** «10 de noviembre de 2026», para lectores de pantalla. */
export function fechaEnPalabras(iso: string): string {
  const { anio, mes } = mesDe(iso)
  return `${Number(iso.slice(8, 10))} de ${NOMBRES_MES[mes]} de ${anio}`
}
