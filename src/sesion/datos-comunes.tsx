import { createContext, useContext, type ReactNode } from 'react'
import { MensajeError } from '@/components/comunes/MensajeError'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { servicios, type Catalogos } from '@/servicios'

const ContextoDatosComunes = createContext<Catalogos | null>(null)
const ContextoRecarga = createContext<() => void>(() => {})

/** Carga una vez los catálogos que usan casi todas las pantallas. */
export function DatosComunesProvider({ children }: { children: ReactNode }) {
  const { datos, error, reintentar } = useConsulta(() => servicios.obtenerCatalogos(), 'catalogos')

  if (error) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <MensajeError error={error} />
      </div>
    )
  }
  if (!datos) {
    return (
      <div className="flex min-h-svh" role="status" aria-label="Cargando">
        <Skeleton className="hidden w-64 rounded-none lg:block" />
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    )
  }
  return (
    <ContextoRecarga.Provider value={reintentar}>
      <ContextoDatosComunes.Provider value={datos}>{children}</ContextoDatosComunes.Provider>
    </ContextoRecarga.Provider>
  )
}

export function useDatosComunes(): Catalogos {
  const contexto = useContext(ContextoDatosComunes)
  if (!contexto) throw new Error('useDatosComunes debe usarse dentro de DatosComunesProvider')
  return contexto
}

/** Vuelve a cargar los catálogos comunes. Se usa tras cambiar usuarios, para que el selector de perfil los vea al instante. */
export function useRecargarDatosComunes(): () => void {
  return useContext(ContextoRecarga)
}
