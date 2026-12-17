import { Navigate } from 'react-router-dom'

/**
 * La dirección `/configuracion/permisos` ya no es una pantalla: las gerencias que cada persona puede consultar («Buscar Doc.») se
 * marcan al editar el usuario, en Roles y Usuarios.
 */
export const PantallaPermisos = () => <Navigate to="/configuracion/seguridad" replace />
