import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { normalizarTexto } from '@/lib/texto'

export interface DocumentoQuePasa {
  id: string
  codigo: string
  titulo: string
  /** Lo que le falta para poder pasar; si falta algo, no se puede marcar. */
  falta?: string
}

interface Props {
  documentos: readonly DocumentoQuePasa[]
  /** `null`: pasa toda la solicitud. */
  elegidos: string[] | null
  alCambiar: (elegidos: string[] | null) => void
  intentado: boolean
}

/** ¿Pasa toda la solicitud o solo algunos documentos? Con cientos de documentos, la lista tiene buscador y se desplaza. */
export function QueDocumentosPasan({ documentos, elegidos, alCambiar, intentado }: Props) {
  const [buscado, setBuscado] = useState('')
  const palabras = normalizarTexto(buscado).split(/\s+/).filter(Boolean)
  const visibles = documentos.filter((d) => palabras.every((p) => normalizarTexto(`${d.codigo} ${d.titulo}`).includes(p)))
  const marcables = visibles.filter((d) => !d.falta).map((d) => d.id)
  const marcados = new Set(elegidos ?? [])

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium">¿Qué documentos pasan?</legend>
      <Label className="flex items-center gap-2 font-normal">
        <input type="radio" name="que-pasa" checked={elegidos === null} onChange={() => alCambiar(null)} />
        Toda la solicitud ({documentos.length} documentos)
      </Label>
      <Label className="flex items-center gap-2 font-normal">
        <input type="radio" name="que-pasa" checked={elegidos !== null} onChange={() => alCambiar([])} />
        Solo algunos documentos
      </Label>
      {elegidos !== null && (
        <div className="overflow-hidden rounded-lg border">
          <div className="space-y-2 border-b bg-muted/40 p-2">
            <Input type="search" aria-label="Buscar documentos para pasar" placeholder="Buscar código o descripción…" className="h-9" value={buscado} onChange={(e) => setBuscado(e.target.value)} />
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {elegidos.length} de {documentos.length} marcados
              </span>
              <span className="flex gap-3 font-medium text-primary">
                <button type="button" onClick={() => alCambiar([...new Set([...elegidos, ...marcables])])}>
                  Marcar los visibles
                </button>
                <button type="button" onClick={() => alCambiar([])}>
                  Ninguno
                </button>
              </span>
            </div>
          </div>
          <ul className="max-h-48 divide-y overflow-y-auto" aria-label="Documentos de la solicitud">
            {visibles.map((d) => (
              <li key={d.id}>
                <label className={`flex items-start gap-2 px-3 py-2 text-xs ${d.falta ? 'opacity-60' : 'hover:bg-muted/40'}`}>
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={Boolean(d.falta)}
                    checked={marcados.has(d.id)}
                    onChange={(e) => alCambiar(e.target.checked ? [...elegidos, d.id] : elegidos.filter((x) => x !== d.id))}
                  />
                  <span className="min-w-0">
                    <span className="font-mono font-semibold text-primary">{d.codigo}</span> {d.titulo}
                    {d.falta && <span className="block text-destructive">{d.falta}</span>}
                  </span>
                </label>
              </li>
            ))}
            {visibles.length === 0 && <li className="p-3 text-xs text-muted-foreground">Ningún documento coincide.</li>}
          </ul>
        </div>
      )}
      {intentado && elegidos?.length === 0 && <p className="text-xs text-destructive">Marca al menos un documento.</p>}
    </fieldset>
  )
}
