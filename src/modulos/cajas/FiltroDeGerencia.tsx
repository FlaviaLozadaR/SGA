import { Building2 } from 'lucide-react'
import { SelectorFiltrable } from '@/components/comunes/SelectorFiltrable'
import { rutaGerencia } from '@/lib/gerencias'
import { useDatosComunes } from '@/sesion/datos-comunes'

/** El filtro que va al lado del buscador: todas las gerencias, con su propio buscador. */
export function FiltroDeGerencia({ valor, alCambiar }: { valor: string; alCambiar: (gerenciaId: string) => void }) {
  const { gerencias } = useDatosComunes()
  const todas = gerencias.map((g) => ({ id: g.id, ruta: rutaGerencia(g.id, gerencias) })).sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'))
  return (
    <div className="flex w-full items-center gap-2 sm:w-72">
      <Building2 className="size-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <SelectorFiltrable
          aria-label="Filtrar por gerencia"
          className="h-11 bg-background"
          opciones={todas.map((g) => g.ruta)}
          valor={todas.find((g) => g.id === valor)?.ruta ?? ''}
          alCambiar={(ruta) => alCambiar(todas.find((g) => g.ruta === ruta)?.id ?? '')}
          textoTodos="Todas las gerencias"
          placeholderBusqueda="Buscar gerencia…"
          textoSinResultados="No hay gerencias con esa sigla."
        />
      </div>
    </div>
  )
}
