import type { Actor, Id, ModalidadPedido, Prestamo } from '@/modelo'
import { esOperativo, puedeAsignarSolicitudes } from '@/modelo/permisos'
import type { RepositorioPrestamos } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

const TABLAS = ['prestamos', 'historial'] as const

/**
 * Los préstamos de documentos. Quien los pidió los gestiona desde «Mis solicitudes de préstamos»: quita de la lista los que no
 * quiere y envía los demás a Archivo. Nadie toca los de otra persona. Cada cambio queda en la bitácora.
 */
export function crearRepositorioPrestamos(almacen: Almacen, ahora: () => string): RepositorioPrestamos {
  const auditor = crearAuditor(almacen, ahora)
  const base = crearRepositorio(() => almacen.datos.prestamos, 'el préstamo')

  const propio = (id: Id, actor: Actor): Prestamo => {
    const prestamo = almacen.datos.prestamos.find((p) => p.id === id)
    if (!prestamo) throw noEncontrado('El préstamo no existe.')
    if (prestamo.solicitanteId !== actor.usuarioId) throw accionNoPermitida('Solo quien pidió el documento puede cambiar esta solicitud.')
    return prestamo
  }
  const codigoDe = (documentoId: Id) => almacen.datos.documentos.find((d) => d.id === documentoId)?.codigoBarras ?? documentoId

  return {
    ...base,

    quitar(id, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          const prestamo = propio(id, actor)
          if (prestamo.estado !== 'por_enviar') throw accionNoPermitida('Solo se quita de la lista un documento que todavía no se envió.')
          almacen.datos.prestamos = almacen.datos.prestamos.filter((p) => p.id !== id)
          auditor('prestamo', id, actor, { accion: 'Quitó el documento de la lista', valorAnterior: codigoDe(prestamo.documentoId), valorNuevo: null })
        }),
      )
    },

    enviar(ids, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          if (ids.length === 0) throw datosInvalidos('Elige al menos un documento para enviar.')
          const prestamos = ids.map((id) => propio(id, actor))
          for (const prestamo of prestamos) {
            if (prestamo.estado !== 'por_enviar') throw accionNoPermitida(`El documento ${codigoDe(prestamo.documentoId)} ya se envió.`)
          }
          const hoy = ahora().slice(0, 10)
          const enviados = new Set(ids)
          almacen.datos.prestamos = almacen.datos.prestamos.map((p) => (enviados.has(p.id) ? { ...p, estado: 'en_proceso' as const, fechaEnvio: hoy } : p))
          for (const prestamo of prestamos) {
            auditor('prestamo', prestamo.id, actor, { accion: 'Envió la solicitud de préstamo', valorAnterior: prestamo.estado, valorNuevo: 'en_proceso', detalle: `Documento ${codigoDe(prestamo.documentoId)}` })
          }
          return structuredClone(almacen.datos.prestamos.filter((p) => enviados.has(p.id)))
        }),
      )
    },

    solicitar(documentoId, modalidad: ModalidadPedido, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          const documento = almacen.datos.documentos.find((d) => d.id === documentoId)
          if (!documento) throw noEncontrado('El documento no existe.')
          if (documento.estado !== 'publicado') throw datosInvalidos('Solo se pueden pedir documentos publicados.')
          if (modalidad !== 'digital' && modalidad !== 'fisico') throw datosInvalidos('Elige si lo quieres digital o físico.')
          const vigente = almacen.datos.prestamos.find((p) => p.documentoId === documentoId && p.solicitanteId === actor.usuarioId && ['por_enviar', 'en_proceso', 'en_mi_poder'].includes(p.estado))
          if (vigente) throw datosInvalidos('Ya tienes un pedido de este documento. Míralo en «Pedidos de documentos».')
          const numero = Math.max(0, ...almacen.datos.prestamos.map((p) => Number(p.id.replace(/\D/g, '')) || 0)) + 1
          const nuevo: Prestamo = {
            id: `pm-${numero}`,
            documentoId,
            solicitanteId: actor.usuarioId,
            estado: 'en_proceso',
            fechaEnvio: ahora().slice(0, 10),
            fechaDevolucion: null,
            proceso: 'AC',
            modalidad,
            responsableId: null,
            fechaEntrega: null,
          }
          almacen.datos.prestamos = [...almacen.datos.prestamos, nuevo]
          auditor('prestamo', nuevo.id, actor, {
            accion: 'Solicitó el documento',
            valorAnterior: null,
            valorNuevo: 'en_proceso',
            detalle: `Documento ${codigoDe(documentoId)} · ${modalidad === 'digital' ? 'copia digital' : 'papel'}`,
          })
          return structuredClone(nuevo)
        }),
      )
    },

    asignar(ids, responsableId, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          if (!puedeAsignarSolicitudes(actor.rol, actor.esReemplazo)) throw accionNoPermitida('Solo el Supervisor asigna los pedidos de documentos.')
          if (ids.length === 0) throw datosInvalidos('Elige al menos un pedido.')
          const persona = almacen.datos.usuarios.find((u) => u.id === responsableId)
          if (!persona?.activo || !(persona.roles.includes('auxiliar') || persona.roles.includes('colaborador'))) {
            throw datosInvalidos('El responsable debe ser un Auxiliar o un Supervisor activo.')
          }
          const pedidos = ids.map((id) => {
            const p = almacen.datos.prestamos.find((x) => x.id === id)
            if (!p) throw noEncontrado('El pedido no existe.')
            if (p.estado !== 'en_proceso') throw accionNoPermitida('Solo se asigna un pedido que está en proceso.')
            return p
          })
          const elegidos = new Set(ids)
          almacen.datos.prestamos = almacen.datos.prestamos.map((p) => (elegidos.has(p.id) ? { ...p, responsableId } : p))
          for (const p of pedidos) {
            const antes = p.responsableId ? (almacen.datos.usuarios.find((u) => u.id === p.responsableId)?.nombre ?? null) : null
            auditor('prestamo', p.id, actor, { accion: 'Asignó el pedido', valorAnterior: antes, valorNuevo: persona.nombre, detalle: `Documento ${codigoDe(p.documentoId)}` })
          }
          return structuredClone(almacen.datos.prestamos.filter((p) => elegidos.has(p.id)))
        }),
      )
    },

    entregar(id, actor) {
      return demora(() =>
        almacen.transaccion([...TABLAS], () => {
          if (!esOperativo(actor.rol)) throw accionNoPermitida('Solo el Supervisor o un Auxiliar entrega los pedidos.')
          const p = almacen.datos.prestamos.find((x) => x.id === id)
          if (!p) throw noEncontrado('El pedido no existe.')
          if (p.estado !== 'en_proceso') throw accionNoPermitida('Solo se entrega un pedido que está en proceso.')
          if (!p.responsableId) throw accionNoPermitida('Primero hay que asignar el pedido a alguien.')
          if (actor.rol === 'auxiliar' && p.responsableId !== actor.usuarioId) throw accionNoPermitida('Solo quien tiene asignado el pedido lo entrega.')
          const hoy = ahora().slice(0, 10)
          almacen.datos.prestamos = almacen.datos.prestamos.map((x) => (x.id === id ? { ...x, estado: 'en_mi_poder' as const, fechaEntrega: hoy } : x))
          auditor('prestamo', id, actor, { accion: 'Entregó el pedido', valorAnterior: 'en_proceso', valorNuevo: 'en_mi_poder', detalle: `Documento ${codigoDe(p.documentoId)}` })
          return structuredClone(almacen.datos.prestamos.find((x) => x.id === id) as Prestamo)
        }),
      )
    },
  }
}
