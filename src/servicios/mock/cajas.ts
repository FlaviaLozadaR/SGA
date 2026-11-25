import { normalizarContenedor, problemasDeCaja, puedeEnCajas, siguienteNumeroCaja, type Actor, type Caja, type DatosCaja, type Id } from '@/modelo'
import type { RepositorioCajas } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos, noEncontrado } from './escritura'
import { crearRepositorio, demora } from './repositorio'

// Quién puede hacer qué con las cajas sale de la tabla `PERMISOS_DE_CAJAS` (modelo/permisosCajas.ts).

export function crearRepositorioCajas(almacen: Almacen, ahora: () => string): RepositorioCajas {
  const base = crearRepositorio(() => almacen.datos.cajas, 'la caja')
  const auditor = crearAuditor(almacen, ahora)

  return {
    ...base,
    crear(datosCrudos: DatosCaja, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'historial'], () => {
          if (!puedeEnCajas('crear', actor.rol)) throw accionNoPermitida('Tu rol no permite crear cajas.')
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

          const cajas = almacen.datos.cajas
          const escrito = datos.numero?.trim()
          // Los números de caja se reciclan: solo no puede haber dos abiertas con el mismo.
          if (escrito && cajas.some((c) => c.estado !== 'cerrada' && c.numero.toLowerCase() === escrito.toLowerCase())) {
            throw datosInvalidos(`Ya hay una caja abierta con el número ${escrito}.`)
          }
          const caja: Caja = {
            id: siguienteId(cajas),
            numero: datos.numero?.trim() ? datos.numero.trim() : siguienteNumeroCaja(cajas, datos.tipo),
            codigoAnterior: datos.codigoAnterior,
            tipo: datos.tipo,
            ubicacion: datos.ubicacion,
            gerenciaId: datos.gerenciaId,
            estado: 'abierta',
            responsableId: actor.usuarioId,
            // Una caja temporal está en el proceso de Archivo Intermedio; una definitiva, en Archivo Central.
            proceso: datos.tipo === 'temporal' ? 'AI' : 'AC',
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
            detalle: `Caja ${caja.tipo} en ${caja.ubicacion}${caja.codigoAnterior ? ` · Código anterior ${caja.codigoAnterior}` : ''}`,
          })
          return structuredClone(caja)
        }),
      )
    },

    actualizar(id: Id, datos: Partial<Pick<Caja, 'ubicacion' | 'precinto1' | 'precinto2' | 'descripcion'>>, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'historial'], () => {
          if (!puedeEnCajas('modificar', actor.rol)) throw accionNoPermitida('Tu rol no permite modificar cajas.')
          const actual = almacen.datos.cajas.find((c) => c.id === id)
          if (!actual) throw noEncontrado('La caja indicada no existe.')
          if (actual.estado === 'cerrada') throw accionNoPermitida('No se puede modificar una caja cerrada.')
          const actualizada: Caja = { ...actual, ...datos }
          const problemas = problemasDeCaja(actualizada)
          if (problemas.length > 0) throw datosInvalidos(problemas.join(' '))
          almacen.datos.cajas = almacen.datos.cajas.map((c) => (c.id === id ? actualizada : c))
          auditor('caja', id, actor, {
            accion: 'Modificó la caja',
            valorAnterior: actual.ubicacion,
            valorNuevo: actualizada.ubicacion,
            detalle: 'Datos actualizados',
          })
          return structuredClone(actualizada)
        }),
      )
    },

    cerrar(params: { cajaOrigenId: Id; cajaDestinoId: Id; movimientos: { documentoId: Id; contenedor: string }[] }, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'documentos', 'historial'], () => {
          if (!puedeEnCajas('cerrar', actor.rol)) throw accionNoPermitida('Tu rol no permite cerrar cajas.')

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

function siguienteId(cajas: readonly Caja[]): Id {
  const numeros = cajas.map((c) => Number(/^cx-(\d+)$/.exec(c.id)?.[1] ?? 0))
  return `cx-${Math.max(0, ...numeros) + 1}`
}
