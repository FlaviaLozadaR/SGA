import { trozosCoincidentes } from '@/lib/resaltar'

/** El texto tal cual, con lo que coincide con la búsqueda en un amarillo suave. */
export function Resaltado({ texto, palabras }: { texto: string; palabras: readonly string[] }) {
  if (palabras.length === 0) return <>{texto}</>
  // En un solo bloque: dentro de una etiqueta con separación (flex), la palabra no se parte.
  return (
    <span>
      {trozosCoincidentes(texto, palabras).map((t, i) =>
        t.coincide ? (
          <mark key={i} className="rounded-sm bg-yellow-100 text-inherit">
            {t.texto}
          </mark>
        ) : (
          t.texto
        ),
      )}
    </span>
  )
}
