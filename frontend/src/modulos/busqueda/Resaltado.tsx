import { trozosResaltados } from './motorDeBusqueda'

/** El texto con las palabras buscadas resaltadas. No distingue tildes ni mayúsculas. */
export function Resaltado({ texto, palabras }: { texto: string; palabras: readonly string[] }) {
  return trozosResaltados(texto, palabras).map((t, i) =>
    t.coincide ? (
      <mark key={i} className="rounded-sm bg-amarillo/50 text-inherit">
        {t.texto}
      </mark>
    ) : (
      t.texto
    ),
  )
}
