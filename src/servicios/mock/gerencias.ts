import { slug } from '@/datos/catalogo'
import type { Gerencia } from '@/modelo'
import { problemaDeLaSigla } from '@/modulos/administracion/estructuraDeGerencias'
import type { RepositorioGerencias } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos } from './escritura'
import { crearRepositorio, demora } from './repositorio'

/** La estructura de gerencias: se consulta desde todas las pantallas y solo el administrador le agrega siglas. */
export function crearRepositorioGerencias(almacen: Almacen, ahora: () => string): RepositorioGerencias {
  const auditor = crearAuditor(almacen, ahora)
  return {
    ...crearRepositorio(() => almacen.datos.gerencias, 'la gerencia'),

    crear(datos, actor) {
      return demora(() =>
        almacen.transaccion(['gerencias', 'historial'], () => {
          if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia la estructura de gerencias.')
          const sigla = datos.sigla.trim().toUpperCase()
          const problema = problemaDeLaSigla(sigla, datos.padreId, almacen.datos.gerencias)
          if (problema) throw datosInvalidos(problema)
          const padre = almacen.datos.gerencias.find((g) => g.id === datos.padreId)!
          const raiz = `${padre.id}-${slug(sigla)}`
          const existentes = new Set(almacen.datos.gerencias.map((g) => g.id))
          let id = raiz
          for (let n = 2; existentes.has(id); n += 1) id = `${raiz}-${n}`
          const nueva: Gerencia = { id, codigo: sigla, nombre: datos.nombre.trim() || sigla, padreId: padre.id, nivel: (padre.nivel + 1) as Gerencia['nivel'] }
          almacen.datos.gerencias = [...almacen.datos.gerencias, nueva]
          auditor('gerencia', id, actor, { accion: 'Creó la gerencia', valorAnterior: null, valorNuevo: sigla })
          return nueva
        }),
      )
    },
  }
}
