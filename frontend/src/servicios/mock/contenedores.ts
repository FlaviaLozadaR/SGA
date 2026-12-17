import {
  claveDeCocido, contenedorEnCaja,
  estadoInicialDeContenedor,
  problemasDelNumero,
  siguienteCodigoContenedor,
  type Actor,
  puedeEnCajas,
  type Contenedor,
  type Id,
  type VistaPreviaDeContenedor,
} from '@/modelo'
import type { CocidoPedido, RepositorioContenedores } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

// Imprimen quienes pueden imprimir etiquetas según la tabla de permisos de cajas, y el administrador.
const puedeImprimir = (rol: Actor['rol']) => puedeEnCajas('imprimir_etiqueta', rol) || rol === 'administrador'
const hoy = (ahora: () => string) => ahora().slice(0, 10)

/** El cosido de una caja, si ya tiene registro. */
export function buscarContenedor(almacen: Almacen, cajaId: Id, texto: string): Contenedor | undefined {
  const clave = claveDeCocido(cajaId, texto)
  return almacen.datos.contenedores.find((c) => claveDeCocido(c.cajaId, c.texto) === clave)
}

/**
 * Deja registrado el cosido de esa caja y le asigna su código si todavía no lo tenía. Es lo único que asigna códigos de
 * cosido: nadie los escribe. Debe llamarse dentro de una transacción que incluya la tabla `contenedores`.
 */
export function asegurarContenedor(almacen: Almacen, ahora: () => string, cajaId: Id, texto: string): { contenedor: Contenedor; creado: boolean } {
  const existente = buscarContenedor(almacen, cajaId, texto)
  if (existente) return { contenedor: existente, creado: false }
  const caja = almacen.datos.cajas.find((c) => c.id === cajaId)
  if (!caja) throw noEncontrado('La caja no existe.')
  const limpio = texto.replace(/\s+/g, ' ').trim()
  if (limpio === '') throw datosInvalidos('Indica el cosido.')
  const existentes = almacen.datos.contenedores
  const codigo = siguienteCodigoContenedor(existentes.flatMap((c) => [c.codigo, ...(c.codigoProvisional ? [c.codigoProvisional] : [])]))
  const estado = estadoInicialDeContenedor(caja)
  const numeros = existentes.map((c) => Number(/^ct-(\d+)$/.exec(c.id)?.[1] ?? 0))
  const contenedor: Contenedor = {
    id: `ct-${Math.max(0, ...numeros) + 1}`,
    codigo,
    cajaId,
    texto: limpio,
    estado,
    codigoProvisional: estado === 'temporal' ? codigo : null,
    unificadoEnId: null,
    fechaCreacion: hoy(ahora),
  }
  almacen.datos.contenedores = [...existentes, contenedor]
  return { contenedor, creado: true }
}

/**
 * Los cosidos de las cajas. El registro se crea solo al guardar un documento con caja y cosido, o la primera vez que se
 * imprime la etiqueta de un cosido que ya existía en los datos: por eso los datos guardados no cambian ni hace falta subir
 * la versión de los datos.
 */
