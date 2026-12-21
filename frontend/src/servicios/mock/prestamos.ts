import {
  ESTADOS_PRESTAMO_ABIERTOS,
  ETIQUETAS_ESTADO_PRESTAMO,
  motivoNoSePuedePedir,
  puedeAtenderPrestamos,
  siguienteCodigoDePrestamo,
  esOperativo,
  esSupervisor,
  type Actor,
  type Id,
  type Prestamo,
} from '@/modelo'
import type { RepositorioPrestamos } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const limpiar = (texto: string) => texto.replace(/\s+/g, ' ').trim()

export function crearRepositorioPrestamos(almacen: Almacen, ahora: () => string): RepositorioPrestamos {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.prestamos, 'el préstamo')

  const buscar = (id: Id): Prestamo => {
    const prestamo = almacen.datos.prestamos.find((p) => p.id === id)
    if (!prestamo) throw noEncontrado('No se encontró el pedido de préstamo.')
    return prestamo
  }
  const exigirArchivo = (actor: Actor) => {
    if (!puedeAtenderPrestamos(actor.rol)) throw accionNoPermitida('Solo el equipo de archivo atiende los préstamos.')
  }
  const guardar = (nuevo: Prestamo) => {
    almacen.datos.prestamos = almacen.datos.prestamos.map((p) => (p.id === nuevo.id ? nuevo : p))
    return structuredClone(nuevo)
  }
  /** Anota el paso en el pedido y en cada uno de sus documentos. */
  const anotar = (prestamo: Prestamo, actor: Actor, accion: string, detalle?: string, ids: readonly Id[] = prestamo.items.map((i) => i.documentoId)) => {
    auditor('prestamo', prestamo.id, actor, { accion, valorAnterior: null, valorNuevo: prestamo.codigo, ...(detalle ? { detalle } : {}) })
    for (const id of ids) auditor('documento', id, actor, { accion, valorAnterior: null, valorNuevo: prestamo.codigo, ...(detalle ? { detalle } : {}) })
  }

  return {
    ...base,

    solicitar(datos, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          const ids = [...new Set(datos.documentoIds)]
          if (ids.length === 0) throw datosInvalidos('Elige al menos un documento.')
          for (const id of ids) {
            const documento = almacen.datos.documentos.find((d) => d.id === id)
            if (!documento) throw noEncontrado('Uno de los documentos no existe.')
            const motivo = motivoNoSePuedePedir(documento, almacen.datos.prestamos, actor.usuarioId)
            if (motivo) throw accionNoPermitida(`${documento.codigoDocumento ?? documento.codigoBarras}: ${motivo}`)
          }
          const numeros = almacen.datos.prestamos.map((p) => Number(/^pr-(\d+)$/.exec(p.id)?.[1] ?? 0))
          const prestamo: Prestamo = {
            id: `pr-${String(Math.max(0, ...numeros) + 1).padStart(3, '0')}`,
            codigo: siguienteCodigoDePrestamo(almacen.datos.prestamos.map((p) => p.codigo)),
            solicitanteId: actor.usuarioId,
            motivo: limpiar(datos.motivo ?? ''),
            fechaPedido: ahora().slice(0, 19),
            estado: 'por_atender',
            items: ids.map((documentoId) => ({ documentoId, estado: 'pendiente' as const, motivo: null })),
            atendidoPorId: null,
            destino: null,
            recibidoPor: null,
            fechaEntrega: null,
            fechaDevolucion: null,
            fechaRequerida: datos.fechaRequerida || null,
            fechaLimite: null,
          }
          almacen.datos.prestamos = [...almacen.datos.prestamos, prestamo]
          anotar(prestamo, actor, 'Pidió prestado', prestamo.motivo || undefined)
          return structuredClone(prestamo)
        }),
      )
    },

    asignar(id, responsableId, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          if (!esSupervisor(actor.rol)) throw accionNoPermitida('Solo el Supervisor decide quién atiende los préstamos.')
          const prestamo = buscar(id)
          if (prestamo.estado !== 'por_atender' && prestamo.estado !== 'preparando') throw accionNoPermitida(`El pedido ${prestamo.codigo} ya está ${ETIQUETAS_ESTADO_PRESTAMO[prestamo.estado].toLowerCase()}: no se puede cambiar quién lo atiende.`)
          const persona = responsableId ? almacen.datos.usuarios.find((u) => u.id === responsableId) : null
          if (responsableId && (!persona?.activo || !persona.roles.some((r) => esOperativo(r) || r === 'administrador'))) throw datosInvalidos('Elige a una persona activa del equipo de archivo.')
          if (prestamo.atendidoPorId === responsableId) return structuredClone(prestamo)
          const nuevo: Prestamo = { ...prestamo, atendidoPorId: responsableId }
          anotar(nuevo, actor, responsableId ? 'Asignó el préstamo' : 'Dejó el préstamo sin asignar', persona ? `A ${persona.nombre}.` : undefined)
          return guardar(nuevo)
        }),
      )
    },

    tomar(id, actor, responsableId = actor.usuarioId) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          exigirArchivo(actor)
          const prestamo = buscar(id)
          if (prestamo.estado !== 'por_atender') throw accionNoPermitida(`El pedido ${prestamo.codigo} ya está ${ETIQUETAS_ESTADO_PRESTAMO[prestamo.estado].toLowerCase()}.`)
          if (prestamo.atendidoPorId && prestamo.atendidoPorId !== actor.usuarioId && !esSupervisor(actor.rol)) {
            const nombre = almacen.datos.usuarios.find((u) => u.id === prestamo.atendidoPorId)?.nombre ?? 'otra persona'
            throw accionNoPermitida(`El pedido ${prestamo.codigo} está asignado a ${nombre}.`)
          }
          const persona = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!persona?.activo || !persona.roles.some((r) => esOperativo(r) || r === 'administrador')) throw datosInvalidos('Elige a una persona activa del equipo de archivo.')
          const nuevo: Prestamo = { ...prestamo, estado: 'preparando', atendidoPorId: responsableId }
          anotar(nuevo, actor, 'Empezó a preparar el préstamo', `Atiende ${persona.nombre}.`)
          return guardar(nuevo)
        }),
      )
    },

    marcarDocumento(id, documentoId, estado, motivo, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          exigirArchivo(actor)
          const prestamo = buscar(id)
          if (prestamo.estado !== 'preparando') throw accionNoPermitida('Toma el pedido para empezar a reunir los documentos.')
          if (!prestamo.items.some((i) => i.documentoId === documentoId)) throw noEncontrado('Ese documento no está en el pedido.')
          const razon = limpiar(motivo ?? '')
          const nuevo: Prestamo = {
            ...prestamo,
            items: prestamo.items.map((i) => (i.documentoId === documentoId ? { ...i, estado, motivo: estado === 'no_disponible' ? razon : null } : i)),
          }
          // Marcar un documento como completo o incompleto es una revisión de trabajo, reversible: no deja línea en el historial.
          return guardar(nuevo)
        }),
      )
    },

    entregar(id, datos, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          exigirArchivo(actor)
          const prestamo = buscar(id)
          if (prestamo.estado !== 'preparando') throw accionNoPermitida('Solo se entrega un pedido que ya se está preparando.')
          const listos = prestamo.items.filter((i) => i.estado === 'listo')
          const faltan = prestamo.items.length - listos.length
          if (faltan > 0) throw accionNoPermitida(`Faltan ${faltan} de ${prestamo.items.length} ${faltan === 1 ? 'documento' : 'documentos'} por marcar como completos: solo se entrega cuando están todos. Cancela el pedido si no se puede atender.`)
          const destino = limpiar(datos.destino)
          const recibidoPor = limpiar(datos.recibidoPor)
          if (destino === '') throw datosInvalidos('Indica adónde se presta el documento (oficina, gerencia o piso).')
          if (recibidoPor === '') throw datosInvalidos('Indica quién lo recibe.')
          const nuevo: Prestamo = { ...prestamo, estado: 'entregado', destino, recibidoPor, fechaEntrega: (datos.fechaEntrega || ahora()).slice(0, 19), fechaLimite: datos.fechaLimite || null }
          anotar(nuevo, actor, 'Entregó el préstamo', `Revisó ${listos.length} de ${prestamo.items.length} ${prestamo.items.length === 1 ? 'documento' : 'documentos'}. A ${destino} · recibió ${recibidoPor}.${datos.fechaLimite ? ` Plazo hasta el ${datos.fechaLimite.split('-').reverse().join('/')}.` : ''}`, listos.map((i) => i.documentoId))
          return guardar(nuevo)
        }),
      )
    },

    registrarDevolucion(id, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          exigirArchivo(actor)
          const prestamo = buscar(id)
          if (prestamo.estado !== 'entregado') throw accionNoPermitida('Solo se recibe la devolución de un pedido entregado.')
          const nuevo: Prestamo = { ...prestamo, estado: 'devuelto', fechaDevolucion: ahora().slice(0, 19) }
          anotar(nuevo, actor, 'Recibió la devolución del préstamo', undefined, prestamo.items.filter((i) => i.estado === 'listo').map((i) => i.documentoId))
          return guardar(nuevo)
        }),
      )
    },

    cancelar(id, actor) {
      return demora(() =>
        almacen.transaccion(['prestamos', 'historial'], () => {
          const prestamo = buscar(id)
          if (!puedeAtenderPrestamos(actor.rol) && prestamo.solicitanteId !== actor.usuarioId) throw accionNoPermitida('Solo quien pidió el préstamo o el equipo de archivo lo cancela.')
          if (prestamo.estado !== 'por_atender' && prestamo.estado !== 'preparando') throw accionNoPermitida(`El pedido ${prestamo.codigo} ya no se puede cancelar.`)
          const nuevo: Prestamo = { ...prestamo, estado: 'cancelado' }
          anotar(nuevo, actor, 'Canceló el préstamo')
          return guardar(nuevo)
        }),
      )
    },
  }
}

/** Para que Archivo Final no despache lo que está prestado. */
export const documentosPrestados = (prestamos: readonly Prestamo[]): Set<Id> =>
  new Set(prestamos.filter((p) => ESTADOS_PRESTAMO_ABIERTOS.includes(p.estado)).flatMap((p) => p.items.filter((i) => i.estado !== 'no_disponible').map((i) => i.documentoId)))
