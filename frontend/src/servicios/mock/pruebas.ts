import type { DatosEjemplo } from '@/datos'
import { OcrSimulado } from '../ocr/ocr-simulado'
import type { Almacenamiento } from './almacen'
import { crearServiciosMock } from './index'

/** Ayudas para las pruebas de los repositorios: un `localStorage` en memoria y servicios sobre él. */

export function memoria(inicial: Record<string, string> = {}): Almacenamiento & { contenido: Record<string, string> } {
  const contenido = { ...inicial }
  return {
    contenido,
    getItem: (clave) => contenido[clave] ?? null,
    setItem: (clave, valor) => {
      contenido[clave] = valor
    },
    removeItem: (clave) => {
      delete contenido[clave]
    },
  }
}

export function serviciosDePrueba(datos: DatosEjemplo, almacenamiento: Almacenamiento | null = null, hora = '2026-11-05T10:30:00') {
  return crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), datos, { almacenamiento, ahora: () => hora })
}

/** Los datos sin tope de documentos por solicitud, para las pruebas que crean varios y revisan otra cosa. */
export function datosSinTope(datos: DatosEjemplo): DatosEjemplo {
  const copia = structuredClone(datos)
  for (const solicitud of copia.solicitudes) solicitud.cantidadDocumentos = 0
  return copia
}
