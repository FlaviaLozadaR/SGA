import { cn } from '@/lib/utils'
import type { CampoPropuesto, CodigoBarrasLeido, PaginaOcr } from '@/servicios'

interface Props {
  pagina: PaginaOcr
  /** Imagen a mostrar: la que devolvió el servicio o el archivo subido. */
  imagen: string | null
  campos: readonly CampoPropuesto[]
  codigoBarras: CodigoBarrasLeido | null
  campoActivo: string | null
}

const puntos = (poligono: number[][]) => poligono.map(([x, y]) => `${x},${y}`).join(' ')

/** La página con los campos resaltados encima, en la misma posición aunque venga girada. */
export function VisorPagina({ pagina, imagen, campos, codigoBarras, campoActivo }: Props) {
  if (!imagen) {
    return (
      <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
        Sin vista previa: esta lectura no tiene imagen de la página.
      </p>
    )
  }
  const delaPagina = campos.filter((campo) => campo.posicion?.pagina === pagina.numero)
  const codigo = codigoBarras?.posicion?.pagina === pagina.numero ? codigoBarras.posicion : null

  return (
    <div className="relative overflow-hidden rounded-md border">
      <img src={imagen} alt={`Página ${pagina.numero} del documento`} className="block w-full" />
      {/* Decorativo: los mismos datos están en la tabla de campos. */}
      <svg aria-hidden viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
        {codigo && (
          <polygon
            points={puntos(codigo.poligono)}
            data-resaltado="codigo-barras"
            className="fill-sky-500/15 stroke-sky-600"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {delaPagina.map((campo) => (
          <polygon
            key={campo.campo}
            points={puntos(campo.posicion!.poligono)}
            data-resaltado={campo.campo}
            className={cn(
              campo.requiereRevision ? 'fill-amber-400/25 stroke-amber-600' : 'fill-emerald-500/20 stroke-emerald-700',
              campoActivo === campo.campo && 'fill-primary/40 stroke-primary',
            )}
            strokeWidth={campoActivo === campo.campo ? 3 : 1.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  )
}
