import type { EntidadAuditada, EventoHistorial, Id, Rol } from '@/modelo'
import { listarTodo } from '@/servicios'
import { misPrestamosActivos, misSolicitudesEnCurso, misVinculos } from './pendientes'
import type { ContextoInicio, EventoActividad } from './tipos'

const LIMITE_POR_DEFECTO = 8
/** El id de la bitácora sigue el orden de llegada, sin empates aunque coincida la hora. */
const ORDEN_RECIENTE = { campo: 'id', direccion: 'desc' } as const

/** Eventos crudos que corresponden al rol, del más reciente al más antiguo. */
export async function eventosDelRol(ctx: ContextoInicio, limite: number): Promise<EventoHistorial[]> {
  const { servicios, usuario, usuarios, rol } = ctx
  const parametrosBase = { tamanoPagina: limite, orden: ORDEN_RECIENTE }

  if (rol === 'administrador') {
    return (await servicios.historial.listar(parametrosBase)).elementos
  }

  if (rol === 'usuario_final') {
    return eventosDeUsuarioFinal(ctx, limite)
  }

  const equipo = usuarios.filter((u) => equipoDe(u.roles, rol)).map((u) => u.id)
  if (!equipo.includes(usuario.id)) equipo.push(usuario.id)
  const { elementos } = await servicios.historial.listar({ ...parametrosBase, filtros: { usuarioId: equipo } })
  return elementos
}

const equipoDe = (roles: readonly Rol[], rol: Rol) => roles.includes(rol)

/** Lo que hizo la persona y lo que le pasó a sus solicitudes, préstamos y vínculos. */
async function eventosDeUsuarioFinal(ctx: ContextoInicio, limite: number): Promise<EventoHistorial[]> {
  const { servicios, usuario } = ctx
  const [solicitudes, prestamos, vinculos, propios] = await Promise.all([
    misSolicitudesEnCurso(ctx),
    misPrestamosActivos(ctx),
    misVinculos(ctx),
    servicios.historial.listar({ tamanoPagina: limite, orden: ORDEN_RECIENTE, filtros: { usuarioId: usuario.id } }),
  ])
  const relacionados = await servicios.historial.listar({
    tamanoPagina: limite,
    orden: ORDEN_RECIENTE,
    filtros: { entidadId: [...solicitudes, ...prestamos, ...vinculos].map((x) => x.id) },
  })
  const unicos = new Map([...propios.elementos, ...relacionados.elementos].map((evento) => [evento.id, evento]))
  return [...unicos.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, limite)
}

type Referencias = Partial<Record<EntidadAuditada, Map<Id, string>>>

/** Los eventos guardan ids internos: esto los traduce al código que la gente reconoce. */
async function resolverReferencias(ctx: ContextoInicio, eventos: readonly EventoHistorial[]): Promise<Referencias> {
  const idsDe = (entidad: EntidadAuditada) => eventos.filter((e) => e.entidad === entidad).map((e) => e.entidadId)
  const { servicios } = ctx
  const [documentos, cajas, solicitudes, lotes, vinculos, tipos, prestamos] = await Promise.all([
    listarTodo(servicios.documentos, { filtros: { id: idsDe('documento') } }),
    listarTodo(servicios.cajas, { filtros: { id: idsDe('caja') } }),
    listarTodo(servicios.solicitudes, { filtros: { id: idsDe('solicitud') } }),
    listarTodo(servicios.lotes, { filtros: { id: idsDe('lote') } }),
    listarTodo(servicios.vinculos, { filtros: { id: idsDe('vinculo') } }),
    listarTodo(servicios.tiposDocumentales, { filtros: { id: idsDe('tipo_documental') } }),
    listarTodo(servicios.prestamos, { filtros: { id: idsDe('prestamo') } }),
  ])
  const documentosPrestados = await listarTodo(servicios.documentos, {
    filtros: { id: prestamos.map((prestamo) => prestamo.documentoId) },
  })
  const codigoPrestado = new Map(documentosPrestados.map((d) => [d.id, d.codigoBarras]))

  return {
    documento: new Map(documentos.map((d) => [d.id, d.codigoBarras])),
    caja: new Map(cajas.map((c) => [c.id, `Caja ${c.numero}`])),
    solicitud: new Map(solicitudes.map((s) => [s.id, s.codigoGenerico])),
    lote: new Map(lotes.map((l) => [l.id, l.codigo])),
    vinculo: new Map(vinculos.map((v) => [v.id, v.nombre])),
    tipo_documental: new Map(tipos.map((t) => [t.id, t.nombre])),
    prestamo: new Map(prestamos.map((x) => [x.id, codigoPrestado.get(x.documentoId) ?? 'Préstamo'])),
    usuario: new Map(ctx.usuarios.map((u) => [u.id, u.nombre])),
  }
}

export async function cargarActividad(ctx: ContextoInicio, limite = LIMITE_POR_DEFECTO): Promise<EventoActividad[]> {
  const eventos = await eventosDelRol(ctx, limite)
  const referencias = await resolverReferencias(ctx, eventos)
  const nombres = new Map(ctx.usuarios.map((u) => [u.id, u.nombre]))
  return eventos.map((evento) => ({
    id: evento.id,
    accion: evento.accion,
    referencia: referencias[evento.entidad]?.get(evento.entidadId) ?? null,
    usuario: nombres.get(evento.usuarioId) ?? 'Usuario desconocido',
    fecha: evento.fecha,
  }))
}
