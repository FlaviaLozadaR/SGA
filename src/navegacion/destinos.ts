import {
  ETIQUETAS_ESTADO_CAJA,
  ETIQUETAS_ESTADO_DOCUMENTO,
  ETIQUETAS_ESTADO_LIMPIEZA,
  ETIQUETAS_ESTADO_LOTE,
  ETIQUETAS_ESTADO_PRESTAMO,
  ETIQUETAS_ESTADO_SOLICITUD,
} from '@/lib/etiquetas'
import type { Usuario } from '@/modelo'
import { PANTALLAS } from './pantallas'

/** Una pantalla más los filtros con los que debe abrirse. Las listas viajan separadas por coma. */
export interface Destino {
  pantallaId: string
  /** Valores para los `:parametros` de la ruta. */
  parametros?: Record<string, string>
  filtros?: Record<string, string | readonly string[]>
}

export function rutaDe({ pantallaId, parametros = {}, filtros = {} }: Destino): string {
  const pantalla = PANTALLAS.find((p) => p.id === pantallaId)
  if (!pantalla) throw new Error(`Pantalla desconocida: ${pantallaId}`)
  const ruta = pantalla.ruta.replace(/:(\w+)/g, (_, nombre: string) => {
    const valor = parametros[nombre]
    if (!valor) throw new Error(`Falta el parámetro ${nombre} de ${pantallaId}`)
    return encodeURIComponent(valor)
  })
  const consulta = new URLSearchParams()
  for (const [nombre, valor] of Object.entries(filtros)) {
    consulta.set(nombre, typeof valor === 'string' ? valor : valor.join(','))
  }
  const texto = consulta.toString()
  return `${ruta}${texto ? `?${texto}` : ''}`
}

export interface FiltroDescrito {
  nombre: string
  valor: string
}

const NOMBRES_FILTRO: Record<string, string> = {
  q: 'Texto',
  estado: 'Estado',
  estadoLimpieza: 'Limpieza',
  responsable: 'Responsable',
  solicitante: 'Solicitante',
  propietario: 'Propietario',
  gestor: 'Gestor',
  proximosDias: 'Próximos días',
  solicitud: 'Solicitud',
  codigoBarras: 'Código de barras',
  caja: 'Caja',
  lote: 'Lote',
  vinculo: 'Vínculo',
  vista: 'Vista',
  seccion: 'Sección',
  numeroSeguimiento: 'Número de seguimiento',
  activo: 'Activo',
}

const VALORES: Record<string, string> = {
  ...ETIQUETAS_ESTADO_SOLICITUD,
  ...ETIQUETAS_ESTADO_DOCUMENTO,
  ...ETIQUETAS_ESTADO_CAJA,
  ...ETIQUETAS_ESTADO_LOTE,
  ...ETIQUETAS_ESTADO_LIMPIEZA,
  ...ETIQUETAS_ESTADO_PRESTAMO,
  abierto: 'Abierto',
  si: 'Sí',
  solicitudes: 'Solicitudes',
  prestamos: 'Préstamos',
  usuarios: 'Usuarios',
  tipos: 'Tipos documentales',
  auditoria: 'Auditoría',
  errores: 'Errores',
}

/** Traduce los parámetros de la URL a texto legible. Lo desconocido se muestra tal cual. */
export function describirFiltros(parametros: URLSearchParams, usuarios: readonly Usuario[]): FiltroDescrito[] {
  return [...parametros.entries()]
    .filter(([, valor]) => valor !== '')
    .map(([nombre, valor]) => ({
      nombre: NOMBRES_FILTRO[nombre] ?? nombre,
      valor: valor
        .split(',')
        .map((parte) => usuarios.find((u) => u.id === parte)?.nombre ?? VALORES[parte] ?? parte)
        .join(', '),
    }))
}
