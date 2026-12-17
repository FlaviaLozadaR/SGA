export type Trozo = { texto: string; coincide: boolean }

const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/**
 * Parte un texto en trozos, marcando lo que coincide con alguna de las palabras buscadas, sin importar tildes ni mayúsculas.
 * Las palabras deben venir ya normalizadas.
 */
export function trozosCoincidentes(texto: string, palabras: readonly string[]): Trozo[] {
  // Letra por letra, guardando de qué posición del original salió cada una.
  let plano = ''
  const origen: number[] = []
  for (let i = 0; i < texto.length; i++) {
    for (const letra of sinTildes(texto[i]!)) {
      plano += letra
      origen.push(i)
    }
  }
  const marcado = new Array<boolean>(texto.length).fill(false)
  for (const palabra of palabras) {
    if (!palabra) continue
    for (let i = plano.indexOf(palabra); i >= 0; i = plano.indexOf(palabra, i + 1)) {
      for (let j = i; j < i + palabra.length; j++) marcado[origen[j]!] = true
    }
  }
  const trozos: Trozo[] = []
  for (let i = 0; i < texto.length; i++) {
    const ultimo = trozos[trozos.length - 1]
    if (ultimo && ultimo.coincide === marcado[i]) ultimo.texto += texto[i]
    else trozos.push({ texto: texto[i]!, coincide: marcado[i]! })
  }
  return trozos
}

export const coincideAlgo = (texto: string, palabras: readonly string[]) => trozosCoincidentes(texto, palabras).some((t) => t.coincide)
