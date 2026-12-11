import { diferenciaDias } from '@/lib/fechas'
import type { Lote } from '@/modelo'
import { rutaGerencia } from '@/lib/gerencias'
import { listarTodo } from '@/servicios'
import { cargarVistaDeLaGerencia, type VistaDeLaGerencia } from './gerenciaDelGestor'
import { gerenciasAdicionales, gerenciasVisibles } from '../administracion/visualizacion'
import { archivadosDelMes, resumir, textosDelFlujo, type ResumenDeEtapas } from './etapas'
import type { Contador, ContextoInicio } from './tipos'

/** Las solicitudes que todavía esperan a quien las reciba o las asigne. */
const ESTADOS_SOLICITUD_POR_ASIGNAR = ['enviada', 'recibida'] as const

/** Promedio de días entre recibir y aprobar; `null` si no hay lotes aprobados. */
export function diasPromedioAprobacion(lotes: readonly Lote[]): number | null {
  const dias = lotes.flatMap((lote) =>
    lote.fechaAprobado ? [diferenciaDias(lote.fechaRecibido, lote.fechaAprobado)] : [],
  )
  if (dias.length === 0) return null
  return dias.reduce((suma, valor) => suma + valor, 0) / dias.length
}

export async function cargarContadores(ctx: ContextoInicio): Promise<Contador[]> {
  if (ctx.rol === 'gestor') return contadoresDeGestor(await cargarVistaDeLaGerencia(ctx.servicios, ctx.usuario), await listarTodo(ctx.servicios.lotes))
  if (ctx.rol === 'usuario') return contadoresDeUsuario(ctx)
  return contadoresDelFlujo(ctx)
}

export function crearContadoresDelFlujo(
  resumen: ResumenDeEtapas,
  archivados: ReturnType<typeof archivadosDelMes>,
): Contador[] {
  const textos = textosDelFlujo(resumen, archivados)
  return [
    {
      id: 'en-ingreso',
      etiqueta: 'En Recolección e Ingreso',
      valor: resumen.porEtapa.recoleccion + resumen.porEtapa.ingreso,
      ayuda: textos.ingreso,
      destino: { pantallaId: 'entrega-documental', filtros: { estado: ESTADOS_SOLICITUD_POR_ASIGNAR } },
    },
    {
      id: 'en-proceso-y-control',
      etiqueta: 'En Proceso y Control',
      valor: resumen.porEtapa.procesamiento + resumen.porEtapa.calidad,
      ayuda: textos.procesoYControl,
      destino: { pantallaId: 'operaciones' },
    },
    {
      id: 'en-digitalizacion',
      etiqueta: 'En Digitalización',
      valor: resumen.porEtapa.digitalizacion,
      ayuda: textos.digitalizacion,
      destino: { pantallaId: 'operaciones', filtros: { etapa: 'digitalizacion' } },
    },
    {
      id: 'archivados-este-mes',
      etiqueta: 'Archivados este mes',
      valor: archivados.total,
      ayuda: textos.archivados,
      destino: { pantallaId: 'operaciones', filtros: { etapa: 'archivo' } },
    },
  ]
}
/**
 * Cuatro números para quien pide documentos: sus entregas activas, lo que está en digitalización, lo que ya espera en Archivo y
 * los documentos archivados de su gerencia.
 */
async function contadoresDeUsuario(ctx: ContextoInicio): Promise<Contador[]> {
  const [propias, gerencias, documentos, ficha, permisos] = await Promise.all([
    listarTodo(ctx.servicios.solicitudes, { filtros: { solicitanteId: ctx.usuario.id } }),
    listarTodo(ctx.servicios.gerencias),
    listarTodo(ctx.servicios.documentos),
    ctx.servicios.usuariosAdministrados.obtener(ctx.usuario.id).catch(() => null),
    listarTodo(ctx.servicios.permisos, { filtros: { usuarioId: ctx.usuario.id } }),
  ])
  const en = (estados: readonly string[]) => propias.filter((s) => estados.includes(s.estado))
  const activas = en(['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion'])
  const enEscaneo = en(['en_digitalizacion'])
  const gerenciaId = ficha?.gerenciaPrincipalId ?? null
  const visibles = gerenciasVisibles('usuario', permisos, gerencias)
  const archivados = documentos.filter((d) => d.estado === 'publicado' && visibles?.has(d.gerenciaId)).length
  const adicionales = gerenciasAdicionales(permisos).length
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
      ayuda: gerenciaId ? `Gerencia ${rutaGerencia(gerenciaId, gerencias)}${adicionales > 0 ? ` y ${adicionales} más` : ''}` : 'Sin gerencia asignada',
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

/** Los cuatro números del Gestor: sus entregas, las que siguen en el flujo, lo archivado de su Gerencia y cuánto tarda en cerrarse una entrega. */
export function contadoresDeGestor(vista: VistaDeLaGerencia, lotes: readonly Lote[]): Contador[] {
  const vivas = vista.solicitudes.filter((s) => s.estado !== 'cancelada')
  const enFlujo = vista.solicitudes.filter((s) => ['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion'].includes(s.estado))
  const archivados = vista.archivadosQueVe
  const ruta = vista.gerenciaId ? rutaGerencia(vista.gerenciaId, vista.gerencias) : 'Sin gerencia asignada'
  return [
    { id: 'gerencia-entregas', etiqueta: 'Entregas de mi Gerencia', valor: vivas.length, ayuda: `Gerencia ${ruta}`, destino: { pantallaId: 'entrega-documental' } },
    {
      id: 'gerencia-en-proceso',
      etiqueta: 'En Proceso Activo',
      valor: enFlujo.length,
      ayuda: 'En flujo de Archivo',
      destino: { pantallaId: 'entrega-documental', filtros: { estado: ['enviada', 'recibida', 'asignada', 'en_proceso', 'en_digitalizacion'] } },
    },
    { id: 'gerencia-archivados', etiqueta: 'Documentos Archivados', valor: archivados, ayuda: `Repositorio ${ruta}`, destino: { pantallaId: 'busqueda-repositorio', filtros: { etapa: 'archivo' } } },
    {
      id: 'gerencia-tiempo',
      etiqueta: 'Tiempo Promedio Cierre',
      valor: diasPromedioAprobacion(lotes.filter((l) => l.estado === 'aprobado')),
      formato: 'dias',
      ayuda: 'Desde ingreso hasta archivo',
      destino: { pantallaId: 'entrega-documental' },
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
  return crearContadoresDelFlujo(resumen, archivados)
}
