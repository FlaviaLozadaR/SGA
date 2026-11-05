import type { Rol } from '@/modelo'
import type { Destino } from '@/navegacion/destinos'

export interface VistaInicio {
  titulo: string
  descripcion: string
  accionPrincipal?: { etiqueta: string; destino: Destino }
  tituloBandeja: string
  /** Qué significa que la bandeja esté vacía para este rol. */
  bandejaVacia: string
  tituloActividad: string
}

export const VISTAS: Record<Rol, VistaInicio> = {
  archivo_central: {
    titulo: 'Recepción y archivo',
    descripcion: 'Lo que llega, lo que espera un responsable y lo que debe cambiar de proceso.',
    accionPrincipal: { etiqueta: 'Nueva solicitud', destino: { pantallaId: 'nueva-solicitud' } },
    tituloBandeja: 'Pendientes de Archivo Central',
    bandejaVacia: 'No hay solicitudes por asignar, préstamos cancelados, cambios de proceso ni cajas por aprobar.',
    tituloActividad: 'Actividad de Archivo Central',
  },
  produccion: {
    titulo: 'Mi trabajo de registro',
    descripcion: 'Tus solicitudes, los documentos que debes corregir y las cajas que trabajas.',
    tituloBandeja: 'Mis pendientes',
    bandejaVacia: 'No tienes solicitudes asignadas, documentos por corregir ni cajas en trabajo.',
    tituloActividad: 'Actividad de Producción',
  },
  digitalizacion: {
    titulo: 'Digitalización',
    descripcion: 'Lo que falta escanear, las páginas por revisar y los lotes que esperan a Calidad.',
    tituloBandeja: 'Cola de trabajo',
    bandejaVacia: 'La cola está vacía: no hay documentos por digitalizar ni lotes con errores.',
    tituloActividad: 'Actividad de Digitalización',
  },
  calidad: {
    titulo: 'Control de calidad',
    descripcion: 'Los lotes por aprobar y los documentos devueltos con observaciones.',
    tituloBandeja: 'Por revisar',
    bandejaVacia: 'No hay lotes pendientes de aprobar ni documentos con observaciones.',
    tituloActividad: 'Actividad de Calidad',
  },
  usuario_final: {
    titulo: 'Buscar documentos',
    descripcion: 'Escribe un nombre, un número de pedido o una descripción.',
    tituloBandeja: 'Mis solicitudes y préstamos',
    bandejaVacia: 'No tienes solicitudes en curso ni préstamos activos.',
    tituloActividad: 'Mi actividad',
  },
  administrador: {
    titulo: 'Administración',
    descripcion: 'Estado del sistema: usuarios, configuración, auditoría y errores.',
    tituloBandeja: 'Errores abiertos',
    bandejaVacia: 'No hay errores abiertos.',
    tituloActividad: 'Actividad reciente de auditoría',
  },
}
