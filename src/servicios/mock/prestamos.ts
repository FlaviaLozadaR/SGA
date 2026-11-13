import type { Actor, Id, Prestamo } from '@/modelo'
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
  }
}
