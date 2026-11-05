import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { EstadoConsulta } from '@/hooks/useConsulta'
import { MensajeError } from './MensajeError'

interface PropsEstado<T> {
  consulta: EstadoConsulta<T>
  /** Lo que se ve mientras carga, con la forma aproximada del contenido. */
  esqueleto: ReactNode
  esVacio?: (datos: T) => boolean
  mensajeVacio?: string
  children: (datos: T) => ReactNode
}

/** Resuelve los estados de carga, error y vacío de un bloque de datos. */
export function EstadoBloque<T>({ consulta, esqueleto, esVacio, mensajeVacio, children }: PropsEstado<T>) {
  if (consulta.error) {
    return (
      <MensajeError error={consulta.error}>
        <Button variant="outline" size="sm" onClick={consulta.reintentar}>
          Reintentar
        </Button>
      </MensajeError>
    )
  }
  if (consulta.cargando || consulta.datos === null) {
    return (
      <div role="status" aria-label="Cargando">
        {esqueleto}
      </div>
    )
  }
  if (esVacio?.(consulta.datos)) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{mensajeVacio}</p>
  }
  return <>{children(consulta.datos)}</>
}

interface PropsBloque {
  titulo: string
  children: ReactNode
  className?: string
}

export function TarjetaBloque({ titulo, children, className }: PropsBloque) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">{titulo}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
