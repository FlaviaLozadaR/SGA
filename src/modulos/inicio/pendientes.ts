import { calcularPasosDeProceso } from '@/lib/retencion'
import { listarTodo } from '@/servicios'
import type { ContextoInicio } from './tipos'

/**
 * Definición única de cada conjunto de pendientes. Contadores y bandeja salen de
 * aquí, de modo que un contador nunca puede contradecir a su bandeja.
 */

export const ESTADOS_COLA_DIGITALIZACION = ['por_digitalizar', 'en_digitalizacion', 'observado_imagen'] as const
export const ESTADOS_PRODUCCION_POR_CORREGIR = ['borrador', 'observado_datos'] as const
export const ESTADOS_DOCUMENTO_OBSERVADO = ['observado_datos', 'observado_imagen'] as const
export const ESTADOS_SOLICITUD_ACTIVA_PRODUCCION = ['asignada', 'en_proceso'] as const
export const ESTADOS_SOLICITUD_POR_ASIGNAR = ['enviada', 'recibida'] as const
export const ESTADOS_SOLICITUD_EN_CURSO = ['enviada', 'recibida', 'asignada', 'en_proceso'] as const
export const ESTADOS_PRESTAMO_ACTIVO = ['por_enviar', 'en_proceso', 'en_mi_poder'] as const
export const ESTADOS_CAJA_EN_TRABAJO = ['abierta', 'en_digitalizacion', 'en_calidad'] as const

// ---------- Archivo Central ----------

export const solicitudesPorAsignar = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.solicitudes, { filtros: { estado: ESTADOS_SOLICITUD_POR_ASIGNAR } })

export const prestamosCancelados = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.prestamos, { filtros: { estado: 'cancelado' } })

/** En el flujo nuevo no hay aprobación aparte de caja: son las cajas con su lote en calidad. */
export const cajasPorAprobar = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.cajas, { filtros: { estado: 'en_calidad' } })

export async function pasosDeProceso({ servicios, configuracion }: ContextoInicio) {
  const [documentos, cajas, retencion] = await Promise.all([
    listarTodo(servicios.documentos, { filtros: { estado: 'publicado' } }),
    listarTodo(servicios.cajas),
    listarTodo(servicios.retencion),
  ])
  return calcularPasosDeProceso({
    documentos,
    cajas,
    retencion,
    hoy: configuracion.fechaReferencia,
    ventanaDias: configuracion.ventanaRetencionDias,
  })
}

// ---------- Producción ----------

export const misSolicitudesAsignadas = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.solicitudes, {
    filtros: { responsableId: usuario.id, estado: ESTADOS_SOLICITUD_ACTIVA_PRODUCCION },
  })

/** Los errores de imagen vuelven a Digitalización, no a Producción. */
export const misDocumentosPorCorregir = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.documentos, {
    filtros: { gestorId: usuario.id, estado: ESTADOS_PRODUCCION_POR_CORREGIR },
  })

export const misCajasEnTrabajo = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.cajas, { filtros: { responsableId: usuario.id, estado: ESTADOS_CAJA_EN_TRABAJO } })

// ---------- Digitalización ----------

export const colaDigitalizacion = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.documentos, { filtros: { estado: ESTADOS_COLA_DIGITALIZACION } })

export const lotesEnCalidad = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.lotes, { filtros: { estado: 'en_calidad' } })

export const lotesEnRojo = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.lotes, { filtros: { resultado: 'rojo', estado: 'en_digitalizacion' } })

/** Las páginas eliminadas ya no son parte del documento: no hay nada que revisar en ellas. */
export const paginasDudosas = async ({ servicios }: ContextoInicio) =>
  (await listarTodo(servicios.paginas, { filtros: { estadoLimpieza: 'dudosa' } })).filter((pagina) => !pagina.eliminada)

// ---------- Control de calidad ----------

/** Documentos que esperan la decisión de Calidad (la cola de la parte 7). */
export const documentosPorRevisar = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.documentos, { filtros: { estado: 'en_calidad' } })

export const documentosObservados = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.documentos, { filtros: { estado: ESTADOS_DOCUMENTO_OBSERVADO } })

export const lotesAprobados = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.lotes, { filtros: { estado: 'aprobado' } })

// ---------- Usuario final ----------

export const misSolicitudesEnCurso = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.solicitudes, {
    filtros: { solicitanteId: usuario.id, estado: ESTADOS_SOLICITUD_EN_CURSO },
  })

export const misPrestamosActivos = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.prestamos, { filtros: { solicitanteId: usuario.id, estado: ESTADOS_PRESTAMO_ACTIVO } })

export const misVinculos = ({ servicios, usuario }: ContextoInicio) =>
  listarTodo(servicios.vinculos, {
    filtros: { propietarioId: usuario.id },
    orden: { campo: 'fechaActualizacion', direccion: 'desc' },
  })

// ---------- Administrador ----------

export const usuariosActivos = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.usuarios, { filtros: { activo: true } })

export const tiposDocumentales = ({ servicios }: ContextoInicio) => listarTodo(servicios.tiposDocumentales)

export const erroresAbiertos = ({ servicios }: ContextoInicio) =>
  listarTodo(servicios.errores, { filtros: { estado: 'abierto' } })

export const errores = ({ servicios }: ContextoInicio) => listarTodo(servicios.errores)

export const eventosAuditoria = ({ servicios }: ContextoInicio) => listarTodo(servicios.historial)
