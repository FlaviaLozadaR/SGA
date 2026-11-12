import { formatearFecha } from '@/lib/fechas'
import {
  ETIQUETAS_ESTADO_CAJA,
  ETIQUETAS_ESTADO_DOCUMENTO,
  ETIQUETAS_ESTADO_LOTE,
  ETIQUETAS_ESTADO_PRESTAMO,
  ETIQUETAS_ESTADO_SOLICITUD,
} from '@/lib/etiquetas'
import { TONO_DOCUMENTO, TONO_SOLICITUD } from '@/lib/tonos'
import type {
  Caja,
  Documento,
  EstadoCaja,
  EstadoDocumento,
  EstadoPrestamo,
  EstadoSolicitud,
  Lote,
  Prestamo,
  Solicitud,
} from '@/modelo'
import { listarTodo } from '@/servicios'
import * as p from './pendientes'
import type { ContextoInicio, EstadoItem, ItemBandeja, TonoEstado } from './tipos'

const TONO_CAJA: Record<EstadoCaja, TonoEstado> = {
  abierta: 'neutro',
  en_digitalizacion: 'info',
  en_calidad: 'atencion',
  aprobada: 'exito',
  cerrada: 'neutro',
}
const TONO_PRESTAMO: Record<EstadoPrestamo, TonoEstado> = {
  por_enviar: 'atencion',
  en_proceso: 'info',
  en_mi_poder: 'exito',
  devuelto: 'neutro',
  cancelado: 'error',
}

const estadoSolicitud = (estado: EstadoSolicitud): EstadoItem => ({
  etiqueta: ETIQUETAS_ESTADO_SOLICITUD[estado],
  tono: TONO_SOLICITUD[estado],
})
const estadoDocumento = (estado: EstadoDocumento): EstadoItem => ({
  etiqueta: ETIQUETAS_ESTADO_DOCUMENTO[estado],
  tono: TONO_DOCUMENTO[estado],
})
const estadoCaja = (estado: EstadoCaja): EstadoItem => ({
  etiqueta: ETIQUETAS_ESTADO_CAJA[estado],
  tono: TONO_CAJA[estado],
})
const estadoPrestamo = (estado: EstadoPrestamo): EstadoItem => ({
  etiqueta: ETIQUETAS_ESTADO_PRESTAMO[estado],
  tono: TONO_PRESTAMO[estado],
})

function filaSolicitud(solicitud: Solicitud, detalle: string): ItemBandeja {
  return {
    id: `solicitud:${solicitud.id}`,
    tipo: 'Solicitud',
    referencia: solicitud.codigoGenerico,
    detalle,
    estado: estadoSolicitud(solicitud.estado),
    fecha: solicitud.fechaRecepcion,
    destino: { pantallaId: 'detalle-solicitud', parametros: { id: solicitud.id } },
  }
}

/**
 * `devolucion`: fecha en que se devolvió el documento (la de su observación abierta). Si la hay, la fila dice
 * «Devuelto el»; si no, muestra la fecha de registro.
 */
function filaDocumento(documento: Documento, pantallaId: string, detalle = documento.titulo, devolucion?: string): ItemBandeja {
  return {
    id: `documento:${documento.id}`,
    tipo: 'Documento',
    referencia: documento.codigoBarras,
    detalle,
    estado: estadoDocumento(documento.estado),
    fecha: devolucion ?? documento.fechaRegistro,
    devuelto: devolucion !== undefined,
    destino: { pantallaId, filtros: { codigoBarras: documento.codigoBarras } },
  }
}

/** Fecha de la devolución más reciente de cada documento observado, según sus observaciones abiertas. */
async function fechasDeDevolucion(ctx: ContextoInicio, documentos: readonly Documento[]) {
  const observados = new Set(documentos.filter((d) => d.estado.startsWith('observado')).map((d) => d.id))
  const fechas = new Map<string, string>()
  if (observados.size === 0) return fechas
  for (const obs of await listarTodo(ctx.servicios.observaciones, { filtros: { estado: 'abierta' } })) {
    if (!observados.has(obs.documentoId)) continue
    const previa = fechas.get(obs.documentoId)
    if (!previa || obs.fecha > previa) fechas.set(obs.documentoId, obs.fecha)
  }
  return fechas
}

function filaCaja(caja: Caja, pantallaId: string): ItemBandeja {
  return {
    id: `caja:${caja.id}`,
    tipo: 'Caja',
    referencia: caja.numero,
    detalle: `${caja.descripcion} · ${caja.ubicacion}`,
    estado: estadoCaja(caja.estado),
    fecha: caja.fechaRecepcion,
    destino: { pantallaId, filtros: { caja: caja.numero } },
  }
}

