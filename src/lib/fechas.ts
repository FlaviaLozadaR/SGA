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

export function formatearFechaHora(iso: string | null | undefined): string {
  const fecha = formatearFecha(iso)
  const coincidencia = /T(\d{2}:\d{2})/.exec(iso ?? '')
  return coincidencia ? `${fecha} ${coincidencia[1]}` : fecha
}
