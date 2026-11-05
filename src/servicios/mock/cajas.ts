import { problemasDeCaja, siguienteNumeroCaja, type Actor, type Caja, type DatosCaja, type Id } from '@/modelo'
import type { RepositorioCajas } from '../contratos'
import type { Almacen } from './almacen'
import { accionNoPermitida, crearAuditor, datosInvalidos } from './escritura'
import { crearRepositorio, demora } from './repositorio'

/** Quién arma cajas: Producción al registrar y Archivo Central. */
const ROLES_QUE_CREAN = ['produccion', 'archivo_central']

export function crearRepositorioCajas(almacen: Almacen, ahora: () => string): RepositorioCajas {
  const base = crearRepositorio(() => almacen.datos.cajas, 'la caja')
  const auditor = crearAuditor(almacen, ahora)

  return {
    ...base,
    crear(datosCrudos: DatosCaja, actor: Actor) {
      return demora(() =>
        almacen.transaccion(['cajas', 'historial'], () => {
          if (!ROLES_QUE_CREAN.includes(actor.rol)) throw accionNoPermitida('Tu rol no permite crear cajas.')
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
          const caja: Caja = {
            id: siguienteId(cajas),
            numero: siguienteNumeroCaja(cajas, datos.tipo),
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
  }
}

function siguienteId(cajas: readonly Caja[]): Id {
  const numeros = cajas.map((c) => Number(/^cx-(\d+)$/.exec(c.id)?.[1] ?? 0))
  return `cx-${Math.max(0, ...numeros) + 1}`
}
