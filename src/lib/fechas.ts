/**
 * Las fechas viajan en ISO y se muestran en día/mes/año. Se trabaja con el texto,
 * sin pasar por `Date`, para que la zona horaria nunca cambie el día.
 */
export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return '—'
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!coincidencia) return '—'
  const [, anio, mes, dia] = coincidencia
  return `${dia}/${mes}/${anio}`
}

/** Convierte `dd/mm/aaaa` o `ddmmaaaa`, lo que escribe la gente, a ISO. `null` si no es una fecha real. */
export function interpretarFecha(texto: string): string | null {
  const entrada = texto.trim()
  const soloDigitos = /^(\d{2})(\d{2})(\d{4})$/.exec(entrada)
  const coincidencia = soloDigitos ?? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(entrada)
  if (!coincidencia) return null
  const [, dia = '', mes = '', anio = ''] = coincidencia
  const iso = `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
  const fecha = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === iso ? iso : null
}

/** Inserta automáticamente las barras al escribir día, mes y año solo con dígitos. */
export function formatearEntradaFecha(texto: string): string {
  const fecha = interpretarFecha(texto)
  if (fecha) return formatearFecha(fecha)

  const entradaIso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim())
  if (entradaIso) {
    const [, anio = '', mes = '', dia = ''] = entradaIso
    const fechaIso = interpretarFecha(`${dia}/${mes}/${anio}`)
    if (fechaIso) return formatearFecha(fechaIso)
  }

  const digitos = texto.replace(/\D/g, '').slice(0, 8)
  const dia = digitos.slice(0, 2)
  const mes = digitos.slice(2, 4)
  const anio = digitos.slice(4)
  if (digitos.length < 2) return dia
  if (digitos.length === 2) return `${dia}/`
  if (digitos.length < 4) return `${dia}/${mes}`
  if (digitos.length === 4) return `${dia}/${mes}/`
  return `${dia}/${mes}/${anio}`
}

/** Día y mes, para espacios chicos como el eje de un gráfico. */
export function formatearDiaMes(iso: string): string {
  return formatearFecha(iso).slice(0, 5)
}

const MS_POR_DIA = 86_400_000
const aMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
const aIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function sumarDias(iso: string, dias: number): string {
  return aIso(aMs(iso) + dias * MS_POR_DIA)
}

/** Si el mes de destino no tiene ese día, usa su último día. */
export function sumarMeses(iso: string, meses: number): string {
  const base = new Date(aMs(iso))
  const dia = base.getUTCDate()
  const destino = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + meses, 1))
  const ultimoDia = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate()
  destino.setUTCDate(Math.min(dia, ultimoDia))
  return aIso(destino.getTime())
}

export function diferenciaDias(desde: string, hasta: string): number {
  return Math.round((aMs(hasta) - aMs(desde)) / MS_POR_DIA)
}

/** Lunes de la semana de esa fecha. */
export function inicioSemana(iso: string): string {
  const diaSemana = new Date(aMs(iso)).getUTCDay()
  return sumarDias(iso, -((diaSemana + 6) % 7))
}

export function formatearFechaHora(iso: string | null | undefined): string {
  const fecha = formatearFecha(iso)
  const coincidencia = /T(\d{2}:\d{2})/.exec(iso ?? '')
  return coincidencia ? `${fecha} ${coincidencia[1]}` : fecha
}

/** Fecha de hoy en zona America/La_Paz, en formato YYYY-MM-DD. */
export function fechaLocalHoy(): string {
  return new Intl.DateTimeFormat('sv', { timeZone: 'America/La_Paz' }).format(new Date())
}

/** Fecha y hora de este momento en zona America/La_Paz, como `AAAA-MM-DDTHH:MM:SS`. */
export function ahoraLocalISO(instante: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat('sv', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(instante)
  return partes.replace(' ', 'T')
}
