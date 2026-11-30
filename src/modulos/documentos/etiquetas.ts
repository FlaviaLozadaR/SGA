import type { Destino } from '@/navegacion/destinos'
import { filtrosDeSeleccion, type SeleccionDeEtiquetas } from './etiquetasDeSolicitud'

/**
 * A dónde lleva cada botón «Imprimir». La pantalla Etiqueta ya recibe lo que se va a imprimir: el documento (o todos los de una
 * solicitud) sale elegido y listo, sin tener que buscarlo.
 */

/**
 * La etiqueta de un documento, ya elegida. Con `conAdjuntos`, también las de todos los documentos de su familia: pasar el código
 * del documento principal imprime al principal y a todos sus adjuntos.
 */
export const destinoEtiquetaDeDocumento = (codigoBarras: string, opciones: { conAdjuntos?: boolean } = {}): Destino => ({
  pantallaId: 'etiqueta',
  filtros: { documento: codigoBarras, ...(opciones.conAdjuntos ? { familia: '1' } : {}) },
})

/** La etiqueta de una caja, ya elegida. Se identifica por su id interno, porque los números de caja se reciclan. */
export const destinoEtiquetaDeCaja = (cajaId: string): Destino => ({ pantallaId: 'etiqueta', filtros: { caja: cajaId } })

/** La etiqueta de un cosido, ya elegida: se identifica por el número de su caja y su texto («Cosido 03»). */
export const destinoEtiquetaDeCocido = (numeroCaja: string, texto: string): Destino => ({
  pantallaId: 'etiqueta',
  filtros: { enCaja: numeroCaja, cosido: texto },
})

/**
 * Las etiquetas de una solicitud: sus documentos (con sus adjuntos), el cosido y la caja. Sin `seleccion`, la pantalla marca solo lo
 * que nunca se imprimió; con ella, abre ya marcado lo que se eligió.
 */
export const destinoEtiquetasDeSolicitud = (codigoSolicitud: string, seleccion?: SeleccionDeEtiquetas): Destino => ({
  pantallaId: 'etiqueta',
  filtros: { solicitud: codigoSolicitud, ...(seleccion ? filtrosDeSeleccion(seleccion) : {}) },
})
