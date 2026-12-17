import type { Id } from '@/modelo'
import { TAMANO_PAGINA_POR_DEFECTO, type Filtros, type Paginado, type ParametrosLista, type Repositorio } from '../contratos'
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

/** `leer` se consulta en cada llamada: los datos pueden haber cambiado. */
export function crearRepositorio<T extends { id: Id }>(leer: () => readonly T[], nombre: string): Repositorio<T> {
  return {
    listar(parametros: ParametrosLista<T> = {}) {
      return demora(() => paginar(ordenar(filtrar(leer(), parametros.filtros), parametros.orden), parametros))
    },
    obtener(id) {
      return demora(() => {
        const elemento = leer().find((dato) => dato.id === id)
        if (!elemento) throw new ErrorServicio('no_encontrado', `No se encontró ${nombre}.`)
        return structuredClone(elemento)
      })
    },
  }
}

function filtrar<T>(datos: readonly T[], filtros: Filtros<T> = {}): readonly T[] {
  const condiciones = Object.entries(filtros) as [keyof T, T[keyof T] | readonly T[keyof T][]][]
  return datos.filter((dato) =>
    condiciones.every(([campo, valor]) =>
      Array.isArray(valor) ? (valor as readonly T[keyof T][]).includes(dato[campo]) : dato[campo] === valor,
    ),
  )
}

function ordenar<T>(datos: readonly T[], orden: ParametrosLista<T>['orden']): readonly T[] {
  if (!orden) return datos
  const signo = orden.direccion === 'asc' ? 1 : -1
  return [...datos].sort((a, b) => {
    const [x, y] = [a[orden.campo], b[orden.campo]]
    if (x === y) return 0
    return x < y ? -signo : signo
  })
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