function filaLote(lote: Lote, numeroCaja: string | undefined, pantallaId: string): ItemBandeja {
  const enRojo = lote.resultado === 'rojo'
  return {
    id: `lote:${lote.id}`,
    tipo: 'Lote',
    referencia: lote.codigo,
    detalle: `${lote.cantidadDocumentos} documentos, ${lote.paginas} páginas · caja ${numeroCaja ?? 'sin dato'}`,
    estado: enRojo
      ? { etiqueta: 'En rojo: con errores', tono: 'error' }
      : { etiqueta: ETIQUETAS_ESTADO_LOTE[lote.estado], tono: 'atencion' },
    fecha: lote.fechaEnviado ?? lote.fechaRecibido,
    destino: { pantallaId, filtros: { lote: lote.codigo } },
  }
}

function filaPrestamo(prestamo: Prestamo, codigoBarras: string | undefined): ItemBandeja {
  return {
    id: `prestamo:${prestamo.id}`,
    tipo: 'Préstamo',
    referencia: codigoBarras ?? prestamo.id,
    detalle: `Documento físico, proceso ${prestamo.proceso}`,
    estado: estadoPrestamo(prestamo.estado),
    fecha: prestamo.fechaEnvio ?? '',
    destino: { pantallaId: 'prestamos', filtros: { vista: 'prestamos', ...(codigoBarras ? { codigoBarras } : {}) } },
  }
}

async function numerosDeCaja(ctx: ContextoInicio, lotes: readonly Lote[]) {
  const cajas = await listarTodo(ctx.servicios.cajas, { filtros: { id: lotes.map((lote) => lote.cajaId) } })
  return new Map(cajas.map((caja) => [caja.id, caja.numero]))
}

async function codigosDeDocumentos(ctx: ContextoInicio, prestamos: readonly Prestamo[]) {
  const documentos = await listarTodo(ctx.servicios.documentos, {
    filtros: { id: prestamos.map((prestamo) => prestamo.documentoId) },
  })
  return new Map(documentos.map((documento) => [documento.id, documento.codigoBarras]))
}

export async function cargarBandeja(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  switch (ctx.rol) {
    case 'archivo_central':
      return bandejaArchivoCentral(ctx)
    case 'produccion':
      return bandejaProduccion(ctx)
    case 'digitalizacion':
      return bandejaDigitalizacion(ctx)
    case 'calidad':
      return bandejaCalidad(ctx)
    case 'usuario_final':
      return bandejaUsuarioFinal(ctx)
    case 'administrador':
      return bandejaAdministrador(ctx)
  }
}

async function bandejaArchivoCentral(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const [solicitudes, prestamos, pasos, cajas] = await Promise.all([
    p.solicitudesPorAsignar(ctx),
    p.prestamosCancelados(ctx),
    p.pasosDeProceso(ctx),
    p.cajasPorAprobar(ctx),
  ])
  const codigos = await codigosDeDocumentos(ctx, prestamos)
  return [
    ...solicitudes.map((solicitud) =>
      filaSolicitud(solicitud, `${solicitud.cantidadDocumentos} documentos de ${solicitud.solicitante}`),
    ),
    ...prestamos.map((prestamo) => filaPrestamo(prestamo, codigos.get(prestamo.documentoId))),
    ...pasos.map(({ documento, desde, hacia, fechaLimite, vencido }) => ({
      id: `paso:${documento.id}`,
      tipo: 'Cambio de proceso',
      referencia: documento.codigoBarras,
      detalle: `${documento.titulo}. Pasa de ${desde} a ${hacia} el ${formatearFecha(fechaLimite)}`,
      estado: vencido
        ? ({ etiqueta: 'Vencido', tono: 'error' } as const)
        : ({ etiqueta: 'Próximo', tono: 'atencion' } as const),
      fecha: fechaLimite,
      destino: { pantallaId: 'retencion', filtros: { codigoBarras: documento.codigoBarras } },
    })),
    ...cajas.map((caja) => filaCaja(caja, 'estado-cajas')),
  ]
}

/**
 * Lo pendiente de Producción es por solicitud, no por documento ni por caja: cada fila es una solicitud con su avance y,
 * en la misma fila, cuántos borradores y cuántos devueltos por Calidad hay en ella. Las que tienen devueltos van primero,
 * luego las que tienen borradores y al final las demás. Las cajas se ven en «Cajas y contenedores».
 */
