import { contenedorEnCaja, ETIQUETAS_PROCESO_DE_CAJA, normalizarContenedor, problemasDeCaja, puedeEnCajas, siguienteNumeroCaja, type Actor, type Caja, type DatosCaja, type Id } from '@/modelo'
import type { CambiosDeCaja, RepositorioCajas } from '../contratos'
import type { Almacen } from './almacen'
import { actualizarOrganizadas } from './organizacion'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

// Quién puede hacer qué con las cajas sale de la tabla `PERMISOS_DE_CAJAS` (modelo/permisosCajas.ts).

export function crearRepositorioCajas(almacen: Almacen, ahora: () => string): RepositorioCajas {
  const base = crearRepositorio(() => almacen.datos.cajas, 'la caja')
  const auditor = crearAuditor(almacen, ahora)
  /** Cada precinto tiene un código único impreso: no puede estar en dos cajas. */
  const precintoRepetido = (precintos: readonly (string | null)[], propia?: Id): string | null => {
    for (const precinto of precintos) {
      if (!precinto) continue
      const otra = almacen.datos.cajas.find((c) => c.id !== propia && [c.precinto1, c.precinto2].some((p) => p?.toLowerCase() === precinto.toLowerCase()))
      if (otra) return `El precinto ${precinto} ya está en la caja ${otra.numero}.`
    }
    return null
  }
  const documentosDe = (caja: Caja) => almacen.datos.documentos.filter((d) => d.estado !== 'anulado' && contenedorEnCaja(caja, d) !== null)
  const tieneDocumentos = (caja: Caja) => almacen.datos.documentos.some((d) => d.estado !== 'anulado' && contenedorEnCaja(caja, d) !== null)

  return {
    ...base,
    crear(datosCrudos: DatosCaja, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'historial'], () => {
          if (!puedeEnCajas('crear', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite crear cajas.')
          const datos: DatosCaja = {
            ...datosCrudos,
            ubicacion: datosCrudos.ubicacion.trim(),
            codigoAnterior: datosCrudos.codigoAnterior?.trim() || null,
            precinto1: datosCrudos.precinto1?.trim() || null,
            precinto2: datosCrudos.precinto2?.trim() || null,
            descripcion: datosCrudos.descripcion.trim(),
          }
          const problemas = problemasDeCaja(datos)
          if (problemas.length > 0) throw datosInvalidos(problemas.join(' '))
          if (!almacen.datos.gerencias.some((g) => g.id === datos.gerenciaId)) throw datosInvalidos('La gerencia indicada no existe.')

          const repetido = precintoRepetido([datos.precinto1, datos.precinto2])
          if (repetido) throw datosInvalidos(repetido)
          const cajas = almacen.datos.cajas
          const escrito = datos.numero?.trim()
          // Los números de caja se reciclan: solo no puede haber dos abiertas con el mismo.
          if (escrito && cajas.some((c) => c.estado !== 'cerrada' && c.numero.toLowerCase() === escrito.toLowerCase())) {
            throw datosInvalidos(`Ya hay una caja abierta con el número ${escrito}.`)
          }
          const caja: Caja = {
            id: siguienteId(cajas, almacen.datos.historial),
            numero: datos.numero?.trim() ? datos.numero.trim() : siguienteNumeroCaja(cajas, datos.tipo),
            codigoAnterior: datos.codigoAnterior,
            tipo: datos.tipo,
            ubicacion: datos.ubicacion,
            gerenciaId: datos.gerenciaId,
            estado: 'abierta',
            responsableId: actor.usuarioId,
            // Sin decirlo, la caja se queda en Archivo Intermedio.
            proceso: datos.proceso ?? 'AI',
            procesoAnterior: null,
            precinto1: datos.precinto1,
            precinto2: datos.precinto2,
            descripcion: datos.descripcion,
            fechaRecepcion: datos.fechaRecepcion,
          }
          almacen.datos.cajas = [...cajas, caja]
          auditor('caja', caja.id, actor, {
            accion: 'Creó la caja',
            valorAnterior: null,
            valorNuevo: caja.numero,
            detalle: [`Caja ${caja.numero}`, caja.ubicacion && `Ubicación: ${caja.ubicacion}`, caja.codigoAnterior && `Código anterior ${caja.codigoAnterior}`].filter(Boolean).join(' · '),
          })
          return structuredClone(caja)
        }),
      )
    },

    actualizar(id: Id, cambios: CambiosDeCaja, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite modificar cajas.')
          const actual = almacen.datos.cajas.find((c) => c.id === id)
          if (!actual) throw noEncontrado('La caja indicada no existe.')
          const otros = Object.keys(cambios).filter((k) => k !== 'gerenciaId' && k !== 'ubicacion' && (cambios[k as keyof CambiosDeCaja] ?? '') !== (actual[k as keyof CambiosDeCaja] ?? ''))
          if (actual.estado === 'cerrada' && otros.length > 0) throw accionNoPermitida('De una caja cerrada solo se cambian la gerencia y la ubicación.')
          const actualizada: Caja = { ...actual, ...cambios }
          actualizada.ubicacion = actualizada.ubicacion.trim()
          actualizada.descripcion = actualizada.descripcion.trim()
          actualizada.codigoAnterior = actualizada.codigoAnterior?.trim() || null
          actualizada.precinto1 = actualizada.precinto1?.trim() || null
          actualizada.precinto2 = actualizada.precinto2?.trim() || null
          const problemas = problemasDeCaja(actualizada)
          if (problemas.length > 0) throw datosInvalidos(problemas.join(' '))
          if (actualizada.gerenciaId !== actual.gerenciaId) {
            if (!almacen.datos.gerencias.some((g) => g.id === actualizada.gerenciaId)) throw datosInvalidos('La gerencia indicada no existe.')
            if (tieneDocumentos(actual)) throw accionNoPermitida('No se cambia la gerencia: la caja ya tiene documentos.')
          }
          const repetido = precintoRepetido([actualizada.precinto1, actualizada.precinto2], id)
          if (repetido) throw datosInvalidos(repetido)
          if (actualizada.proceso !== actual.proceso) actualizada.procesoAnterior = actual.proceso
          almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === id ? actualizada : c))

          const rutaDe = (gerenciaId: Id) => almacen.datos.gerencias.find((g) => g.id === gerenciaId)?.codigo ?? gerenciaId
          const comparados: [string, string | null, string | null][] = [
            ['Cambió la gerencia', rutaDe(actual.gerenciaId), rutaDe(actualizada.gerenciaId)],
            ['Cambió el archivo', ETIQUETAS_PROCESO_DE_CAJA[actual.proceso], ETIQUETAS_PROCESO_DE_CAJA[actualizada.proceso]],
            ['Cambió la ubicación', actual.ubicacion || null, actualizada.ubicacion || null],
            ['Cambió la descripción', actual.descripcion || null, actualizada.descripcion || null],
            ['Cambió el código anterior', actual.codigoAnterior, actualizada.codigoAnterior],
            ['Cambió el precinto 1', actual.precinto1, actualizada.precinto1],
            ['Cambió el precinto 2', actual.precinto2, actualizada.precinto2],
          ]
          for (const [accion, antes, despues] of comparados) {
            if (antes !== despues) auditor('caja', id, actor, { accion, valorAnterior: antes, valorNuevo: despues })
          }
          return structuredClone(actualizada)
        }),
      )
    },

    marcarCerrada(id: Id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'solicitudes', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite cerrar cajas.')
          const caja = almacen.datos.cajas.find((c) => c.id === id)
          if (!caja) throw noEncontrado('La caja indicada no existe.')
          if (caja.estado === 'cerrada' || caja.proceso === 'CE') throw accionNoPermitida(`La caja ${caja.numero} ya no se puede cambiar.`)
          if (caja.cierre) throw accionNoPermitida(`La caja ${caja.numero} ya está cerrada.`)
          const suyos = documentosDe(caja).filter((d) => !d.despachoExterno)
          if (suyos.length === 0) throw accionNoPermitida(`La caja ${caja.numero} está vacía: no hay nada que cerrar.`)
          const enProceso = suyos.filter((d) => d.estado !== 'publicado').length
          if (enProceso > 0) throw accionNoPermitida(`La caja ${caja.numero} tiene ${enProceso} ${enProceso === 1 ? 'documento que sigue' : 'documentos que siguen'} en proceso: todavía no se puede cerrar.`)
          auditor('caja', id, actor, { accion: 'Cerró la caja', valorAnterior: 'Abierta', valorNuevo: 'Cerrada', detalle: `Con ${suyos.length} ${suyos.length === 1 ? 'documento' : 'documentos'}.` })
          const cerrada: Caja = { ...caja, cierre: { porId: actor.usuarioId, fecha: almacen.datos.historial.at(-1)!.fecha } }
          almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === id ? cerrada : c))
          actualizarOrganizadas(almacen, auditor, suyos.map((d) => d.solicitudId), actor)
          return structuredClone(cerrada)
        }),
      )
    },

    reabrir(id: Id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'solicitudes', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite reabrir cajas.')
          const caja = almacen.datos.cajas.find((c) => c.id === id)
          if (!caja) throw noEncontrado('La caja indicada no existe.')
          const antigua = caja.estado === 'cerrada'
          if (!caja.cierre && !antigua) throw accionNoPermitida(`La caja ${caja.numero} no está cerrada.`)
          // Los números se reciclan: no puede haber dos cajas abiertas con el mismo.
          if (antigua && almacen.datos.cajas.some((c) => c.id !== id && c.estado !== 'cerrada' && c.numero.toLowerCase() === caja.numero.toLowerCase())) {
            throw accionNoPermitida(`El número ${caja.numero} ya lo usa otra caja abierta: no se puede reabrir esta.`)
          }
          const abierta: Caja = { ...caja, cierre: null, estado: antigua ? 'abierta' : caja.estado }
          const solicitudes = documentosDe(abierta).map((d) => d.solicitudId)
          almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === id ? abierta : c))
          auditor('caja', id, actor, { accion: 'Se reabrió la caja', valorAnterior: 'Cerrada', valorNuevo: 'Abierta' })
          actualizarOrganizadas(almacen, auditor, solicitudes, actor)
          return structuredClone(abierta)
        }),
      )
    },

    eliminar(id: Id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'contenedores', 'documentos', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite eliminar cajas.')
          const caja = almacen.datos.cajas.find((c) => c.id === id)
          if (!caja) throw noEncontrado('La caja indicada no existe.')
          // Solo importan los documentos: los lotes que apunten a una caja vacía no impiden eliminarla.
          if (tieneDocumentos(caja)) throw accionNoPermitida(`La caja ${caja.numero} tiene documentos: no se puede eliminar.`)
          // Lo que alguna vez estuvo aquí y ya está en otra parte (por ejemplo, despachado) deja de apuntar a la caja.
          almacen.datos.documentos = almacen.datos.documentos.map((d) => (d.cajaId === id ? { ...d, cajaId: null } : d))
          almacen.datos.cajas = almacen.datos.cajas.filter((c) => c.id !== id)
          almacen.datos.contenedores = almacen.datos.contenedores.filter((c) => c.cajaId !== id)
          auditor('caja', id, actor, { accion: 'Eliminó la caja', valorAnterior: caja.numero, valorNuevo: null })
        }),
      )
    },

    cerrar(params: { cajaOrigenId: Id; cajaDestinoId: Id; movimientos: { documentoId: Id; contenedor: string }[] }, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'documentos', 'historial'], () => {
          if (!puedeEnCajas('cerrar', actor.rol, actor.esReemplazo)) throw accionNoPermitida('Tu rol no permite cerrar cajas.')

          const origen = almacen.datos.cajas.find((c) => c.id === params.cajaOrigenId)
          if (!origen) throw noEncontrado('La caja de origen no existe.')
          if (origen.tipo !== 'temporal') throw accionNoPermitida('Solo se pueden cerrar cajas temporales mediante este flujo.')
          if (origen.estado !== 'abierta') throw accionNoPermitida(`La caja de origen está en estado "${origen.estado}" y no se puede cerrar.`)

          const destino = almacen.datos.cajas.find((c) => c.id === params.cajaDestinoId)
          if (!destino) throw noEncontrado('La caja de destino no existe.')
          if (destino.tipo !== 'definitiva') throw accionNoPermitida('La caja de destino debe ser definitiva.')
          if (destino.estado !== 'abierta') throw accionNoPermitida(`La caja de destino está en estado "${destino.estado}".`)
          if (destino.gerenciaId !== origen.gerenciaId) throw datosInvalidos('La caja de destino debe ser de la misma gerencia.')

          const docIds = new Set(params.movimientos.map((m) => m.documentoId))
          const docsOrigen = almacen.datos.documentos.filter((d) => d.cajaId === params.cajaOrigenId)
          const docsNoIncluidos = docsOrigen.filter((d) => !docIds.has(d.id))
          if (docsNoIncluidos.length > 0) throw datosInvalidos(`Faltan ${docsNoIncluidos.length} documento(s) en el movimiento.`)

          const contenedorPorDoc = new Map(
            params.movimientos.map((m) => [m.documentoId, normalizarContenedor(m.contenedor) ?? '']),
          )
          const documentosActualizados = almacen.datos.documentos.map((d) => {
            if (d.cajaId !== params.cajaOrigenId) return d
            return { ...d, cajaId: params.cajaDestinoId, contenedor: contenedorPorDoc.get(d.id) ?? d.contenedor }
          })
          almacen.datos.documentos = documentosActualizados

          const origenCerrado: Caja = { ...origen, estado: 'cerrada' }
          almacen.datos.cajas = almacen.datos.cajas.map((c) => {
            if (c.id === params.cajaOrigenId) return origenCerrado
            return c
          })

          auditor('caja', origen.id, actor, {
            accion: 'Cerró la caja temporal',
            valorAnterior: origen.numero,
            valorNuevo: destino.numero,
            detalle: `Movió ${docsOrigen.length} documento(s) a caja definitiva ${destino.numero}`,
          })
          auditor('caja', destino.id, actor, {
            accion: 'Recibió documentos de caja temporal',
            valorAnterior: null,
            valorNuevo: origen.numero,
            detalle: `Recibió ${docsOrigen.length} documento(s) de caja temporal ${origen.numero}`,
          })

          for (const doc of docsOrigen) {
            auditor('documento', doc.id, actor, {
              accion: 'Movido de caja',
              valorAnterior: `${origen.numero} · ${doc.contenedor ?? 'sin contenedor'}`,
              valorNuevo: `${destino.numero} · ${contenedorPorDoc.get(doc.id) || 'sin contenedor'}`,
            })
          }

          const docsMoved = documentosActualizados.filter((d) => docIds.has(d.id))
          return {
            cajaOrigen: structuredClone(origenCerrado),
            cajaDestino: structuredClone(destino),
            documentos: structuredClone(docsMoved),
          }
        }),
      )
    },

    imprimirEtiqueta(id: Id, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['historial'], () => {
          const caja = almacen.datos.cajas.find((c) => c.id === id)
          if (!caja) throw noEncontrado('La caja no existe.')
          auditor('caja', id, actor, { accion: 'Imprimió etiqueta', valorAnterior: null, valorNuevo: caja.numero })
        }),
      )
    },
  }
}

/** Nunca reutiliza el id de una caja eliminada: su historial sigue ahí y no se debe mezclar. */
function siguienteId(cajas: readonly Caja[], historial: readonly { entidad: string; entidadId: Id }[]): Id {
  const usados = [...cajas.map((c) => c.id), ...historial.filter((e) => e.entidad === 'caja').map((e) => e.entidadId)]
  const numeros = usados.map((id) => Number(/^cx-(\d+)$/.exec(id)?.[1] ?? 0))
  return `cx-${Math.max(0, ...numeros) + 1}`
}
