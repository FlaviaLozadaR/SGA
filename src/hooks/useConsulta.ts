import { useEffect, useState } from 'react'

export interface EstadoConsulta<T> {
  datos: T | null
  cargando: boolean
  error: unknown
}

/** Ejecuta una consulta al montar y cuando cambia `clave`; ignora respuestas ya obsoletas. */
export function useConsulta<T>(consultar: () => Promise<T>, clave: string): EstadoConsulta<T> {
  const [estado, setEstado] = useState<EstadoConsulta<T> & { clave: string | null }>({
    datos: null,
    cargando: true,
    error: null,
    clave: null,
  })

  useEffect(() => {
    let vigente = true
    consultar().then(
      (datos) => {
        if (vigente) setEstado({ datos, cargando: false, error: null, clave })
      },
      (error: unknown) => {
        if (vigente) setEstado({ datos: null, cargando: false, error, clave })
      },
    )
    return () => {
      vigente = false
    }
    // `consultar` suele ser una función nueva en cada render: manda `clave`.
  }, [clave])

  return estado.clave === clave ? estado : { datos: null, cargando: true, error: null }
}
