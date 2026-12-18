import { slug } from '@/datos/catalogo'
import type { Actor, CategoriaDocumental, Id, TipoDocumental } from '@/modelo'
import type { RepositorioCategorias } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const limpiar = (texto: string) => texto.replace(/\s+/g, ' ').trim()
const comparable = (texto: string) => limpiar(texto).toLowerCase()
const SEPARADOR = ' › '

const categoriaDelTipo = (t: Pick<TipoDocumental, 'grupo' | 'nombre'>) => t.grupo ?? t.nombre

/**
 * Las categorías documentales. Un tipo la nombra en su campo `grupo`; aquí se guarda su descripción. Una categoría que un tipo
 * nombra y todavía no se guardó (por ejemplo, la de un tipo creado a mano) aparece igual, con descripción vacía.
 */
export function crearRepositorioCategorias(almacen: Almacen, ahora: () => string): RepositorioCategorias {
  const auditor = crearAuditor(almacen, ahora)
  const vista = (): CategoriaDocumental[] => {
    const guardadas = almacen.datos.categorias
    const conocidas = new Set(guardadas.map((c) => comparable(c.nombre)))
    const deLosTipos: CategoriaDocumental[] = []
    for (const tipo of almacen.datos.tiposDocumentales) {
      // Los tipos ocultos (los que ya no se ofrecen) no crean categorías: solo existen las del listado.
      if (tipo.visibleEnSelector === false) continue
      const nombre = categoriaDelTipo(tipo)
      if (conocidas.has(comparable(nombre))) continue
      conocidas.add(comparable(nombre))
      deLosTipos.push({ id: `cat-${slug(nombre) || 'nueva'}`, nombre, descripcion: '' })
    }
    return [...guardadas, ...deLosTipos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }
  const base = crearRepositorio(vista, 'la categoría')
  const TABLAS = ['categorias', 'tiposDocumentales', 'historial'] as const

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida('Solo el administrador cambia las categorías.')
  }
  const buscar = (id: Id) => {
    const categoria = vista().find((c) => c.id === id)
    if (!categoria) throw noEncontrado('No se encontró la categoría.')
    return categoria
  }
  const tiposDe = (nombre: string) => almacen.datos.tiposDocumentales.filter((t) => comparable(categoriaDelTipo(t)) === comparable(nombre))
  const validar = (datos: { nombre: string; descripcion: string }, propia?: Id) => {
    const nombre = limpiar(datos.nombre)
    const descripcion = limpiar(datos.descripcion)
    if (nombre === '') throw datosInvalidos('Escribe el nombre de la categoría.')
    if (descripcion === '') throw datosInvalidos('Escribe una descripción: el alcance y propósito de la categoría.')
    if (nombre.includes('›')) throw datosInvalidos('El nombre no puede llevar el signo «›».')
    const repetida = vista().find((c) => c.id !== propia && comparable(c.nombre) === comparable(nombre))
    if (repetida) throw datosInvalidos(`Ya existe la categoría «${repetida.nombre}».`)
    return { nombre, descripcion }
  }
  const guardar = (categoria: CategoriaDocumental) => {
    const existe = almacen.datos.categorias.some((c) => c.id === categoria.id)
    almacen.datos.categorias = existe ? almacen.datos.categorias.map((c) => (c.id === categoria.id ? categoria : c)) : [...almacen.datos.categorias, categoria]
  }

  return {
    ...base,

    crear(datos, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const { nombre, descripcion } = validar(datos)
          const raiz = `cat-${slug(nombre) || 'nueva'}`
          const usados = new Set(vista().map((c) => c.id))
          let id = raiz
          for (let n = 2; usados.has(id); n += 1) id = `${raiz}-${n}`
          const categoria = { id, nombre, descripcion }
          guardar(categoria)
          auditor('categoria', id, actor, { accion: 'Creó la categoría documental', valorAnterior: null, valorNuevo: nombre })
          return categoria
        }),
      )
    },

    editar(id, datos, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const antes = buscar(id)
          const { nombre, descripcion } = validar(datos, id)
          if (nombre !== antes.nombre) {
            // Los tipos de la categoría pasan a llamarse con el nombre nuevo («Categoría › Subtipo»).
            almacen.datos.tiposDocumentales = almacen.datos.tiposDocumentales.map((t) => {
              if (comparable(categoriaDelTipo(t)) !== comparable(antes.nombre)) return t
              const nuevoNombre = t.nombre === antes.nombre ? nombre : t.nombre.startsWith(antes.nombre + SEPARADOR) ? nombre + t.nombre.slice(antes.nombre.length) : t.nombre
              return { ...t, nombre: nuevoNombre, ...(t.grupo === undefined ? {} : { grupo: nombre }) }
            })
          }
          const despues = { id, nombre, descripcion }
          guardar(despues)
          if (nombre !== antes.nombre) auditor('categoria', id, actor, { accion: 'Cambió el nombre de la categoría documental', valorAnterior: antes.nombre, valorNuevo: nombre })
          if (descripcion !== antes.descripcion) auditor('categoria', id, actor, { accion: 'Cambió la descripción de la categoría documental', valorAnterior: antes.descripcion, valorNuevo: descripcion })
          return despues
        }),
      )
    },

    eliminar(id, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          exigirAdministrador(actor)
          const categoria = buscar(id)
          const cuantos = tiposDe(categoria.nombre).length
          if (cuantos > 0) {
            throw accionNoPermitida(`No se puede eliminar la categoría «${categoria.nombre}» porque tiene ${cuantos} ${cuantos === 1 ? 'tipo documental' : 'tipos documentales'}. Elimínalos primero en Tipos Documentales.`)
          }
          almacen.datos.categorias = almacen.datos.categorias.filter((c) => c.id !== id)
          auditor('categoria', id, actor, { accion: 'Eliminó la categoría documental', valorAnterior: categoria.nombre, valorNuevo: null })
        }),
      )
    },
  }
}
