import { useCallback, useEffect, useState } from 'react'

export interface EstadoConsulta<T> {
  /** Al refrescar se conservan los datos anteriores, para que la pantalla no salte. */
  datos: T | null
  cargando: boolean
  error: unknown
  /** Vuelve a consultar. Sirve para reintentar tras un error y para refrescar tras un cambio. */
  reintentar: () => void
}

interface Resultado<T> {
  datos: T | null
  error: unknown
  clave: string
  intento: number
}

/** Ejecuta una consulta al montar y cuando cambia `clave`; ignora respuestas ya obsoletas. */
export function useConsulta<T>(consultar: () => Promise<T>, clave: string): EstadoConsulta<T> {
  const [intento, setIntento] = useState(0)
  const [resultado, setResultado] = useState<Resultado<T> | null>(null)
  const reintentar = useCallback(() => setIntento((actual) => actual + 1), [])

  useEffect(() => {
    let vigente = true
    consultar().then(
      (datos) => {
        if (vigente) setResultado({ datos, error: null, clave, intento })
      },
      (error: unknown) => {
        if (vigente) setResultado({ datos: null, error, clave, intento })
      },
    )
    return () => {
      vigente = false
    }
    // `consultar` suele ser una función nueva en cada render: mandan `clave` e `intento`.
  }, [clave, intento])

  if (resultado?.clave !== clave) return { datos: null, cargando: true, error: null, reintentar }
  if (resultado.intento !== intento) {
    // Tras un error se muestra la carga; tras datos válidos, los datos anteriores.
    return { datos: resultado.datos, cargando: true, error: null, reintentar }
  }
  return { datos: resultado.datos, cargando: false, error: resultado.error, reintentar }
}
