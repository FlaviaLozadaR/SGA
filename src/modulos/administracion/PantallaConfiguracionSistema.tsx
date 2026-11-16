import { FileText, ListTree, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { SeccionCatalogosYCampos } from './SeccionCatalogosYCampos'
import { SeccionSeguridad } from './SeccionSeguridad'
import { SeccionTiposDocumentales } from './SeccionTiposDocumentales'

export type PestanaDeConfiguracion = 'seguridad' | 'catalogo' | 'tipos'

const PESTANAS: { id: PestanaDeConfiguracion; etiqueta: string; descripcion: string; icono: LucideIcon }[] = [
  { id: 'seguridad', etiqueta: 'Roles y usuarios', descripcion: 'Usuarios del sistema: estado, rol y gerencias. Solo el administrador puede cambiarlos.', icono: ShieldCheck },
  { id: 'catalogo', etiqueta: 'Catálogo de campos', descripcion: 'Catálogos y sus campos. Solo el administrador puede cambiarlos.', icono: ListTree },
  { id: 'tipos', etiqueta: 'Tipos documentales', descripcion: 'Tiempos de retención, gerencias y campos de cada tipo. Solo el administrador puede cambiarlos.', icono: FileText },
]

/**
 * «Configuración del sistema»: Seguridad, Catálogo de campos y Tipos documentales, juntos en una sola pantalla con pestañas. La
 * pestaña se guarda en la dirección (`?pestana=`), para volver a ella o enviarla. Las pantallas de antes (`/configuracion/seguridad`,
 * etc.) abren esta misma pantalla en su pestaña.
 */
export function PantallaConfiguracionSistema({ pestanaInicial = 'seguridad' }: { pestanaInicial?: PestanaDeConfiguracion }) {
  const [parametros, setParametros] = useSearchParams()
  const pedida = parametros.get('pestana')
  const pestana = PESTANAS.find((p) => p.id === pedida)?.id ?? pestanaInicial
  const actual = PESTANAS.find((p) => p.id === pestana)!

  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Configuración del sistema
        </h1>
        <p className="text-sm text-muted-foreground">Roles y usuarios, los campos que puede tener un documento y los tipos documentales, en un solo lugar.</p>
      </div>

      <div role="tablist" aria-label="Secciones de configuración" className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1">
        {PESTANAS.map(({ id, etiqueta, icono: Icono }) => (
          <button
            key={id}
            id={`pestana-${id}`}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            aria-controls="panel-configuracion"
            onClick={() => setParametros({ pestana: id }, { replace: true })}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Icono className="size-4" aria-hidden />
            {etiqueta}
          </button>
        ))}
      </div>

      <div id="panel-configuracion" role="tabpanel" aria-labelledby={`pestana-${pestana}`} className="space-y-4">
        <p className="text-sm text-muted-foreground">{actual.descripcion}</p>
        {pestana === 'seguridad' && <SeccionSeguridad />}
        {pestana === 'catalogo' && <SeccionCatalogosYCampos />}
        {pestana === 'tipos' && <SeccionTiposDocumentales />}
      </div>
    </div>
  )
}
