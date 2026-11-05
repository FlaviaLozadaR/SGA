import type { Id } from '@/modelo'
import { TAMANO_PAGINA_POR_DEFECTO, type Paginado, type ParametrosLista, type Repositorio } from '../contratos'
import { ErrorServicio } from '../errores'

/** Simula la red para que las pantallas muestren sus estados de carga. */
export const DEMORA_MS = import.meta.env.MODE === 'test' ? 0 : 150

export function demora<T>(valor: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(valor())
      } catch (error) {
        reject(error)
      }
    }, DEMORA_MS)
  })
}

export function crearRepositorio<T extends { id: Id }>(datos: readonly T[], nombre: string): Repositorio<T> {
  return {
    listar(parametros: ParametrosLista<T> = {}) {
      return demora(() => paginar(filtrar(datos, parametros.filtros), parametros))
    },
    obtener(id) {
      return demora(() => {
        const elemento = datos.find((dato) => dato.id === id)
        if (!elemento) throw new ErrorServicio('no_encontrado', `No se encontró ${nombre}.`)
        return structuredClone(elemento)
      })
    },
  }
}

function filtrar<T>(datos: readonly T[], filtros: Partial<T> = {}): readonly T[] {
  const condiciones = Object.entries(filtros) as [keyof T, T[keyof T]][]
  return datos.filter((dato) => condiciones.every(([campo, valor]) => dato[campo] === valor))
}

function paginar<T>(datos: readonly T[], parametros: ParametrosLista<T>): Paginado<T> {
  const pagina = parametros.pagina ?? 1
  const tamanoPagina = parametros.tamanoPagina ?? TAMANO_PAGINA_POR_DEFECTO
  const inicio = (pagina - 1) * tamanoPagina
  return {
    elementos: structuredClone(datos.slice(inicio, inicio + tamanoPagina)) as T[],
    total: datos.length,
    pagina,
    tamanoPagina,
  }
}
