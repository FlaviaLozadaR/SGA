import type { FechaISO, Id } from './comunes'
import type { Caja, EstadoCaja, ProcesoDeCaja } from './flujo'

/** Estados desde los que una caja pasa sola a «Aprobada» cuando todos sus documentos quedan publicados. */
export const ESTADOS_DE_CAJA_APROBABLES: readonly EstadoCaja[] = ['abierta', 'en_digitalizacion', 'en_calidad']


/** Lo que escribe quien crea una caja. El número de 9 dígitos lo genera el sistema. */
export interface DatosCaja {
  /** El número lo escribe quien crea la caja (el sistema no lo asigna por ahora). Vacío: el sistema pone uno de 9 dígitos. */
  numero?: string
  tipo: 'temporal' | 'definitiva'
  /** Si no se indica, sale del tipo. */
  proceso?: ProcesoDeCaja
  gerenciaId: Id
  ubicacion: string
  /** El código viejo de la caja, si tenía uno (por eso a veces se ven dos códigos). */
  codigoAnterior: string | null
  precinto1: string | null
  precinto2: string | null
  descripcion: string
  fechaRecepcion: FechaISO
}

export const FORMATO_NUMERO_CAJA = /^\d{9}$/

/** Prefijos de los números de ejemplo: las cajas temporales empiezan en 0130 y las definitivas en 02. */
const PREFIJO_POR_TIPO: Record<DatosCaja['tipo'], string> = { temporal: '0130', definitiva: '02' }

/**
 * El siguiente número libre de 9 dígitos para ese tipo. Los números se reciclan en el SGA real, pero
 * uno nuevo nunca reutiliza uno que todavía existe: el identificador interno de la caja es aparte.
 */
export function siguienteNumeroCaja(cajas: readonly Pick<Caja, 'numero'>[], tipo: DatosCaja['tipo']): string {
  const prefijo = PREFIJO_POR_TIPO[tipo]
  const usados = new Set(cajas.map((c) => c.numero))
  let mayor = cajas
    .filter((c) => FORMATO_NUMERO_CAJA.test(c.numero) && c.numero.startsWith(prefijo))
    .reduce((maximo, c) => Math.max(maximo, Number(c.numero)), Number(prefijo.padEnd(9, '0')))
  do {
    mayor += 1
  } while (usados.has(String(mayor).padStart(9, '0')))
  const numero = String(mayor).padStart(9, '0')
  if (numero.length > 9) throw new Error('Se agotaron los números de caja de 9 dígitos.')
  return numero
}

/**
 * Normaliza el nombre de un contenedor: quita espacios extremos y rellena con cero
 * los dígitos finales hasta mínimo 2 caracteres ("CD 5" → "CD 05", "5" → "05").
 */
export function normalizarContenedor(s: string | null | undefined): string | null {
  const trimmed = (s ?? '').trim()
  if (trimmed === '') return null
  return trimmed.replace(/\d+$/, (m) => m.padStart(2, '0'))
}

/** El número de una caja o de un contenedor lo escribe la persona: no puede ir vacío ni pasarse de largo. */
export function problemasDelNumero(numero: string, de: string): string[] {
  const limpio = numero.trim()
  if (limpio === '') return [`Escribe el número de ${de}.`]
  if (limpio.length > 20) return [`El número de ${de} admite hasta 20 caracteres.`]
  return []
}

/** Mensajes claros para lo que falte o esté mal. Vacío si está bien. */
export function problemasDeCaja(datos: DatosCaja): string[] {
  const problemas: string[] = []
  if (datos.numero !== undefined) problemas.push(...problemasDelNumero(datos.numero, 'la caja'))
  if (!datos.gerenciaId) problemas.push('Elige la gerencia de la caja.')
  // El código viejo es el que la caja ya traía (por ejemplo «P06109»): se acepta como venga.
  if (datos.codigoAnterior && datos.codigoAnterior.trim().length > 20) {
    problemas.push('El código anterior admite hasta 20 caracteres.')
  }
  if (datos.precinto1 && datos.precinto2 && datos.precinto1.trim() === datos.precinto2.trim()) {
    problemas.push('Los dos precintos no pueden ser iguales.')
  }
  return problemas
}
