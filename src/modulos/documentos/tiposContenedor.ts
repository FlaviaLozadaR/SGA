import { normalizarTexto } from '@/lib/texto'

/**
 * La lista de tipos de contenedor (Cosido, Carpeta…). Es solo la lista que se ofrece al registrar: cada documento guarda su
 * propio contenedor como texto («Carpeta 01»), así que cambiar la lista nunca cambia lo ya guardado.
 */

/** El tipo que siempre está en la lista y no se puede quitar. */
export const TIPO_CONTENEDOR_FIJO = 'Cosido'
/** La opción del selector para escribir un tipo nuevo. No es un valor de la lista. */
export const OPCION_OTRO = 'Otro…'
export const MAXIMO_TIPO_CONTENEDOR = 30

/** Quita espacios de más (al inicio, al final y repetidos). */
export const limpiarTipoContenedor = (nombre: string) => nombre.replace(/\s+/g, ' ').trim()

/** Dos nombres son el mismo si solo se diferencian en mayúsculas, tildes o espacios. */
const clave = (nombre: string) => normalizarTexto(limpiarTipoContenedor(nombre))

export const estaEnLaLista = (lista: readonly string[], nombre: string): boolean => lista.some((v) => clave(v) === clave(nombre))

/** Qué le falta a un nombre, o `null` si se puede usar. */
export function problemaDelTipoContenedor(nombre: string): string | null {
  const limpio = limpiarTipoContenedor(nombre)
  if (limpio === '') return 'Escribe el nombre del tipo de contenedor.'
  if (limpio.length > MAXIMO_TIPO_CONTENEDOR) return `El nombre admite hasta ${MAXIMO_TIPO_CONTENEDOR} letras.`
  if (limpio.includes(';')) return 'El nombre no puede llevar punto y coma.'
  if (clave(limpio) === clave(OPCION_OTRO) || clave(limpio) === 'otro...') return `«${OPCION_OTRO}» es la opción para escribir un tipo nuevo: usa otro nombre.`
  return null
}

/**
 * Agrega el nombre al final si todavía no está. Si ya está (aunque cambie mayúsculas o tildes), la lista queda igual y el
 * documento usa el nombre que ya existe.
 */
export function conTipoContenedor(lista: readonly string[], nombre: string): string[] {
  const limpio = limpiarTipoContenedor(nombre)
  return limpio === '' || estaEnLaLista(lista, limpio) ? [...lista] : [...lista, limpio]
}

/** El nombre tal como está en la lista (para no crear «carpeta» al lado de «Carpeta»). */
export const nombreEnLaLista = (lista: readonly string[], nombre: string): string => lista.find((v) => clave(v) === clave(nombre)) ?? limpiarTipoContenedor(nombre)

// ---------- La ventana «Modifique los valores de la lista» ----------

export const textoDeLaLista = (lista: readonly string[]): string => lista.join('; ')

/** Lee los valores separados por «;». Quita vacíos y repetidos (sin distinguir mayúsculas) y deja «Cosido» con su escritura. */
export function leerLaLista(texto: string): string[] {
  const vistos = new Set<string>()
  const lista: string[] = []
  for (const parte of texto.split(';')) {
    const nombre = clave(parte) === clave(TIPO_CONTENEDOR_FIJO) ? TIPO_CONTENEDOR_FIJO : limpiarTipoContenedor(parte)
    if (nombre === '' || vistos.has(clave(nombre))) continue
    vistos.add(clave(nombre))
    lista.push(nombre)
  }
  return lista
}

/** Qué le falta a la lista, o `null` si se puede guardar. */
export function problemaDeLaListaDeContenedores(valores: readonly string[]): string | null {
  if (!estaEnLaLista(valores, TIPO_CONTENEDOR_FIJO)) return `«${TIPO_CONTENEDOR_FIJO}» no se puede quitar de la lista.`
  for (const valor of valores) {
    const problema = problemaDelTipoContenedor(valor)
    if (problema) return `«${valor}»: ${problema}`
  }
  return null
}
