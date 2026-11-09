import { diferenciaDias, sumarDias } from '@/lib/fechas'
import type { Lote } from '@/modelo'
import * as p from './pendientes'
import type { Contador, ContextoInicio } from './tipos'

/** Promedio de días entre recibir y aprobar; `null` si no hay lotes aprobados. */
export function diasPromedioAprobacion(lotes: readonly Lote[]): number | null {
  const dias = lotes.flatMap((lote) =>
    lote.fechaAprobado ? [diferenciaDias(lote.fechaRecibido, lote.fechaAprobado)] : [],
  )
  if (dias.length === 0) return null
  return dias.reduce((suma, valor) => suma + valor, 0) / dias.length
}

/** ¿La fecha cae entre `dias` atrás y hoy? */
function esReciente(fecha: string, hoy: string, dias: number): boolean {
  const dia = fecha.slice(0, 10)
  return dia >= sumarDias(hoy, -dias) && dia <= hoy
}

export async function cargarContadores(ctx: ContextoInicio): Promise<Contador[]> {
  switch (ctx.rol) {
    case 'archivo_central':
      return contadoresArchivoCentral(ctx)
    case 'produccion':
      return contadoresProduccion(ctx)
    case 'digitalizacion':
      return contadoresDigitalizacion(ctx)
    case 'calidad':
      return contadoresCalidad(ctx)
    case 'usuario_final':
      return contadoresUsuarioFinal(ctx)
    case 'administrador':
      return contadoresAdministrador(ctx)
  }
}

async function contadoresArchivoCentral(ctx: ContextoInicio): Promise<Contador[]> {
  const [solicitudes, prestamos, pasos, cajas] = await Promise.all([
    p.solicitudesPorAsignar(ctx),
    p.prestamosCancelados(ctx),
    p.pasosDeProceso(ctx),
    p.cajasPorAprobar(ctx),
  ])
  const dias = ctx.configuracion.ventanaRetencionDias
  return [
    {
      id: 'solicitudes-por-asignar',
      etiqueta: 'Solicitudes por asignar',
      valor: solicitudes.length,
      ayuda: 'Enviadas o recibidas, sin responsable',
      destino: { pantallaId: 'solicitudes', filtros: { estado: p.ESTADOS_SOLICITUD_POR_ASIGNAR } },
    },
    {
      id: 'prestamos-cancelados',
      etiqueta: 'Préstamos cancelados',
      valor: prestamos.length,
      ayuda: 'Por procesar en Archivo',
      destino: { pantallaId: 'prestamos', filtros: { estado: 'cancelado' } },
    },
    {
      id: 'documentos-por-pasar',
      etiqueta: 'Próximos a pasar de proceso',
      valor: pasos.length,
      ayuda: `De AI a AC o a custodia, en ${dias} días o vencidos`,
      destino: { pantallaId: 'retencion', filtros: { proximosDias: String(dias) } },
    },
    {
      id: 'cajas-por-aprobar',
      etiqueta: 'Cajas por aprobar',
      valor: cajas.length,
      ayuda: 'Con su lote en calidad',
      destino: { pantallaId: 'estado-cajas', filtros: { estado: 'en_calidad' } },
    },
  ]
}

async function contadoresProduccion(ctx: ContextoInicio): Promise<Contador[]> {
  const [solicitudes, documentos, cajas] = await Promise.all([
    p.misSolicitudesAsignadas(ctx),
    p.misDocumentosPorCorregir(ctx),
    p.misCajasEnTrabajo(ctx),
  ])
  const responsable = ctx.usuario.id
  return [
    {
      id: 'mis-solicitudes',
      etiqueta: 'Mis solicitudes asignadas',
      valor: solicitudes.length,
      ayuda: 'Asignadas o en proceso',
      destino: { pantallaId: 'mis-solicitudes', filtros: { estado: p.ESTADOS_SOLICITUD_ACTIVA_PRODUCCION } },
    },
    {
      id: 'documentos-por-corregir',
      etiqueta: 'Documentos por corregir',
      valor: documentos.length,
      ayuda: 'En borrador u observados por datos',
      destino: {
        pantallaId: 'busqueda-operativa',
        filtros: { gestor: responsable, estado: p.ESTADOS_PRODUCCION_POR_CORREGIR },
      },
    },
    {
      id: 'mis-cajas',
      etiqueta: 'Cajas que trabajo',
      valor: cajas.length,
      ayuda: 'Abiertas o en el flujo',
      destino: { pantallaId: 'cajas', filtros: { responsable, estado: p.ESTADOS_CAJA_EN_TRABAJO } },
    },
  ]
}

