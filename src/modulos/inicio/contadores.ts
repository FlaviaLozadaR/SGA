import { diferenciaDias, sumarDias } from '@/lib/fechas'
import type { Lote } from '@/modelo'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'
import { listarTodo } from '@/servicios'
import { archivadosDelMes, resumir, textosDelFlujo } from './etapas'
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
  if (ctx.rol === 'administrador') return contadoresAdministrador(ctx)
  if (ctx.rol === 'usuario') return contadoresDeUsuario(ctx)
  return contadoresDelFlujo(ctx)
}

/**
 * Cuatro números para quien pide documentos: sus entregas activas, lo que está en digitalización, lo que ya espera en Archivo y
 * los documentos archivados de su gerencia.
 */
async function contadoresDeUsuario(ctx: ContextoInicio): Promise<Contador[]> {
  const [propias, gerencias, documentos, ficha] = await Promise.all([
    listarTodo(ctx.servicios.solicitudes, { filtros: { solicitanteId: ctx.usuario.id } }),
    listarTodo(ctx.servicios.gerencias),
    listarTodo(ctx.servicios.documentos),
    ctx.servicios.usuariosAdministrados.obtener(ctx.usuario.id).catch(() => null),
  ])
  const en = (estados: readonly string[]) => propias.filter((s) => estados.includes(s.estado))
  const activas = en(['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion'])
  const enEscaneo = en(['en_digitalizacion'])
  const gerenciaId = ficha?.gerenciaPrincipalId ?? null
  const deLaGerencia = gerenciaId ? idsConSubareas(gerenciaId, gerencias) : new Set<string>()
  const archivados = documentos.filter((d) => d.estado === 'publicado' && deLaGerencia.has(d.gerenciaId)).length
  return [
    {
      id: 'mis-activas',
      etiqueta: 'Mis entregas activas',
      valor: activas.length,
      ayuda: `${activas.filter((s) => s.formato !== 'digital').length} físicas · ${activas.filter((s) => s.formato === 'digital').length} digitales`,
      destino: { pantallaId: 'entrega-documental', filtros: { estado: ['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion'] } },
    },
    {
      id: 'mis-en-digitalizacion',
      etiqueta: 'En digitalización',
      valor: enEscaneo.length,
      ayuda: enEscaneo[0] ? `${enEscaneo[0].codigoGenerico} en escaneo` : 'Ninguna en escaneo',
      destino: { pantallaId: 'entrega-documental', filtros: { estado: 'en_digitalizacion' } },
    },
    {
      id: 'mis-archivados',
      etiqueta: 'Documentos archivados',
      valor: archivados,
      ayuda: gerenciaId ? `Gerencia ${rutaGerencia(gerenciaId, gerencias)}` : 'Sin gerencia asignada',
      destino: { pantallaId: 'busqueda', filtros: { estado: 'publicado' } },
    },
    {
      id: 'mis-enviadas',
      etiqueta: 'Esperan a Archivo',
      valor: en(['enviada', 'recibida']).length,
      ayuda: 'Enviadas, aún sin responsable',
      destino: { pantallaId: 'entrega-documental', filtros: { estado: ['enviada', 'recibida'] } },
    },
  ]
}

/** Los cuatro números del flujo que se ven en el Inicio: una mirada a cómo van las solicitudes en cada etapa. */
async function contadoresDelFlujo(ctx: ContextoInicio): Promise<Contador[]> {
  const [solicitudes, documentos, lotes] = await Promise.all([
    listarTodo(ctx.servicios.solicitudes),
    listarTodo(ctx.servicios.documentos),
    listarTodo(ctx.servicios.lotes),
  ])
  const resumen = resumir(solicitudes, documentos)
  const archivados = archivadosDelMes(lotes, documentos, ctx.configuracion.fechaReferencia)
  const textos = textosDelFlujo(resumen, archivados)
  return [
    {
      id: 'en-ingreso',
      etiqueta: 'Solicitudes en ingreso',
      valor: resumen.porEtapa.ingreso,
      ayuda: textos.ingreso,
      destino: { pantallaId: 'solicitudes', filtros: { estado: p.ESTADOS_SOLICITUD_POR_ASIGNAR } },
    },
    {
      id: 'en-proceso-y-control',
      etiqueta: 'En proceso y control',
      valor: resumen.porEtapa.procesamiento + resumen.porEtapa.calidad,
      ayuda: textos.procesoYControl,
      destino: { pantallaId: 'solicitudes', filtros: { estado: p.ESTADOS_SOLICITUD_ACTIVA_PRODUCCION } },
    },
    {
      id: 'en-digitalizacion',
      etiqueta: 'En digitalización',
      valor: resumen.porEtapa.digitalizacion,
      ayuda: textos.digitalizacion,
      destino: { pantallaId: 'solicitudes', filtros: { estado: 'en_digitalizacion' } },
    },
    {
      id: 'archivados-este-mes',
      etiqueta: 'Archivados este mes',
      valor: archivados.total,
      ayuda: textos.archivados,
      destino: { pantallaId: 'busqueda', filtros: { estado: 'publicado' } },
    },
  ]
}

/** Cinco números, uno por etapa del flujo: lo asignado a mí, lo que debo corregir, mis cajas, la cola de escaneo y los lotes por aprobar. */
export async function cargarContadoresDeTrabajo(ctx: ContextoInicio): Promise<Contador[]> {
  const [produccion, digitalizacion, calidad] = await Promise.all([
    contadoresProduccion(ctx),
    contadoresDigitalizacion(ctx),
    contadoresCalidad(ctx),
  ])
  const elegir = (lista: Contador[], id: string) => lista.filter((c) => c.id === id)
  return [
    ...elegir(produccion, 'mis-solicitudes'),
    ...elegir(produccion, 'documentos-por-corregir'),
    ...elegir(produccion, 'mis-cajas'),
    ...elegir(digitalizacion, 'cola'),
    ...elegir(calidad, 'lotes-pendientes'),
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
      destino: { pantallaId: 'solicitudes', filtros: { responsable: ctx.usuario.id, estado: p.ESTADOS_SOLICITUD_ACTIVA_PRODUCCION } },
    },
    {
      id: 'documentos-por-corregir',
      etiqueta: 'Documentos por corregir',
      valor: documentos.length,
      ayuda: 'En borrador u observados por datos',
      destino: {
        pantallaId: 'busqueda',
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
      destino: { pantallaId: 'calidad' },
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
      destino: { pantallaId: 'tipos-documentales' },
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
