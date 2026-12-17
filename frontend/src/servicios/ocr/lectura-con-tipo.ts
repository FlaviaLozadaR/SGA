import type { Id } from '@/modelo'
import { ErrorOcr, type OcrService, type OpcionesOcr, type ResultadoOcr } from './contrato'

export interface LecturaConTipo {
  /** Lo leído con la plantilla del tipo elegido. `null` si ese tipo no tiene plantilla de lectura. */
  resultado: ResultadoOcr | null
  /** Otro tipo que el servicio cree que es el archivo. Nunca se aplica solo: se le pregunta a la persona. */
  tipoSugerido: Id | null
}

/**
 * Lee un archivo respetando el tipo documental que la persona ya eligió. El tipo elegido manda: es el que se pasa al
 * servicio y el que se usa para llenar los campos.
 *
 * Aun así se le pide al servicio que reconozca el tipo por su cuenta (una primera lectura sin tipo). Si coincide con el
 * elegido, esa misma lectura sirve y no se repite. Si es otro, se vuelve a leer con el tipo elegido y el otro se
 * devuelve como `tipoSugerido`, para avisar «Este archivo parece de tipo X. ¿Cambiar?» sin cambiar nada en silencio.
 *
 * Sin tipo elegido, se lee una sola vez y el tipo reconocido es el que vale.
 */
export async function leerRespetandoElTipo(
  ocr: OcrService,
  archivo: File,
  tipoElegido: Id | null | undefined,
  opciones: Omit<OpcionesOcr, 'tipoDocumentalId'> = {},
): Promise<LecturaConTipo> {
  if (!tipoElegido) return { resultado: await ocr.analizar(archivo, opciones), tipoSugerido: null }

  const conElTipo = async (): Promise<ResultadoOcr | null> => {
    try {
      return await ocr.analizar(archivo, { ...opciones, tipoDocumentalId: tipoElegido })
    } catch (error) {
      // El tipo elegido no tiene plantilla de lectura: el archivo se muestra y los campos se llenan a mano.
      if (error instanceof ErrorOcr && error.codigo === 'tipo_desconocido') return null
      throw error
    }
  }

  const reconocida = await ocr.analizar(archivo, opciones)
  // El OCR simulado no reconoce nada: elige un ejemplo por el nombre del archivo, así que no sirve para sugerir.
  if (reconocida.simulado) return { resultado: await conElTipo(), tipoSugerido: null }

  const reconocido = reconocida.tipoDocumentalId
  if (reconocido === tipoElegido) return { resultado: { ...reconocida, tipoDetectado: false }, tipoSugerido: null }
  return { resultado: await conElTipo(), tipoSugerido: reconocido }
}
