import { Copy, Search } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Resaltado } from '@/components/comunes/Resaltado'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { normalizarTexto } from '@/lib/texto'
import type { TranscripcionDelPdf } from '@/modelo'

interface Props {
  transcripcion: TranscripcionDelPdf | undefined
  leyendo: boolean
  /** Por qué no se pudo leer. */
  motivo: string | null
  /** `null`: no se puede reintentar (el archivo no está en este computador). */
  alReintentar: (() => void) | null
}

/** El texto del PDF, al lado del documento: para buscar dentro y copiar. */
export function PanelDeTranscripcion({ transcripcion, leyendo, motivo, alReintentar }: Props) {
  const [buscado, setBuscado] = useState('')
  const palabras = normalizarTexto(buscado).split(/\s+/).filter(Boolean)
  const paginas = (transcripcion?.paginas ?? []).map((texto, i) => ({ numero: i + 1, texto }))
  const visibles = paginas.filter((p) => palabras.every((palabra) => normalizarTexto(p.texto).includes(palabra)))

  async function copiar() {
    try {
      await navigator.clipboard.writeText(paginas.map((p) => p.texto).join('\n\n'))
      toast.success('Texto copiado.')
    } catch {
      toast.error('No se pudo copiar. Selecciona el texto y cópialo a mano.')
    }
  }

  return (
    <aside className="flex h-[65vh] min-w-0 flex-col overflow-hidden rounded-md border bg-card" aria-label="Transcripción">
      <div className="space-y-2 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Transcripción</h3>
          {transcripcion && (
            <Button type="button" variant="ghost" size="xs" onClick={() => void copiar()}>
              <Copy aria-hidden />
              Copiar
            </Button>
          )}
        </div>
        {transcripcion && (
          <>
            <p className="text-xs text-muted-foreground">{transcripcion.origen === 'ocr' ? 'Leída con OCR: puede tener errores.' : 'Es el texto que trae el propio PDF.'}</p>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input aria-label="Buscar en la transcripción" placeholder="Buscar en el texto…" className="h-8 pl-8 text-xs" value={buscado} onChange={(e) => setBuscado(e.target.value)} />
            </div>
          </>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs leading-relaxed">
        {transcripcion ? (
          <>
            {visibles.length === 0 && <p className="text-muted-foreground">Ninguna página tiene «{buscado.trim()}».</p>}
            {visibles.map((p) => (
              <section key={p.numero} className="not-first:mt-4">
                <h4 className="mb-1 font-semibold text-muted-foreground">Página {p.numero}</h4>
                <p className="break-words whitespace-pre-wrap">{p.texto ? <Resaltado texto={p.texto} palabras={palabras} /> : <span className="text-muted-foreground">Sin texto.</span>}</p>
              </section>
            ))}
          </>
        ) : leyendo ? (
          <p role="status" className="text-muted-foreground">
            Leyendo el texto del documento… Un escaneo puede tardar varios segundos por página.
          </p>
        ) : (
          <div className="space-y-2">
            <p className="text-muted-foreground">{motivo ?? 'Todavía no se leyó el texto de este PDF.'}</p>
            {alReintentar && (
              <Button type="button" variant="outline" size="xs" onClick={alReintentar}>
                Leer el texto
              </Button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
