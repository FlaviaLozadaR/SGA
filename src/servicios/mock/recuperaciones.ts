import type { DatosDeRecuperacion, RepositorioRecuperaciones } from '../contratos'
import type { Almacen } from './almacen'
import { crearAuditor, datosInvalidos } from './escritura'
import { demora } from './repositorio'

/**
 * La recuperación de documentos para auditoría. Descargar documentos en masa deja un evento en la bitácora con la persona que
 * lo hizo y cuántos documentos salieron; el contenido de la descarga no se guarda.
 */
export function crearRepositorioRecuperaciones(almacen: Almacen, ahora: () => string): RepositorioRecuperaciones {
  const auditor = crearAuditor(almacen, ahora)
  return {
    registrar(datos: DatosDeRecuperacion, actor) {
      return demora(() =>
        almacen.transaccion(['historial'], () => {
          const numeros = [datos.valores, datos.documentos, datos.sinResultados, datos.fichas]
          if (numeros.some((n) => !Number.isInteger(n) || n < 0)) throw datosInvalidos('Las cantidades de la descarga no son válidas.')
          const anteriores = almacen.datos.historial.filter((e) => e.entidad === 'recuperacion').length
          const id = `rec-${String(anteriores + 1).padStart(4, '0')}`
          auditor('recuperacion', id, actor, {
            accion: 'Descargó documentos para auditoría',
            valorAnterior: null,
            valorNuevo: `${datos.documentos} ${datos.documentos === 1 ? 'documento' : 'documentos'}`,
            detalle: `Planilla «${datos.archivo}»: ${datos.valores} ${datos.valores === 1 ? 'valor' : 'valores'}, ${datos.sinResultados} sin resultados, ${datos.fichas} ${datos.fichas === 1 ? 'ficha' : 'fichas'} sin imagen.`,
          })
        }),
      )
    },
  }
}
