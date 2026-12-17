import { Navigate, useSearchParams } from 'react-router-dom'

/** Las direcciones de antes de que «Configuración» se desplegara en el menú (`?pestana=…`): llevan a la opción de hoy. */
const RUTA_DE_LA_PESTANA: Record<string, string> = {
  seguridad: '/configuracion/seguridad',
  visualizacion: '/configuracion/seguridad',
  tipos: '/configuracion/tipos-documentales',
  gerencias: '/configuracion/gerencias',
}

export function PantallaConfiguracionSistema() {
  const [parametros] = useSearchParams()
  return <Navigate to={RUTA_DE_LA_PESTANA[parametros.get('pestana') ?? ''] ?? '/configuracion/seguridad'} replace />
}
