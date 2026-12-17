import { slug } from '@/datos/catalogo'
import { DISPOSICIONES_FINALES, type Actor, type Id, type TablaRetencion, type TipoAdministrado, type TipoDocumental } from '@/modelo'
import {
  motivoNoSePuedeEliminarElTipo,
  problemaDeLasGerencias,
  problemaDelNombreDelTipo,
  problemaDeLosAnios,
  problemaDelTiempo,
} from '@/modelo/reglas/tiposDocumentales'
import { vistaDeTipos } from '@/modelo/reglas/usoDeTipos'
import type { DatosDeTipoNuevo, FilaDeCamposDeTipo, RepositorioTiposAdministrados } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const SOLO_ADMINISTRADOR = 'Solo el administrador cambia los tipos documentales.'
const TABLAS = ['tiposDocumentales', 'retencion', 'historial'] as const

const resumenDeTiempos = (t: Pick<TipoAdministrado, 'tiempoAI' | 'tiempoAC' | 'tiempoCE' | 'unidad'>) =>
  `AI ${t.tiempoAI} · AC ${t.tiempoAC} · CE ${t.tiempoCE} (${t.unidad})`

/**
 * Tipos documentales de Administración. Escribe en las mismas tablas que lee el formulario de documentos
 * (`tiposDocumentales` y `retencion`); «Campos» y «Docs» se calculan en cada consulta, no se guardan. Como el uso de un campo
 * también se calcula, «TipoDocs» de Catálogo de campos cambia solo cuando se agrega o se quita un campo de un tipo.
 */
