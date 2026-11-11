import type { Actor, Campo, CampoAdministrado, Id, TipoDeDato } from '@/modelo'
import {
  motivoNoSePuedeCambiarElTipo,
  motivoNoSePuedeEliminar,
  opcionesValidas,
  problemaDeLaLista,
  problemasDelCampo,
  problemaDelNombre,
} from '@/modulos/administracion/catalogosCampos'
import { vistaDeCampos } from '@/modulos/administracion/usoDeCampos'
import type { DatosDeCampoNuevo, RepositorioCamposAdministrados } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const SOLO_ADMINISTRADOR = 'Solo el administrador cambia los catálogos y campos.'

const siguienteId = (campos: readonly Campo[]) =>
  `ca-${String(campos.reduce((maximo, c) => Math.max(maximo, Number(/^ca-(\d+)$/.exec(c.id)?.[1] ?? 0)), 0) + 1).padStart(3, '0')}`

/**
 * Catálogos y campos de Administración. Es la misma tabla `campos` que usa el formulario de documentos: un campo
 * pertenece a un catálogo. El uso (tipos y documentos) se calcula en cada consulta, no se guarda.
 */
export function crearRepositorioCamposAdministrados(almacen: Almacen): RepositorioCamposAdministrados {
  const vista = () => vistaDeCampos(almacen.datos.campos, almacen.datos.catalogos, almacen.datos.tiposDocumentales, almacen.datos.documentos)
  const base = crearRepositorio(vista, 'el campo')

  const exigirAdministrador = (actor: Actor) => {
    if (actor.rol !== 'administrador') throw accionNoPermitida(SOLO_ADMINISTRADOR)
  }
  const campoDe = (id: Id): CampoAdministrado => {
    const campo = vista().find((c) => c.id === id)
    if (!campo) throw noEncontrado('El campo no existe.')
    return campo
  }
  const guardar = (campo: Campo): CampoAdministrado => {
    almacen.datos.campos = almacen.datos.campos.map((c) => (c.id === campo.id ? campo : c))
    return campoDe(campo.id)
  }
  const crudoDe = (id: Id): Campo => almacen.datos.campos.find((c) => c.id === id) as Campo
  // Al cambiar de tipo, las opciones y el valor por defecto del tipo anterior ya no sirven.
  const sinOpciones = ({ opciones: _opciones, porDefecto: _porDefecto, ...resto }: Campo): Campo => resto
  // Si el valor por defecto deja de estar entre las opciones, se quita.
  const conOpciones = (campo: Campo, texto: string): Campo => {
    const opciones = opcionesValidas(texto)
    const { porDefecto, ...resto } = campo
    return { ...resto, opciones, ...(porDefecto !== undefined && opciones.includes(porDefecto) ? { porDefecto } : {}) }
  }

  return {
    ...base,

    crear(datos: DatosDeCampoNuevo, actor) {
      return demora(() =>
        almacen.transaccion(['campos'], () => {
          exigirAdministrador(actor)
          const catalogo = almacen.datos.catalogos.find((c) => c.nombre === datos.catalogo)
          const problemas = Object.values(problemasDelCampo(datos, vista()))
          if (problemas.length > 0 || !catalogo) throw datosInvalidos((problemas[0] as string | undefined) ?? 'Elige un catálogo de la lista.')
          const campo: Campo = {
            id: siguienteId(almacen.datos.campos),
            nombre: datos.nombre.trim(),
            tipoDato: datos.tipoDato,
            catalogoId: catalogo.id,
            ...(datos.tipoDato === 'L' ? { opciones: opcionesValidas(datos.lista) } : {}),
          }
          almacen.datos.campos = [...almacen.datos.campos, campo]
          return campoDe(campo.id)
        }),
      )
    },

    actualizar(id: Id, cambios: { nombre: string; tipoDato: TipoDeDato; lista?: string }, actor) {
      return demora(() =>
        almacen.transaccion(['campos'], () => {
          exigirAdministrador(actor)
          const actual = campoDe(id)
          const nombre = problemaDelNombre(cambios.nombre, actual.catalogo, vista(), id)
          if (nombre) throw datosInvalidos(nombre)
          const motivo = motivoNoSePuedeCambiarElTipo(actual, cambios.tipoDato)
          if (motivo) throw accionNoPermitida(motivo)
          const nuevo: Campo = { ...crudoDe(id), nombre: cambios.nombre.trim(), tipoDato: cambios.tipoDato }
          if (cambios.tipoDato === actual.tipoDato) return guardar(nuevo)
          if (cambios.tipoDato !== 'L') return guardar(sinOpciones(nuevo))
          // Una lista necesita opciones.
          const problema = problemaDeLaLista(cambios.lista ?? '')
          if (problema) throw datosInvalidos(problema)
          return guardar(conOpciones(sinOpciones(nuevo), cambios.lista ?? ''))
        }),
      )
    },

    actualizarLista(id: Id, lista: string, actor) {
      return demora(() =>
        almacen.transaccion(['campos'], () => {
          exigirAdministrador(actor)
          const actual = campoDe(id)
          if (actual.tipoDato !== 'L') throw accionNoPermitida('Solo los campos de tipo lista tienen opciones.')
          const problema = problemaDeLaLista(lista)
          if (problema) throw datosInvalidos(problema)
          return guardar(conOpciones(crudoDe(id), lista))
        }),
      )
    },

    eliminar(id: Id, actor) {
      return demora(() =>
        almacen.transaccion(['campos'], () => {
          exigirAdministrador(actor)
          const motivo = motivoNoSePuedeEliminar(campoDe(id))
          if (motivo) throw accionNoPermitida(motivo)
          almacen.datos.campos = almacen.datos.campos.filter((c) => c.id !== id)
        }),
      )
    },
  }
}
