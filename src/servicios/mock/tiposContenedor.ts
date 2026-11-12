import type { Actor } from '@/modelo'
import {
  conTipoContenedor,
  leerLaLista,
  nombreEnLaLista,
  problemaDeLaListaDeContenedores,
  problemaDelTipoContenedor,
} from '@/modulos/documentos/tiposContenedor'
import type { RepositorioTiposContenedor } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, datosInvalidos } from './escritura'
import { demora } from './repositorio'

const ROLES_QUE_CAMBIAN_LA_LISTA = ['produccion', 'archivo_central', 'administrador']

/**
 * La lista de tipos de contenedor que se ofrece al registrar. Se guarda en su propia tabla (`tiposContenedor`): los
 * documentos no la usan para nada más que para elegir, porque cada uno guarda su contenedor como texto. Por eso renombrar o
 * quitar un valor de la lista no cambia ningún documento.
 */
export function crearRepositorioTiposContenedor(almacen: Almacen): RepositorioTiposContenedor {
  const exigirRol = (actor: Actor) => {
    if (!ROLES_QUE_CAMBIAN_LA_LISTA.includes(actor.rol)) throw accionNoPermitida('Tu rol no permite cambiar la lista de tipos de contenedor.')
  }
  const guardar = (lista: string[]) => {
    almacen.datos.tiposContenedor = lista
  }

  return {
    listar: () => demora(() => [...almacen.datos.tiposContenedor]),

    agregar(nombre, actor) {
      return demora(() =>
        almacen.transaccion(['tiposContenedor'], () => {
          exigirRol(actor)
          const problema = problemaDelTipoContenedor(nombre)
          if (problema) throw datosInvalidos(problema)
          const actual = almacen.datos.tiposContenedor
          const nueva = conTipoContenedor(actual, nombre)
          if (nueva.length !== actual.length) guardar(nueva)
          return { lista: [...almacen.datos.tiposContenedor], nombre: nombreEnLaLista(almacen.datos.tiposContenedor, nombre) }
        }),
      )
    },

    reemplazar(texto, actor) {
      return demora(() =>
        almacen.transaccion(['tiposContenedor'], () => {
          exigirRol(actor)
          const lista = leerLaLista(texto)
          const problema = problemaDeLaListaDeContenedores(lista)
          if (problema) throw datosInvalidos(problema)
          guardar(lista)
          return [...lista]
        }),
      )
    },
  }
}
