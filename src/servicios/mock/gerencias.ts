import { slug } from '@/datos/catalogo'
import type { Actor, Gerencia } from '@/modelo'
import { motivoNoSePuedeEliminarLaGerencia, problemaDeLaSigla } from '@/modelo/reglas/estructuraDeGerencias'
import type { RepositorioGerencias } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

/** La estructura de gerencias: se consulta desde todas las pantallas y solo el administrador le agrega siglas. */
export function crearRepositorioGerencias(almacen: Almacen, ahora: () => string): RepositorioGerencias {
  const auditor = crearAuditor(almacen, ahora)
  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia la estructura de gerencias.')
  }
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
          const nueva: Gerencia = { id, codigo: sigla, nombre: datos.nombre?.trim() || sigla, padreId: padre.id, nivel: (padre.nivel + 1) as Gerencia['nivel'] }
          almacen.datos.gerencias = [...almacen.datos.gerencias, nueva]
          auditor('gerencia', id, actor, { accion: 'Creó la gerencia', valorAnterior: null, valorNuevo: sigla })
          return nueva
        }),
      )
    },

    editar(id, datos, actor) {
      return demora(() =>
        almacen.transaccion(['gerencias', 'historial'], () => {
          exigirAdministrador(actor)
          const antes = almacen.datos.gerencias.find((g) => g.id === id)
          if (!antes) throw noEncontrado('La gerencia no existe.')
          const sigla = datos.sigla.trim().toUpperCase()
          // La raíz no tiene superior: solo se le puede cambiar el nombre.
          if (antes.padreId !== null) {
            const problema = problemaDeLaSigla(sigla, antes.padreId, almacen.datos.gerencias, id)
            if (problema) throw datosInvalidos(problema)
          }
          const nueva: Gerencia = { ...antes, codigo: antes.padreId === null ? antes.codigo : sigla, nombre: datos.nombre?.trim() || (antes.nombre === antes.codigo && antes.padreId !== null ? sigla : antes.nombre) }
          almacen.datos.gerencias = almacen.datos.gerencias.map((g) => (g.id === id ? nueva : g))
          if (nueva.codigo !== antes.codigo) auditor('gerencia', id, actor, { accion: 'Cambió la sigla de la gerencia', valorAnterior: antes.codigo, valorNuevo: nueva.codigo })
          if (nueva.nombre !== antes.nombre) auditor('gerencia', id, actor, { accion: 'Cambió el nombre de la gerencia', valorAnterior: antes.nombre, valorNuevo: nueva.nombre })
          return nueva
        }),
      )
    },

    eliminar(id, actor) {
      return demora(() =>
        almacen.transaccion(['gerencias', 'historial'], () => {
          exigirAdministrador(actor)
          const gerencia = almacen.datos.gerencias.find((g) => g.id === id)
          if (!gerencia) throw noEncontrado('La gerencia no existe.')
          const motivo = motivoNoSePuedeEliminarLaGerencia(id, {
            gerencias: almacen.datos.gerencias,
            documentos: almacen.datos.documentos,
            solicitudes: almacen.datos.solicitudes,
            cajas: almacen.datos.cajas,
            permisos: almacen.datos.permisos,
            tipos: almacen.datos.tiposDocumentales,
          })
          if (motivo) throw accionNoPermitida(motivo)
          almacen.datos.gerencias = almacen.datos.gerencias.filter((g) => g.id !== id)
          auditor('gerencia', id, actor, { accion: 'Eliminó la gerencia', valorAnterior: gerencia.codigo, valorNuevo: null })
        }),
      )
    },
  }
}
