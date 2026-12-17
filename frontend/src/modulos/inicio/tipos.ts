import type { Destino } from '@/navegacion/destinos'
import type { ConfiguracionEjemplo, Rol, Usuario } from '@/modelo'
import type { Servicios } from '@/servicios'

/** Lo que necesita cualquier cálculo del inicio. Se recibe por parámetro para poder probarlo. */
export interface ContextoInicio {
  servicios: Servicios
  usuario: Usuario
  rol: Rol
  usuarios: readonly Usuario[]
  configuracion: ConfiguracionEjemplo
}

export interface Contador {
  id: string
  etiqueta: string
  /** `null` cuando no hay datos para calcularlo. */
  valor: number | null
  /** Unidad o decimales, cuando no es un conteo simple. */
  formato?: 'dias'
  ayuda: string
  destino: Destino
}

export type TonoEstado = 'neutro' | 'info' | 'atencion' | 'exito' | 'error'

export interface EstadoItem {
  etiqueta: string
  tono: TonoEstado
}

export interface ItemBandeja {
  id: string
  tipo: string
  referencia: string
  detalle: string
  estado: EstadoItem
  /** Fecha del pendiente en ISO. */
  fecha: string
  /** La fecha es la de la devolución del documento, no la de su registro. */
  devuelto?: boolean
  /** Solo en las filas de solicitud de Producción: cuántos documentos suyos hay que corregir en ella. */
  porCorregir?: { borradores: number; devueltos: number }
  destino: Destino
}

export interface EventoActividad {
  id: string
  accion: string
  referencia: string | null
  usuario: string
  fecha: string
}

export interface PuntoSemana {
  /** Lunes de la semana, en ISO. */
  semana: string
  valor: number
}

export interface SerieSemanal {
  titulo: string
  /** Qué se está contando, para etiquetas y tabla. */
  medida: string
  puntos: PuntoSemana[]
}
