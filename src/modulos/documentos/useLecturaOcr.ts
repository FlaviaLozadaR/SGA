import { useCallback, useEffect, useRef, useState } from 'react'
import { servicios, type OpcionesOcr, type ResultadoOcr } from '@/servicios'

export type EstadoLectura =
  | { fase: 'inactiva' }
  | { fase: 'leyendo'; segundos: number; archivo: string }
  | { fase: 'lista'; resultado: ResultadoOcr }
  | { fase: 'error'; error: unknown }

/**
 * Lee un documento con el OCR. Cada página tarda varios segundos, así que se informa el tiempo
 * transcurrido y se puede cancelar. Solo cuenta la lectura más reciente.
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
    async (archivo: File, opciones: Omit<OpcionesOcr, 'signal'> = {}): Promise<ResultadoOcr | null> => {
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
        const resultado = await servicios.ocr.analizar(archivo, { ...opciones, signal: abortador.signal })
        if (actual !== numero.current) return null
        setEstado({ fase: 'lista', resultado })
        return resultado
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