async function bandejaProduccion(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const [asignadas, documentos] = await Promise.all([p.misSolicitudesAsignadas(ctx), p.misDocumentosPorCorregir(ctx)])
  const devoluciones = await fechasDeDevolucion(ctx, documentos)

  // También cuentan las solicitudes que ya cerraron su registro pero tienen documentos devueltos por Calidad.
  const conDocumentos = [...new Set(documentos.map((d) => d.solicitudId))].filter((id) => !asignadas.some((s) => s.id === id))
  const otras = conDocumentos.length > 0 ? await listarTodo(ctx.servicios.solicitudes, { filtros: { id: conDocumentos } }) : []
  const solicitudes = [...asignadas, ...otras]

  const registrados = await Promise.all(
    solicitudes.map((solicitud) => ctx.servicios.documentos.listar({ filtros: { solicitudId: solicitud.id }, tamanoPagina: 500 })),
  )

  const filas = solicitudes.map((solicitud, indice) => {
    const suyos = documentos.filter((d) => d.solicitudId === solicitud.id)
    const borradores = suyos.filter((d) => d.estado === 'borrador').length
    const devueltos = suyos.filter((d) => d.estado === 'observado_datos').length
    const entrega = (registrados[indice]?.elementos ?? []).filter((d) => d.documentoPadreId === null && d.estado !== 'borrador' && d.estado !== 'anulado')
    const partes = [`${entrega.length} de ${solicitud.cantidadDocumentos} documentos registrados`]
    if (devueltos > 0) partes.push(devueltos === 1 ? '1 devuelto por Calidad' : `${devueltos} devueltos por Calidad`)
    if (borradores > 0) partes.push(borradores === 1 ? '1 borrador' : `${borradores} borradores`)
    const fechaDevolucion = suyos
      .filter((d) => d.estado === 'observado_datos')
      .map((d) => devoluciones.get(d.id))
      .filter((f): f is string => f !== undefined)
      .sort()
      .at(-1)
    const fila: ItemBandeja = {
      ...filaSolicitud(solicitud, partes.join(' · ')),
      porCorregir: { borradores, devueltos },
      ...(fechaDevolucion ? { fecha: fechaDevolucion, devuelto: true } : {}),
    }
    return fila
  })

  const peso = (f: ItemBandeja) => ((f.porCorregir?.devueltos ?? 0) > 0 ? 0 : (f.porCorregir?.borradores ?? 0) > 0 ? 1 : 2)
  return filas.sort((a, b) => peso(a) - peso(b) || a.fecha.localeCompare(b.fecha))
}

async function bandejaDigitalizacion(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const [cola, rojos, dudosas] = await Promise.all([
    p.colaDigitalizacion(ctx),
    p.lotesEnRojo(ctx),
    p.paginasDudosas(ctx),
  ])
  const numeros = await numerosDeCaja(ctx, rojos)
  const devoluciones = await fechasDeDevolucion(ctx, cola)
  const dudosasPorDocumento = new Map<string, number>()
  for (const { documentoId } of dudosas) {
    dudosasPorDocumento.set(documentoId, (dudosasPorDocumento.get(documentoId) ?? 0) + 1)
  }
  return [
    ...rojos.map((lote) => filaLote(lote, numeros.get(lote.cajaId), 'subida')),
    ...cola.map((documento) => {
      const paginas = dudosasPorDocumento.get(documento.id) ?? 0
      const aviso = paginas === 1 ? '1 página dudosa' : `${paginas} páginas dudosas`
      return filaDocumento(
        documento,
        paginas > 0 ? 'limpieza' : 'cola-digitalizacion',
        paginas > 0 ? `${documento.titulo}. ${aviso}` : documento.titulo,
        devoluciones.get(documento.id),
      )
    }),
  ]
}

async function bandejaCalidad(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const [lotes, documentos, observaciones] = await Promise.all([
    p.lotesEnCalidad(ctx),
    p.documentosObservados(ctx),
    listarTodo(ctx.servicios.observaciones, { filtros: { estado: 'abierta' } }),
  ])
  const numeros = await numerosDeCaja(ctx, lotes)
  const descripcion = new Map(observaciones.map((obs) => [obs.documentoId, obs.descripcion]))
  const devoluciones = await fechasDeDevolucion(ctx, documentos)
  return [
    ...lotes.map((lote) => ({
      ...filaLote(lote, numeros.get(lote.cajaId), 'calidad'),
      destino: { pantallaId: 'lote-calidad', parametros: { id: lote.id } },
    })),
    ...documentos.map((documento) =>
      filaDocumento(
        documento,
        'calidad',
        descripcion.get(documento.id) ?? documento.titulo,
        devoluciones.get(documento.id),
      ),
    ),
  ]
}

async function bandejaUsuarioFinal(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const [solicitudes, prestamos] = await Promise.all([p.misSolicitudesEnCurso(ctx), p.misPrestamosActivos(ctx)])
  const codigos = await codigosDeDocumentos(ctx, prestamos)
  return [
    ...solicitudes.map((solicitud) => filaSolicitud(solicitud, `${solicitud.cantidadDocumentos} documentos pedidos`)),
    ...prestamos.map((prestamo) => filaPrestamo(prestamo, codigos.get(prestamo.documentoId))),
  ]
}

async function bandejaAdministrador(ctx: ContextoInicio): Promise<ItemBandeja[]> {
  const errores = await p.erroresAbiertos(ctx)
  return errores.map((error) => ({
    id: `error:${error.id}`,
    tipo: `Error en ${error.modulo}`,
    referencia: error.numeroSeguimiento,
    detalle: error.mensaje,
    estado: { etiqueta: 'Abierto', tono: 'error' },
    fecha: error.fecha,
    destino: {
      pantallaId: 'administracion',
      filtros: { seccion: 'errores', numeroSeguimiento: error.numeroSeguimiento },
    },
  }))
}
