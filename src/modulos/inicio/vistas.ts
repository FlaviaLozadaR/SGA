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
  colaborador: {
    titulo: 'Mi trabajo',
    descripcion: 'Lo que tienes por hacer: solicitudes por asignar o registrar, documentos por digitalizar y lotes por aprobar.',
    tituloBandeja: 'Mis pendientes',
    bandejaVacia: 'No tienes pendientes: no hay solicitudes por atender ni documentos por corregir.',
    tituloActividad: 'Actividad reciente',
  },
  auxiliar: {
    titulo: 'Mi trabajo',
    descripcion: 'Lo que tienes por hacer: solicitudes por asignar o registrar, documentos por digitalizar y lotes por aprobar.',
    tituloBandeja: 'Mis pendientes',
    bandejaVacia: 'No tienes pendientes: no hay solicitudes por atender ni documentos por corregir.',
    tituloActividad: 'Actividad reciente',
  },
  usuario: {
    titulo: 'Mis solicitudes',
    descripcion: 'Pide documentos al archivo y sigue el estado de tus solicitudes.',
    tituloBandeja: 'Mis solicitudes',
    bandejaVacia: 'Todavía no has pedido documentos.',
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
