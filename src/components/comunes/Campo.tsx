import { useId, type ReactNode } from 'react'
import { Label } from '@/components/ui/label'

export interface PropsControl {
  id: string
  'aria-invalid'?: true
  'aria-describedby'?: string
}

interface Props {
  etiqueta: string
  obligatorio?: boolean
  ayuda?: string
  error?: string | undefined
  /** Recibe lo que el control necesita para quedar asociado a su etiqueta y su mensaje. */
  children: (control: PropsControl) => ReactNode
  /** En grupos, como casillas o botones de opción, la etiqueta no apunta a un solo control. */
  comoGrupo?: boolean
}

/** Etiqueta, ayuda y mensaje de error de un campo de formulario. */
export function Campo({ etiqueta, obligatorio = false, ayuda, error, children, comoGrupo = false }: Props) {
  const id = useId()
  const idAyuda = `${id}-ayuda`
  const idError = `${id}-error`
  const describe = [ayuda ? idAyuda : null, error ? idError : null].filter(Boolean).join(' ')
  const textoEtiqueta = (
    <>
      {etiqueta}
      {obligatorio && (
        <span className="ml-0.5 text-destructive" title="Obligatorio">
          *
        </span>
      )}
    </>
  )

  return (
    <div className="space-y-1.5">
      {comoGrupo ? (
        <p id={id} className="text-sm leading-none font-medium">
          {textoEtiqueta}
        </p>
      ) : (
        <Label htmlFor={id}>{textoEtiqueta}</Label>
      )}
      {children({
        id,
        ...(error ? { 'aria-invalid': true as const } : {}),
        ...(describe ? { 'aria-describedby': describe } : {}),
      })}
      {ayuda && (
        <p id={idAyuda} className="text-xs text-muted-foreground">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