export function crearRepositorioContenedores(almacen: Almacen, ahora: () => string): RepositorioContenedores {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.contenedores, 'el cosido')

  const documentosDe = (cajaId: Id, texto: string) => {
    const clave = claveDeCocido(cajaId, texto)
    return almacen.datos.documentos.filter((d) => d.cajaId === cajaId && d.contenedor && claveDeCocido(cajaId, d.contenedor) === clave)
  }
  const exigirCocido = (cajaId: Id, texto: string) => {
    const caja = almacen.datos.cajas.find((c) => c.id === cajaId)
    if (!caja) throw noEncontrado('La caja no existe.')
    if (texto.trim() === '') throw datosInvalidos('Indica el cosido.')
    if (!buscarContenedor(almacen, cajaId, texto) && documentosDe(cajaId, texto).length === 0) {
      throw datosInvalidos(`La caja ${caja.numero} no tiene documentos en «${texto.trim()}».`)
    }
    return caja
  }

  const codigosEnUso = () => almacen.datos.contenedores.flatMap((c) => [c.codigo, ...(c.codigoProvisional ? [c.codigoProvisional] : [])])
  /** Quita los repetidos (la misma caja y el mismo cosido), conservando el orden. */
  const sinRepetir = (cocidos: readonly CocidoPedido[]) => {
    const vistos = new Set<string>()
    return cocidos.filter((c) => {
      const clave = claveDeCocido(c.cajaId, c.texto)
      if (vistos.has(clave)) return false
      vistos.add(clave)
      return true
    })
  }

  return {
    ...base,

    crear({ cajaId, texto }, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['contenedores', 'historial'], () => {
          if (!puedeEnCajas('crear', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Solo el Supervisor, el Administrador o un Auxiliar reemplazante crea contenedores.')
          const caja = almacen.datos.cajas.find((c) => c.id === cajaId)
          if (!caja) throw noEncontrado('La caja no existe.')
          if (caja.estado === 'cerrada') throw accionNoPermitida(`La caja ${caja.numero} está cerrada: ya no admite contenedores nuevos.`)
          const problemas = problemasDelNumero(texto, 'el contenedor')
          if (problemas.length > 0) throw datosInvalidos(problemas.join(' '))
          if (buscarContenedor(almacen, cajaId, texto)) throw datosInvalidos(`La caja ${caja.numero} ya tiene el contenedor «${texto.trim()}».`)
          const { contenedor } = asegurarContenedor(almacen, ahora, cajaId, texto)
          auditor('contenedor', contenedor.id, actor, { accion: 'Creó el contenedor', valorAnterior: null, valorNuevo: contenedor.texto, detalle: `En la caja ${caja.numero}.` })
          return structuredClone(contenedor)
        }),
      )
    },

    eliminar(cajaId: Id, texto: string, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['contenedores', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite quitar cosidos.')
          const caja = almacen.datos.cajas.find((c) => c.id === cajaId)
          if (!caja) throw noEncontrado('La caja no existe.')
          if (caja.cierre) throw accionNoPermitida(`La caja ${caja.numero} está cerrada: reábrela para quitar cosidos.`)
          const clave = claveDeCocido(cajaId, texto)
          const ocupado = almacen.datos.documentos.some((d) => {
            if (d.estado === 'anulado') return false
            const suyo = contenedorEnCaja(caja, d)
            return suyo !== null && suyo !== '' && claveDeCocido(cajaId, suyo) === clave
          })
          if (ocupado) throw accionNoPermitida(`«${texto.trim()}» tiene documentos: pásalos a otro cosido antes de quitarlo.`)
          almacen.datos.contenedores = almacen.datos.contenedores.filter((c) => c.cajaId !== cajaId || claveDeCocido(cajaId, c.texto) !== clave)
          // En el historial de la caja, junto con el resto de sus movimientos.
          auditor('caja', cajaId, actor, { accion: 'Quitó el cosido', valorAnterior: texto.trim(), valorNuevo: null })
        }),
      )
    },

    previsualizar(cocidos) {
      return demora(() => {
        const usados = codigosEnUso()
        return sinRepetir(cocidos).map((pedido): VistaPreviaDeContenedor => {
          const caja = exigirCocido(pedido.cajaId, pedido.texto)
          const existente = buscarContenedor(almacen, pedido.cajaId, pedido.texto)
          const documentos = documentosDe(pedido.cajaId, pedido.texto).length
          if (existente) return { existe: true, codigo: existente.codigo, estado: existente.estado, texto: existente.texto, cajaId: pedido.cajaId, documentos }
          // Todavía sin registro: se muestra el código que recibiría. Se asigna de verdad al imprimir, en este mismo orden.
          const codigo = siguienteCodigoContenedor(usados)
          usados.push(codigo)
          return { existe: false, codigo, estado: estadoInicialDeContenedor(caja), texto: pedido.texto.replace(/\s+/g, ' ').trim(), cajaId: pedido.cajaId, documentos }
        })
      })
    },

    imprimirEtiquetas(cocidos, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['contenedores', 'historial'], () => {
          if (!puedeImprimir(actor.rol)) throw accionNoPermitida('Tu rol no permite imprimir etiquetas de cosidos.')
          const pedidos = sinRepetir(cocidos)
          for (const pedido of pedidos) exigirCocido(pedido.cajaId, pedido.texto)
          return pedidos.map((pedido) => {
            const { contenedor, creado } = asegurarContenedor(almacen, ahora, pedido.cajaId, pedido.texto)
            if (creado) {
              const numeroCaja = almacen.datos.cajas.find((c) => c.id === pedido.cajaId)?.numero ?? ''
              auditor('contenedor', contenedor.id, actor, { accion: 'Asignó el código del cosido', valorAnterior: null, valorNuevo: contenedor.codigo, detalle: `${contenedor.texto} · caja ${numeroCaja}` })
            }
            auditor('contenedor', contenedor.id, actor, { accion: 'Imprimió etiqueta', valorAnterior: null, valorNuevo: contenedor.codigo })
            return structuredClone(contenedor)
          })
        }),
      )
    },
  }
}