export function crearRepositorioTiposAdministrados(almacen: Almacen, ahora: () => string): RepositorioTiposAdministrados {
  const auditor = crearAuditor(almacen, ahora)
  const vista = () =>
    vistaDeTipos(
      almacen.datos.tiposDocumentales,
      almacen.datos.retencion,
      almacen.datos.documentos,
      almacen.datos.solicitudes,
      almacen.datos.configuracion.unidadRetencionPorDefecto,
    )
  const base = crearRepositorio(vista, 'el tipo documental')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida(SOLO_ADMINISTRADOR)
  }
  const tipoDe = (id: Id): TipoAdministrado => {
    const tipo = vista().find((t) => t.id === id)
    if (!tipo) throw noEncontrado('El tipo documental no existe.')
    return tipo
  }
  const crudoDe = (id: Id): TipoDocumental => almacen.datos.tiposDocumentales.find((t) => t.id === id) as TipoDocumental
  const guardarTipo = (tipo: TipoDocumental) => {
    almacen.datos.tiposDocumentales = almacen.datos.tiposDocumentales.map((t) => (t.id === tipo.id ? tipo : t))
  }
  const guardarTiempos = (id: Id, tiempos: Pick<TablaRetencion, 'tiempoAI' | 'tiempoAC' | 'tiempoCE'>) => {
    const unidad = tipoDe(id).unidad
    const fila: TablaRetencion = { tipoDocumentalId: id, ...tiempos, unidad }
    const existe = almacen.datos.retencion.some((r) => r.tipoDocumentalId === id)
    almacen.datos.retencion = existe ? almacen.datos.retencion.map((r) => (r.tipoDocumentalId === id ? fila : r)) : [...almacen.datos.retencion, fila]
  }
  const exigirTiempos = (t: { tiempoAI: number; tiempoAC: number; tiempoCE: number }) => {
    for (const valor of [t.tiempoAI, t.tiempoAC, t.tiempoCE]) {
      const problema = problemaDelTiempo(String(valor))
      if (problema) throw datosInvalidos(problema)
    }
  }
  /** La categoría debe existir (guardada o nombrada por algún tipo). */
  const exigirCategoria = (categoria: string | undefined) => {
    if (categoria === undefined) return
    const conocidas = new Set([...almacen.datos.categorias.map((c) => c.nombre), ...almacen.datos.tiposDocumentales.map((t) => t.grupo ?? t.nombre)].map((n) => n.toLowerCase()))
    if (!conocidas.has(categoria.trim().toLowerCase())) throw datosInvalidos('Elige una categoría de la lista.')
  }
  const exigirGerencias = (gerenciaIds: readonly Id[]) => {
    const problema = problemaDeLasGerencias(gerenciaIds)
    if (problema) throw datosInvalidos(problema)
    const conocidas = new Set(almacen.datos.gerencias.map((g) => g.id))
    if (gerenciaIds.some((g) => !conocidas.has(g))) throw datosInvalidos('Elige gerencias de la lista.')
  }

  return {
    ...base,

    crear(datos: DatosDeTipoNuevo, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const nombre = problemaDelNombreDelTipo(datos.nombre, vista())
          if (nombre) throw datosInvalidos(nombre)
          exigirTiempos(datos)
          exigirCategoria(datos.categoria)
          exigirGerencias(datos.gerenciaIds)
          const nombreLimpio = datos.nombre.trim()
          const raiz = `td-${slug(nombreLimpio) || 'nuevo'}`
          const existentes = new Set(almacen.datos.tiposDocumentales.map((t) => t.id))
          let id = raiz
          for (let n = 2; existentes.has(id); n += 1) id = `${raiz}-${n}`
          const tipo: TipoDocumental = { id, nombre: nombreLimpio, descripcion: datos.descripcion?.trim() ?? '', requiereDigitalizacion: datos.requiereDigitalizacion !== false, ...(datos.categoria ? { grupo: datos.categoria.trim(), subtipo: datos.subtipo?.trim() || nombreLimpio } : {}), clase: null, gerenciaIds: [...datos.gerenciaIds], camposBase: [], campos: [] }
          almacen.datos.tiposDocumentales = [...almacen.datos.tiposDocumentales, tipo]
          guardarTiempos(id, datos)
          auditor('tipo_documental', id, actor, { accion: 'Creó el tipo documental', valorAnterior: null, valorNuevo: nombreLimpio })
          return tipoDe(id)
        }),
      )
    },

    actualizarTipo(id, cambios, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = tipoDe(id)
          const nombre = problemaDelNombreDelTipo(cambios.nombre, vista(), id)
          if (nombre) throw datosInvalidos(nombre)
          exigirTiempos(cambios)
          exigirCategoria(cambios.categoria)
          const nombreLimpio = cambios.nombre.trim()
          guardarTipo({
            ...crudoDe(id),
            nombre: nombreLimpio,
            ...(cambios.categoria ? { grupo: cambios.categoria.trim(), subtipo: cambios.subtipo?.trim() || nombreLimpio } : {}),
            ...(cambios.descripcion === undefined ? {} : { descripcion: cambios.descripcion.trim() }),
            ...(cambios.requiereDigitalizacion === undefined ? {} : { requiereDigitalizacion: cambios.requiereDigitalizacion }),
          })
          guardarTiempos(id, cambios)
          const despues = tipoDe(id)
          if (antes.nombre !== despues.nombre) {
            auditor('tipo_documental', id, actor, { accion: 'Cambió el nombre del tipo documental', valorAnterior: antes.nombre, valorNuevo: despues.nombre })
          }
          if (antes.requiereDigitalizacion !== despues.requiereDigitalizacion) {
            const texto = (si: boolean) => (si ? 'Requiere digitalización' : 'No requiere digitalización')
            auditor('tipo_documental', id, actor, { accion: 'Cambió si requiere digitalización', valorAnterior: texto(antes.requiereDigitalizacion), valorNuevo: texto(despues.requiereDigitalizacion) })
          }
          if (resumenDeTiempos(antes) !== resumenDeTiempos(despues)) {
            auditor('tipo_documental', id, actor, {
              accion: 'Cambió los tiempos de retención',
              valorAnterior: resumenDeTiempos(antes),
              valorNuevo: resumenDeTiempos(despues),
            })
          }
          return despues
        }),
      )
    },

    actualizarGerencias(id, gerenciaIds, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = tipoDe(id)
          exigirGerencias(gerenciaIds)
          const nuevas = [...new Set(gerenciaIds)]
          guardarTipo({ ...crudoDe(id), gerenciaIds: nuevas })
          const codigos = (ids: readonly Id[]) => ids.map((g) => almacen.datos.gerencias.find((x) => x.id === g)?.codigo ?? g).join(', ')
          auditor('tipo_documental', id, actor, {
            accion: 'Cambió las gerencias del tipo documental',
            valorAnterior: codigos(antes.gerenciaIds),
            valorNuevo: codigos(nuevas),
          })
          return tipoDe(id)
        }),
      )
    },

    actualizarResponsableYTemporalidad(id, datos, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = tipoDe(id)
          exigirGerencias([datos.gerenciaId])
          const problema = problemaDeLosAnios(String(datos.aniosActivo)) ?? problemaDeLosAnios(String(datos.aniosCentral))
          if (problema) throw datosInvalidos(problema)
          if (!DISPOSICIONES_FINALES.includes(datos.disposicionFinal)) throw datosInvalidos('Elige la disposición final.')
          const enSuUnidad = (anios: number) => (antes.unidad === 'meses' ? Math.round(anios * 12) : anios)
          guardarTipo({ ...crudoDe(id), gerenciaIds: [datos.gerenciaId], disposicionFinal: datos.disposicionFinal })
          // El plazo de Custodia Externa no se pide en esa ventana: se conserva.
          guardarTiempos(id, { tiempoAI: enSuUnidad(datos.aniosActivo), tiempoAC: enSuUnidad(datos.aniosCentral), tiempoCE: antes.tiempoCE })
          const despues = tipoDe(id)
          const resumen = (t: TipoAdministrado) =>
            `${t.gerenciaIds.map((g) => almacen.datos.gerencias.find((x) => x.id === g)?.codigo ?? g).join(', ')} · ${resumenDeTiempos(t)} · ${t.disposicionFinal}`
          auditor('tipo_documental', id, actor, { accion: 'Cambió la gerencia responsable y la temporalidad', valorAnterior: resumen(antes), valorNuevo: resumen(despues) })
          return despues
        }),
      )
    },

    actualizarCampos(id, filas: readonly FilaDeCamposDeTipo[], actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = tipoDe(id)
          const actual = crudoDe(id)

          const fijas = filas.filter((f): f is { campo: (typeof actual.camposBase)[number]['campo'] } => 'campo' in f).map((f) => f.campo)
          const esperadas = actual.camposBase.map((b) => b.campo)
          if (fijas.length !== esperadas.length || esperadas.some((c) => !fijas.includes(c))) {
            throw datosInvalidos('Los datos fijos del documento no se pueden quitar de la lista, solo cambiar de lugar.')
          }

          const propias = filas.flatMap((f) => ('campoId' in f ? [f] : []))
          const conocidos = new Set(almacen.datos.campos.map((c) => c.id))
          const vistos = new Set<Id>()
          for (const fila of propias) {
            if (!conocidos.has(fila.campoId)) throw datosInvalidos('Uno de los campos elegidos ya no existe en el catálogo.')
            if (vistos.has(fila.campoId)) throw datosInvalidos('Un mismo campo no puede estar dos veces en el tipo.')
            vistos.add(fila.campoId)
          }

          // El lugar de cada fila en la lista pasa a ser su orden, tanto para los datos fijos como para los campos propios.
          const camposBase = actual.camposBase.map((b) => ({ ...b, orden: filas.findIndex((f) => 'campo' in f && f.campo === b.campo) + 1 }))
          const campos = propias.map((fila) => ({
            campoId: fila.campoId,
            orden: filas.indexOf(fila) + 1,
            obligatorio: fila.obligatorio,
            cargaMasiva: fila.cargaMasiva,
            identificador: actual.campos.find((c) => c.campoId === fila.campoId)?.identificador ?? false,
          }))
          guardarTipo({ ...actual, camposBase, campos })

          const despues = tipoDe(id)
          auditor('tipo_documental', id, actor, {
            accion: 'Cambió los campos del tipo documental',
            valorAnterior: `${antes.cantidadCampos} campos`,
            valorNuevo: `${despues.cantidadCampos} campos`,
          })
          return despues
        }),
      )
    },

    eliminar(id, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const tipo = tipoDe(id)
          const motivo = motivoNoSePuedeEliminarElTipo(tipo)
          if (motivo) throw accionNoPermitida(motivo)
          almacen.datos.tiposDocumentales = almacen.datos.tiposDocumentales.filter((t) => t.id !== id)
          almacen.datos.retencion = almacen.datos.retencion.filter((r) => r.tipoDocumentalId !== id)
          auditor('tipo_documental', id, actor, { accion: 'Eliminó el tipo documental', valorAnterior: tipo.nombre, valorNuevo: null })
        }),
      )
    },
  }
}
