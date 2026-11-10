import { useCallback, useEffect, useRef, useState } from 'react'
import type { Id } from '@/modelo'
import { leerRespetandoElTipo, servicios, type OpcionesOcr, type ResultadoOcr } from '@/servicios'

export type EstadoLectura =
  | { fase: 'inactiva' }
  | { fase: 'leyendo'; segundos: number; archivo: string }
  | { fase: 'lista'; resultado: ResultadoOcr; /** Otro tipo que el servicio cree que es el archivo; se pregunta, no se aplica. */ tipoSugerido?: Id | null }
  | { fase: 'error'; error: unknown }

/** Lo que devuelve una lectura: lo leído y, si el servicio cree que es de otro tipo, ese otro tipo. */
export interface LecturaTerminada {
  resultado: ResultadoOcr
  tipoSugerido: Id | null
}

/**
 * Lee un documento con el OCR. Cada página tarda varios segundos, así que se informa el tiempo
 * transcurrido y se puede cancelar. Solo cuenta la lectura más reciente. Si se indica `tipoDocumentalId`, ese tipo
 * manda: se lee con él y, si el servicio reconoce otro, se devuelve como sugerencia.
 */
export function useLecturaOcr() {
  const [estado, setEstado] = useState<EstadoLectura>({ fase: 'inactiva' })
  const control = useRef<AbortController | null>(null)
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null)
  const numero = useRef(0)

  const detenerReloj = useCallback(() => {
    if (reloj.current) clearInterval(reloj.current)
    reloj.current = null
  }, [])

  const leer = useCallback(
    async (archivo: File, opciones: Omit<OpcionesOcr, 'signal'> = {}): Promise<LecturaTerminada | null> => {
      control.current?.abort()
      detenerReloj()
      const actual = ++numero.current
      const abortador = new AbortController()
      control.current = abortador
      setEstado({ fase: 'leyendo', segundos: 0, archivo: archivo.name })
      reloj.current = setInterval(() => {
        setEstado((anterior) => (anterior.fase === 'leyendo' ? { ...anterior, segundos: anterior.segundos + 1 } : anterior))
      }, 1000)
      try {
        const { tipoDocumentalId, ...resto } = opciones
        const lectura = await leerRespetandoElTipo(servicios.ocr, archivo, tipoDocumentalId, { ...resto, signal: abortador.signal })
        if (actual !== numero.current) return null
        // El tipo elegido no tiene plantilla de lectura: no hay nada que leer.
        if (!lectura.resultado) {
          setEstado({ fase: 'inactiva' })
          return null
        }
        setEstado({ fase: 'lista', resultado: lectura.resultado, tipoSugerido: lectura.tipoSugerido })
        return { resultado: lectura.resultado, tipoSugerido: lectura.tipoSugerido }
      } catch (error) {
        if (actual === numero.current) setEstado({ fase: 'error', error })
        return null
      } finally {
        if (actual === numero.current) detenerReloj()
      }
    },
    [detenerReloj],
  )

  const cancelar = useCallback(() => {
    control.current?.abort()
  }, [])

  const reiniciar = useCallback(() => {
    numero.current += 1
    control.current?.abort()
    detenerReloj()
    setEstado({ fase: 'inactiva' })
  }, [detenerReloj])

  useEffect(
    () => () => {
      control.current?.abort()
      detenerReloj()
    },
    [detenerReloj],
  )

  return { estado, leer, cancelar, reiniciar }
}
