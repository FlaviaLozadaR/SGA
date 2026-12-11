import { Building2, Eye, FileText, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { SeccionEstructuraDeGerencias } from './SeccionEstructuraDeGerencias'
import { SeccionSeguridad } from './SeccionSeguridad'
import { SeccionTiposDocumentales } from './SeccionTiposDocumentales'
import { SeccionVisualizacion } from './SeccionVisualizacion'

export type PestanaDeConfiguracion = 'seguridad' | 'tipos' | 'gerencias' | 'visualizacion'

const PESTANAS: { id: PestanaDeConfiguracion; etiqueta: string; descripcion: string; icono: LucideIcon }[] = [
  { id: 'seguridad', etiqueta: 'Roles y usuarios', descripcion: 'Usuarios del sistema: estado, rol y gerencias. Solo el administrador puede cambiarlos.', icono: ShieldCheck },
  { id: 'tipos', etiqueta: 'Tipos documentales', descripcion: 'Tipos documentales, sus campos, gerencias y si se digitalizan. Solo el administrador puede cambiarlos.', icono: FileText },
  { id: 'gerencias', etiqueta: 'Estructura de Gerencias', descripcion: 'Las siglas propietarias de documentación. Solo el administrador puede agregarlas.', icono: Building2 },
  { id: 'visualizacion', etiqueta: 'Permisos de visualización', descripcion: 'El Usuario y el Gestor ven los documentos de su gerencia principal y de las adicionales que marques aquí, con sus subáreas. Administrador, Supervisor y Auxiliar ven todo.', icono: Eye },
]

/**
 * «Configuración del sistema»: Seguridad y Tipos documentales (el catálogo de campos se abre desde ahí), juntos en una sola pantalla con pestañas. La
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
        <p className="text-sm text-muted-foreground">Roles y usuarios, los tipos documentales con sus campos, la estructura de gerencias y los permisos de visualización, en un solo lugar.</p>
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
        {pestana === 'tipos' && <SeccionTiposDocumentales />}
        {pestana === 'gerencias' && <SeccionEstructuraDeGerencias />}
        {pestana === 'visualizacion' && <SeccionVisualizacion />}
      </div>
    </div>
  )
}
