import type { Actor, CampoAdministrado, Id, TipoDeDato } from '@/modelo'
import {
  motivoNoSePuedeCambiarElTipo,
  motivoNoSePuedeEliminar,
  opcionesValidas,
  problemaDeLaLista,
  problemasDelCampo,
  problemaDelNombre,
} from '@/modulos/administracion/catalogosCampos'
import type { DatosDeCampoNuevo, RepositorioCamposAdministrados } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const SOLO_ADMINISTRADOR = 'Solo el administrador cambia los catálogos y campos.'

const siguienteId = (campos: readonly CampoAdministrado[]) =>
  `ca-${String(campos.reduce((maximo, c) => Math.max(maximo, Number(c.id.slice(3)) || 0), 0) + 1).padStart(3, '0')}`

/** Catálogos y campos de la maqueta de Administración. Los cambios se guardan en el navegador, como los demás datos. */
export function crearRepositorioCamposAdministrados(almacen: Almacen): RepositorioCamposAdministrados {
  const base = crearRepositorio(() => almacen.datos.camposAdministracion, 'el campo')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida(SOLO_ADMINISTRADOR)
  }
  const campoDe = (id: Id): CampoAdministrado => {
    const campo = almacen.datos.camposAdministracion.find((c) => c.id === id)
    if (!campo) throw noEncontrado('El campo no existe.')
    return campo
  }
  const guardar = (campo: CampoAdministrado) => {
    almacen.datos.camposAdministracion = almacen.datos.camposAdministracion.map((c) => (c.id === campo.id ? campo : c))
    return structuredClone(campo)
  }
  const sinOpciones = ({ opciones: _opciones, ...resto }: CampoAdministrado): CampoAdministrado => resto

  return {
    ...base,

    crear(datos: DatosDeCampoNuevo, actor) {
      return demora(() =>
        almacen.transaccion(['camposAdministracion'], () => {
          exigirAdministrador(actor)
          const problemas = Object.values(problemasDelCampo(datos, almacen.datos.camposAdministracion))
          if (problemas.length > 0) throw datosInvalidos(problemas[0] as string)
          const campo: CampoAdministrado = {
            id: siguienteId(almacen.datos.camposAdministracion),
            catalogo: datos.catalogo,
            nombre: datos.nombre.trim(),
            tipoDato: datos.tipoDato,
            ...(datos.tipoDato === 'L' ? { opciones: opcionesValidas(datos.lista) } : {}),
            tiposQueLoUsan: 0,
            documentos: 0,
          }
          almacen.datos.camposAdministracion = [...almacen.datos.camposAdministracion, campo]
          return structuredClone(campo)
        }),
      )
    },

    actualizar(id: Id, cambios: { nombre: string; tipoDato: TipoDeDato; lista?: string }, actor) {
      return demora(() =>
        almacen.transaccion(['camposAdministracion'], () => {
          exigirAdministrador(actor)
          const actual = campoDe(id)
          const nombre = problemaDelNombre(cambios.nombre, actual.catalogo, almacen.datos.camposAdministracion, id)
          if (nombre) throw datosInvalidos(nombre)
          const motivo = motivoNoSePuedeCambiarElTipo(actual, cambios.tipoDato)
          if (motivo) throw accionNoPermitida(motivo)
          const nuevo: CampoAdministrado = { ...actual, nombre: cambios.nombre.trim(), tipoDato: cambios.tipoDato }
          if (cambios.tipoDato !== 'L') return guardar(sinOpciones(nuevo))
          // Una lista necesita opciones: las que se escriben ahora o, si no, las que ya tenía.
          const texto = cambios.lista ?? ''
          if (texto.trim() === '' && actual.opciones?.length) return guardar(nuevo)
          const problema = problemaDeLaLista(texto)
          if (problema) throw datosInvalidos(problema)
          return guardar({ ...nuevo, opciones: opcionesValidas(texto) })
        }),
      )
    },

    actualizarLista(id: Id, lista: string, actor) {
      return demora(() =>
        almacen.transaccion(['camposAdministracion'], () => {
          exigirAdministrador(actor)
          const actual = campoDe(id)
          if (actual.tipoDato !== 'L') throw accionNoPermitida('Solo los campos de tipo lista tienen opciones.')
          const problema = problemaDeLaLista(lista)
          if (problema) throw datosInvalidos(problema)
          return guardar({ ...actual, opciones: opcionesValidas(lista) })
        }),
      )
    },

    eliminar(id: Id, actor) {
      return demora(() =>
        almacen.transaccion(['camposAdministracion'], () => {
          exigirAdministrador(actor)
          const motivo = motivoNoSePuedeEliminar(campoDe(id))
          if (motivo) throw accionNoPermitida(motivo)
          almacen.datos.camposAdministracion = almacen.datos.camposAdministracion.filter((c) => c.id !== id)
        }),
      )
    },
  }
}
