import { FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import { SheetDescription, SheetTitle } from '@/components/ui/sheet'
import type { Documento } from '@/modelo'
import { VisorImagenesDelDocumento } from './VisorImagenesDelDocumento'

export type PestanaDeVista = 'datos' | 'imagen'

interface Props {
  /** Los documentos de la misma solicitud que la persona puede ver. */
  documentos: readonly Documento[]
  activo: Documento
  pestana: PestanaDeVista
  codigo: (d: Documento) => string
  puedeVerImagen: boolean
  alElegir: (id: string) => void
  alCambiarPestana: (p: PestanaDeVista) => void
  /** El detalle del documento, para la pestaña Datos. */
  children: ReactNode
}

/** Todos los documentos de la solicitud, con sus datos y su PDF. Solo lectura. */
export function VistaCompleta({ documentos, activo, pestana, codigo, puedeVerImagen, alElegir, alCambiarPestana, children }: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <nav aria-label="Documentos de la solicitud" className="max-h-40 shrink-0 overflow-y-auto border-b p-3 md:max-h-none md:w-56 md:border-r md:border-b-0">
        <p className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Documentos · {documentos.length}</p>
        <ul className="space-y-1">
          {documentos.map((d) => (
            <li key={d.id}>
              <button type="button" aria-current={d.id === activo.id} onClick={() => alElegir(d.id)} className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted ${d.id === activo.id ? 'bg-primary/10' : ''}`}>
                <FileText className={`mt-0.5 size-4 shrink-0 ${d.pdf ? 'text-primary' : 'text-muted-foreground/50'}`} aria-hidden />
                <span className="min-w-0">
                  <span className="block font-mono text-xs font-semibold">{codigo(d)}</span>
                  <span className="block text-[11px] text-muted-foreground">{d.pdf ? 'PDF cargado' : 'Sin PDF'}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div role="tablist" className="flex gap-4 border-b px-5 pt-3">
          {(['datos', 'imagen'] as const).map((p) => (
            <button key={p} type="button" role="tab" aria-selected={pestana === p} onClick={() => alCambiarPestana(p)} className={`border-b-2 pb-2 text-sm font-medium ${pestana === p ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}>
              {p === 'datos' ? 'Datos' : 'Imagen'}
            </button>
          ))}
        </div>
        {pestana === 'datos' ? (
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <SheetTitle className="mb-3 pr-8 text-base">{activo.titulo}</SheetTitle>
            <SheetDescription className="sr-only">Imagen del documento</SheetDescription>
            {puedeVerImagen ? <VisorImagenesDelDocumento key={activo.id} documento={activo} /> : <p className="text-sm text-muted-foreground">No tienes permiso para ver la imagen de este documento.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
