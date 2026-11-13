import type { Actor, Id, Reporte } from '@/modelo'
import {
  ordenarRoles,
  problemasDelReporte,
  resumenDeRoles,
  type DatosDeReporte,
} from '@/modulos/administracion/reportes'
import type { RepositorioReportes } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const SOLO_ADMINISTRADOR = 'Solo el administrador cambia los reportes.'
const TABLAS = ['reportes', 'historial'] as const

/** La administración de reportes: crear, cambiar y eliminar. Solo el administrador; cada cambio queda en la bitácora. */
export function crearRepositorioReportes(almacen: Almacen, ahora: () => string): RepositorioReportes {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.reportes, 'el reporte')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida(SOLO_ADMINISTRADOR)
  }
  const reporteDe = (id: Id): Reporte => {
    const reporte = almacen.datos.reportes.find((r) => r.id === id)
    if (!reporte) throw noEncontrado('El reporte no existe.')
    return reporte
  }
  const limpiar = (datos: DatosDeReporte): DatosDeReporte => {
    const lista = almacen.datos.configuracion.rolesDeReporte
    return { nombre: datos.nombre.trim(), url: datos.url.trim(), roles: ordenarRoles(datos.roles, lista) }
  }
  const exigirValidos = (datos: DatosDeReporte, excluirId?: Id) => {
    const problemas = problemasDelReporte(datos, almacen.datos.reportes, almacen.datos.configuracion.rolesDeReporte, excluirId)
    const primero = Object.values(problemas)[0]
    if (primero) throw datosInvalidos(primero)
  }
  const resumen = (r: Pick<Reporte, 'nombre' | 'url' | 'roles'>) => `${r.nombre} · ${r.url} · roles: ${resumenDeRoles(r.roles)}`

  return {
    ...base,

    crear(datos, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          // Una lista con roles repetidos o desconocidos no se limpia a escondidas: se rechaza.
          exigirValidos(datos)
          const limpios = limpiar(datos)
          const numeros = almacen.datos.reportes.map((r) => Number(/^rp-(\d+)$/.exec(r.id)?.[1] ?? 0))
          const reporte: Reporte = { id: `rp-${String(Math.max(0, ...numeros) + 1).padStart(3, '0')}`, ...limpios }
          almacen.datos.reportes = [...almacen.datos.reportes, reporte]
          auditor('reporte', reporte.id, actor, { accion: 'Creó el reporte', valorAnterior: null, valorNuevo: resumen(reporte) })
          return structuredClone(reporte)
        }),
      )
    },

    actualizar(id, datos, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = reporteDe(id)
          exigirValidos(datos, id)
          const despues: Reporte = { id, ...limpiar(datos) }
          almacen.datos.reportes = almacen.datos.reportes.map((r) => (r.id === id ? despues : r))
          if (resumen(antes) !== resumen(despues)) {
            auditor('reporte', id, actor, { accion: 'Cambió el reporte', valorAnterior: resumen(antes), valorNuevo: resumen(despues) })
          }
          return structuredClone(despues)
        }),
      )
    },

    eliminar(id, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const reporte = reporteDe(id)
          almacen.datos.reportes = almacen.datos.reportes.filter((r) => r.id !== id)
          auditor('reporte', id, actor, { accion: 'Eliminó el reporte', valorAnterior: resumen(reporte), valorNuevo: null })
        }),
      )
    },
  }
}
