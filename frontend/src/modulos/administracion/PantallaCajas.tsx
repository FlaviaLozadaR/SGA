import { ChevronRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ArchivoIntermedioPorCaja } from '../cajas/ArchivoIntermedioPorCaja'
import { CajasEnArchivoExterno, CajasEnArchivoIntermedio } from '../cajas/CajasEnArchivoExterno'
import { FiltroDeGerencia } from '../cajas/FiltroDeGerencia'
import { OrganizarArchivoIntermedio } from '../cajas/OrganizarArchivoIntermedio'

const PESTANAS = [
  { id: 'cajas', titulo: 'Cajas' },
  { id: 'intermedio', titulo: 'Archivo Intermedio' },
  { id: 'externo', titulo: 'Archivo Final' },
] as const

/** «Cajas»: administrarlas, organizarlas (mover documentos y enviar a Archivo Final) y consultar las que ya están allá. */
export function PantallaCajas() {
  const [parametros, setParametros] = useSearchParams()
  const pestana = PESTANAS.find((p) => p.id === parametros.get('pestana'))?.id ?? 'cajas'

  return (
    <div className="space-y-5">
      <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        Cajas
      </h1>
      <div role="tablist" aria-label="Secciones de Cajas" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 text-sm sm:w-fit">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setParametros(p.id === 'cajas' ? {} : { pestana: p.id }, { replace: true })}
            className={`rounded-md px-4 py-1.5 font-medium ${pestana === p.id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-background hover:text-foreground'}`}
          >
            {p.titulo}
          </button>
        ))}
      </div>
      {pestana === 'intermedio' ? <CajasEnArchivoIntermedio /> : pestana === 'externo' ? <CajasEnArchivoExterno /> : <TodasLasCajas />}
    </div>
  )
}

/** Todas las cajas en una sola pantalla: crearlas, ver lo que tienen, moverlo, enviarlo a Archivo Final y eliminar las vacías. */
function TodasLasCajas() {
  const [texto, setTexto] = useState('')
  const [gerenciaId, setGerenciaId] = useState('')
  // Lo que se marcó en Operaciones llega para organizarlo directamente.
  const lugar = useLocation()
  const navegar = useNavigate()
  const llegada = lugar.state as { marcados?: string[] } | null
  const [traidos, setTraidos] = useState<readonly string[]>(() => llegada?.marcados ?? [])
  // Vale para esta visita: se borra de la navegación para que no reaparezca al recargar o al volver.
  useEffect(() => {
    if (llegada?.marcados?.length) navegar({ pathname: lugar.pathname, search: lugar.search }, { replace: true, state: null })
  }, [llegada, lugar.pathname, lugar.search, navegar])
  if (traidos.length > 0) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => setTraidos([])}>
          <ChevronRight className="rotate-180" aria-hidden />
          Ver todas las cajas
        </Button>
        <OrganizarArchivoIntermedio traidos={traidos} />
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Buscar cajas" placeholder="Buscar por caja, ubicación, gerencia, documento o solicitud…" className="h-11 pl-9" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <FiltroDeGerencia valor={gerenciaId} alCambiar={setGerenciaId} />
      </div>
      <ArchivoIntermedioPorCaja texto={texto} gerenciaElegida={gerenciaId} alCambiar={() => {}} />
    </div>
  )
}