async function contadoresDigitalizacion(ctx: ContextoInicio): Promise<Contador[]> {
  const [cola, lotes, paginas] = await Promise.all([
    p.colaDigitalizacion(ctx),
    p.lotesEnCalidad(ctx),
    p.paginasDudosas(ctx),
  ])
  return [
    {
      id: 'cola',
      etiqueta: 'Cola de digitalización',
      valor: cola.length,
      ayuda: 'Por digitalizar, en curso u observados por imagen',
      destino: { pantallaId: 'cola-digitalizacion', filtros: { estado: p.ESTADOS_COLA_DIGITALIZACION } },
    },
    {
      id: 'lotes-enviados',
      etiqueta: 'Lotes enviados a calidad',
      valor: lotes.length,
      ayuda: 'Esperando la aprobación',
      destino: { pantallaId: 'subida', filtros: { estado: 'en_calidad' } },
    },
    {
      id: 'paginas-dudosas',
      etiqueta: 'Páginas dudosas',
      valor: paginas.length,
      ayuda: 'Pendientes de revisar',
      destino: { pantallaId: 'limpieza', filtros: { estadoLimpieza: 'dudosa' } },
    },
  ]
}

async function contadoresCalidad(ctx: ContextoInicio): Promise<Contador[]> {
  const [lotes, documentos, aprobados, porRevisar] = await Promise.all([
    p.lotesEnCalidad(ctx),
    p.documentosObservados(ctx),
    p.lotesAprobados(ctx),
    p.documentosPorRevisar(ctx),
  ])
  return [
    {
      id: 'documentos-por-revisar',
      etiqueta: 'Documentos por revisar',
      valor: porRevisar.length,
      ayuda: 'Una sola decisión por documento',
      destino: { pantallaId: 'calidad', filtros: { estado: 'en_calidad' } },
    },
    {
      id: 'lotes-pendientes',
      etiqueta: 'Lotes pendientes de aprobar',
      valor: lotes.length,
      ayuda: 'Una sola aprobación por lote',
      destino: { pantallaId: 'calidad', filtros: { estado: 'en_calidad' } },
    },
    {
      id: 'documentos-observados',
      etiqueta: 'Documentos con observaciones',
      valor: documentos.length,
      ayuda: 'Devueltos por datos o por imagen',
      destino: { pantallaId: 'calidad', filtros: { estado: p.ESTADOS_DOCUMENTO_OBSERVADO } },
    },
    {
      id: 'dias-promedio',
      etiqueta: 'Días entre recibir y aprobar',
      valor: diasPromedioAprobacion(aprobados),
      formato: 'dias',
      ayuda: `Promedio de ${aprobados.length} lotes aprobados`,
      destino: { pantallaId: 'panel', filtros: { estado: 'aprobado' } },
    },
  ]
}

async function contadoresUsuarioFinal(ctx: ContextoInicio): Promise<Contador[]> {
  const [solicitudes, prestamos, vinculos] = await Promise.all([
    p.misSolicitudesEnCurso(ctx),
    p.misPrestamosActivos(ctx),
    p.misVinculos(ctx),
  ])
  const solicitante = ctx.usuario.id
  return [
    {
      id: 'mis-solicitudes',
      etiqueta: 'Mis solicitudes',
      valor: solicitudes.length,
      ayuda: 'En curso',
      destino: { pantallaId: 'mis-solicitudes', filtros: { estado: p.ESTADOS_SOLICITUD_EN_CURSO } },
    },
    {
      id: 'mis-prestamos',
      etiqueta: 'Mis préstamos',
      valor: prestamos.length,
      ayuda: 'Por enviar, en proceso o en mi poder',
      destino: {
        pantallaId: 'prestamos',
        filtros: { vista: 'prestamos', solicitante, estado: p.ESTADOS_PRESTAMO_ACTIVO },
      },
    },
    {
      id: 'mis-vinculos',
      etiqueta: 'Mis vínculos',
      valor: vinculos.length,
      ayuda: 'Carpetas virtuales',
      destino: { pantallaId: 'vinculos', filtros: { propietario: solicitante } },
    },
  ]
}

async function contadoresAdministrador(ctx: ContextoInicio): Promise<Contador[]> {
  const [usuarios, tipos, eventos, errores] = await Promise.all([
    p.usuariosActivos(ctx),
    p.tiposDocumentales(ctx),
    p.eventosAuditoria(ctx),
    p.errores(ctx),
  ])
  const { fechaReferencia: hoy, ventanaActividadDias: dias } = ctx.configuracion
  return [
    {
      id: 'usuarios-activos',
      etiqueta: 'Usuarios activos',
      valor: usuarios.length,
      ayuda: `De ${ctx.usuarios.length} registrados`,
      destino: { pantallaId: 'administracion', filtros: { seccion: 'usuarios', activo: 'si' } },
    },
    {
      id: 'tipos-documentales',
      etiqueta: 'Tipos documentales',
      valor: tipos.length,
      ayuda: 'Configurados en el sistema',
      destino: { pantallaId: 'administracion', filtros: { seccion: 'tipos' } },
    },
    {
      id: 'actividad-reciente',
      etiqueta: 'Actividad de auditoría',
      valor: eventos.filter((evento) => esReciente(evento.fecha, hoy, dias)).length,
      ayuda: `Eventos de los últimos ${dias} días`,
      destino: { pantallaId: 'administracion', filtros: { seccion: 'auditoria' } },
    },
    {
      id: 'errores-recientes',
      etiqueta: 'Errores recientes',
      valor: errores.filter((error) => esReciente(error.fecha, hoy, dias)).length,
      ayuda: `De los últimos ${dias} días`,
      destino: { pantallaId: 'administracion', filtros: { seccion: 'errores' } },
    },
  ]
}
