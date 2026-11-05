import { useCallback, useEffect, useState } from 'react'

export interface EstadoConsulta<T> {
  datos: T | null
  cargando: boolean
  error: unknown
  reintentar: () => void
}

interface Resultado<T> {
  datos: T | null
  error: unknown
  clave: string
}

/** Ejecuta una consulta al montar y cuando cambia `clave`; ignora respuestas ya obsoletas. */
export function useConsulta<T>(consultar: () => Promise<T>, clave: string): EstadoConsulta<T> {
  const [intento, setIntento] = useState(0)
  const [resultado, setResultado] = useState<Resultado<T> | null>(null)
  const claveIntento = `${clave}#${intento}`
  const reintentar = useCallback(() => setIntento((actual) => actual + 1), [])

  useEffect(() => {
    let vigente = true
    consultar().then(
      (datos) => {
        if (vigente) setResultado({ datos, error: null, clave: claveIntento })
      },
      (error: unknown) => {
        if (vigente) setResultado({ datos: null, error, clave: claveIntento })
      },
    )
    return () => {
      vigente = false
    }
    // `consultar` suele ser una función nueva en cada render: manda `claveIntento`.
  }, [claveIntento])

  if (resultado?.clave === claveIntento) {
    return { datos: resultado.datos, cargando: false, error: resultado.error, reintentar }
  }
  return { datos: null, cargando: true, error: null, reintentar }
}
