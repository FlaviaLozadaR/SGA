/**
 * Lo que se muestra del historial, directo al grano: lo que se cambió varias veces (responsable, verificación, la misma
 * etiqueta impresa de nuevo) sale una sola vez, como quedó. No cambia lo guardado: solo lo que se lee.
 */
type Evento = { id: string; fecha: string; accion: string; entidad: string; entidadId: string; valorNuevo: string | null; detalle?: string }

const ASIGNAR_SOLICITUD = ['Asignó la solicitud', 'Reasignó la solicitud']
const ASIGNAR_PRESTAMO = ['Asignó el préstamo', 'Dejó el préstamo sin asignar']
const VERIFICAR = ['Verificó la solicitud en Control de Calidad', 'Quitó la verificación de Control de Calidad']
const ETIQUETA = 'Imprimió etiqueta'
const PREPARAR = 'Empezó a preparar el préstamo'

/** Los eventos que comparten clave se reemplazan unos a otros. */
function claveDe(e: Evento): string | null {
  const de = `${e.entidad}|${e.entidadId}`
  if (ASIGNAR_SOLICITUD.includes(e.accion)) return `responsable|${de}`
  if (VERIFICAR.includes(e.accion)) return `verificacion|${de}`
  // En el préstamo, `valorNuevo` es su código y en la etiqueta, el código impreso.
  if (ASIGNAR_PRESTAMO.includes(e.accion)) return `prestamo|${de}|${e.valorNuevo}`
  if (e.accion === ETIQUETA) return `etiqueta|${de}|${e.valorNuevo}`
  return null
}

/** Recibe los eventos del más antiguo al más nuevo y los devuelve en ese orden. */
export function sinRepetidos<E extends Evento>(eventos: readonly E[]): E[] {
  const ultimo = new Map<string, E>()
  for (const e of eventos) {
    const clave = claveDe(e)
    if (clave) ultimo.set(clave, e)
  }
  const preparados = new Set(eventos.filter((e) => e.accion === PREPARAR).map((e) => `prestamo|${e.entidad}|${e.entidadId}|${e.valorNuevo}`))
  return eventos.flatMap((e) => {
    if (e.accion === PREPARAR) {
      // Si después se cambió quién atiende, el paso dice quién lo tiene ahora.
      const asignado = ultimo.get(`prestamo|${e.entidad}|${e.entidadId}|${e.valorNuevo}`)
      return asignado && asignado.fecha > e.fecha && asignado.detalle?.startsWith('A ') ? [{ ...e, detalle: `Atiende ${asignado.detalle.slice(2)}` }] : [e]
    }
    const clave = claveDe(e)
    if (!clave) return [e]
    if (ultimo.get(clave) !== e || preparados.has(clave)) return []
    // Quitar la verificación o dejar sin asignar es volver a como estaba: no queda línea.
    if (e.accion === VERIFICAR[1] || e.accion === ASIGNAR_PRESTAMO[1]) return []
    if (e.accion === ETIQUETA) return [{ ...e, detalle: `Etiqueta ${e.valorNuevo}` }]
    if (e.accion === ASIGNAR_SOLICITUD[1]) return [{ ...e, accion: ASIGNAR_SOLICITUD[0]! }]
    return [e]
  })
}
