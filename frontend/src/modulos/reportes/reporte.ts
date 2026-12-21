import { formatearFecha, formatearFechaHora } from '@/lib/fechas'
import { normalizarTexto } from '@/lib/texto'
import { ETIQUETAS_ESTADO_PRESTAMO, type Caja, type Carpeta, type Documento, type Gerencia, type Prestamo, type Solicitud, type TipoDocumental, type Usuario } from '@/modelo'
import { etapaDelDocumento } from '@/modelo/reglas/etapasDelFlujo'

/**
 * Reportes: una fila por documento, con lo que hay del documento, su solicitud, su caja, su préstamo y su carpeta.
 * Es el reporte del prototipo de Mariela (estilo ALV): primero se eligen los criterios y luego se ve la tabla con las columnas
 * del «layout» que se escoja.
 */

export interface FilaDeReporte {
  id: string
  documentCode: string
  intakeCode: string
  title: string
  gerencia: string
  workstation: string
  documentCategory: string
  documentType: string
  stage: string
  origin: string
  documentDate: string
  intakeDate: string
  submittedBy: string
  collectedBy: string
  collectedAt: string
  productionAssignee: string
  sentToQcAt: string
  qcValidatedBy: string
  qcConcludedAt: string
  assignee: string
  elapsedTime: string
  concluded: string
  concludedAt: string
  folio: string
  hasPdf: string
  pdfFileName: string
  boxCode: string
  containerCode: string
  intermediateBoxCode: string
  externalBoxCode: string
  physicalStorageLocation: string
  boxArchiveType: string
  expedienteCode: string
  expedienteName: string
  prestamoStatus: string
  prestamoRequester: string
  prestamoGerencia: string
  prestamoDueDate: string
  prestamoDispatchedAt: string
  prestamoDispatchedBy: string
}

export type ColumnaId = keyof FilaDeReporte

export const CATEGORIAS_DE_COLUMNA = ['Datos del Documento', 'Cajas y Ubicación Física', 'Flujo y Seguimiento', 'Digitalización', 'Préstamos', 'Carpetas de Proceso'] as const
export type CategoriaDeColumna = (typeof CATEGORIAS_DE_COLUMNA)[number]

export interface Columna {
  id: ColumnaId
  /** El título corto de la tabla. */
  encabezado: string
  /** El nombre completo, para elegir columnas. */
  etiqueta: string
  categoria: CategoriaDeColumna
  ancho: number
  alinear?: 'center' | 'right'
  /** Las fechas se guardan en ISO y se muestran día/mes/año. */
  fecha?: 'dia' | 'hora'
  /** Letra de color según el valor (sin fondo, como el resto del sistema). */
  color?: (valor: string) => string
  /** Se escribe en letra de código. */
  codigo?: boolean
}

const colorSiNo = (si: string, no: string) => (v: string) => (v === 'Sí' ? si : no)

/** Un valor sin dato se ve como «—». */
export const SIN_DATO = '—'

export const COLUMNAS: Columna[] = [
  { id: 'documentCode', encabezado: 'Cód. Documento', etiqueta: 'Código de Documento', categoria: 'Datos del Documento', ancho: 140, codigo: true },
  { id: 'intakeCode', encabezado: 'Cód. Solicitud', etiqueta: 'Código de Solicitud / Ingreso', categoria: 'Datos del Documento', ancho: 130, codigo: true },
  { id: 'title', encabezado: 'Documento / Descripción', etiqueta: 'Documento / Descripción', categoria: 'Datos del Documento', ancho: 280 },
  { id: 'gerencia', encabezado: 'Gerencia', etiqueta: 'Gerencia Propietaria', categoria: 'Datos del Documento', ancho: 140 },
  { id: 'documentCategory', encabezado: 'Categoría', etiqueta: 'Categoría Documental', categoria: 'Datos del Documento', ancho: 170 },
  { id: 'documentType', encabezado: 'Tipo Documental', etiqueta: 'Tipo Documental', categoria: 'Datos del Documento', ancho: 210 },
  {
    id: 'stage',
    encabezado: 'Etapa',
    etiqueta: 'Etapa del Proceso',
    categoria: 'Datos del Documento',
    ancho: 150,
    color: (v) => {
      if (v === 'Recolección') return 'text-orange-700'
      if (v === 'Ingreso' || v === 'Digitalización') return 'text-sky-700'
      if (v === 'Producción') return 'text-teal-700'
      if (v === 'Control de Calidad') return 'text-amber-700'
      if (v.startsWith('Archivo')) return 'text-emerald-700'
      return 'text-muted-foreground'
    },
  },
  { id: 'origin', encabezado: 'Origen', etiqueta: 'Origen (Físico / Digital)', categoria: 'Datos del Documento', ancho: 95, alinear: 'center', color: (v) => (v === 'Digital' ? 'text-sky-700' : 'text-muted-foreground') },
  { id: 'intakeDate', encabezado: 'Fecha Ingreso', etiqueta: 'Fecha de Ingreso', categoria: 'Datos del Documento', ancho: 125, alinear: 'center', fecha: 'dia', codigo: true },
  { id: 'documentDate', encabezado: 'Fecha Documento', etiqueta: 'Fecha del Documento', categoria: 'Datos del Documento', ancho: 130, alinear: 'center', fecha: 'dia', codigo: true },
  { id: 'workstation', encabezado: 'Ubicación / Estación', etiqueta: 'Ubicación / Estación de Retiro', categoria: 'Datos del Documento', ancho: 165 },
  { id: 'submittedBy', encabezado: 'Solicitante', etiqueta: 'Solicitante', categoria: 'Datos del Documento', ancho: 175 },

  { id: 'boxCode', encabezado: 'Caja', etiqueta: 'Código de Caja', categoria: 'Cajas y Ubicación Física', ancho: 125, codigo: true },
  { id: 'containerCode', encabezado: 'Contenedor', etiqueta: 'Código de Contenedor (cosido)', categoria: 'Cajas y Ubicación Física', ancho: 120, codigo: true },
  { id: 'intermediateBoxCode', encabezado: 'Caja Arch. Intermedio', etiqueta: 'Caja de Archivo Intermedio', categoria: 'Cajas y Ubicación Física', ancho: 155, codigo: true },
  { id: 'externalBoxCode', encabezado: 'Caja Archivo Final', etiqueta: 'Caja de Archivo Final', categoria: 'Cajas y Ubicación Física', ancho: 145, codigo: true },
  { id: 'physicalStorageLocation', encabezado: 'Ubicación de Caja', etiqueta: 'Custodia / Ubicación de Caja', categoria: 'Cajas y Ubicación Física', ancho: 230 },
  { id: 'boxArchiveType', encabezado: 'Tipo de Archivo', etiqueta: 'Tipo de Archivo (Intermedio / Final)', categoria: 'Cajas y Ubicación Física', ancho: 145 },
  { id: 'folio', encabezado: 'Folio', etiqueta: 'Folio (Cantidad de hojas)', categoria: 'Cajas y Ubicación Física', ancho: 85, alinear: 'right', codigo: true },

  { id: 'assignee', encabezado: 'Responsable Actual', etiqueta: 'Responsable Actual', categoria: 'Flujo y Seguimiento', ancho: 175 },
  { id: 'collectedBy', encabezado: 'Recolectado por', etiqueta: 'Recolectado por', categoria: 'Flujo y Seguimiento', ancho: 175 },
  { id: 'collectedAt', encabezado: 'Fecha Recolección', etiqueta: 'Fecha de Recolección', categoria: 'Flujo y Seguimiento', ancho: 145, fecha: 'hora', codigo: true },
  { id: 'productionAssignee', encabezado: 'Resp. Producción', etiqueta: 'Responsable de Producción', categoria: 'Flujo y Seguimiento', ancho: 175 },
  { id: 'sentToQcAt', encabezado: 'Envío Control Calidad', etiqueta: 'Fecha de Envío a Control de Calidad', categoria: 'Flujo y Seguimiento', ancho: 160, fecha: 'hora', codigo: true },
  { id: 'qcValidatedBy', encabezado: 'Supervisor Calidad', etiqueta: 'Supervisor de Control de Calidad', categoria: 'Flujo y Seguimiento', ancho: 175 },
  { id: 'qcConcludedAt', encabezado: 'Fecha Control Calidad', etiqueta: 'Fecha de Conclusión Control de Calidad', categoria: 'Flujo y Seguimiento', ancho: 160, fecha: 'hora', codigo: true },
  { id: 'elapsedTime', encabezado: 'Duración Proceso', etiqueta: 'Duración del Proceso', categoria: 'Flujo y Seguimiento', ancho: 130 },
  { id: 'concluded', encabezado: 'Concluido', etiqueta: 'Estado de Conclusión (Sí / No)', categoria: 'Flujo y Seguimiento', ancho: 100, alinear: 'center', color: colorSiNo('text-emerald-700', 'text-muted-foreground') },
  { id: 'concludedAt', encabezado: 'Fecha Archivo', etiqueta: 'Fecha de Archivo / Conclusión', categoria: 'Flujo y Seguimiento', ancho: 135, fecha: 'hora', codigo: true },

  { id: 'hasPdf', encabezado: 'Documento PDF', etiqueta: 'Documento PDF Disponible (Sí / No)', categoria: 'Digitalización', ancho: 115, alinear: 'center', color: colorSiNo('text-emerald-700', 'text-red-700') },
  { id: 'pdfFileName', encabezado: 'Nombre Archivo PDF', etiqueta: 'Nombre de Archivo PDF', categoria: 'Digitalización', ancho: 220 },

  {
    id: 'prestamoStatus',
    encabezado: 'Estado Préstamo',
    etiqueta: 'Estado de Préstamo',
    categoria: 'Préstamos',
    ancho: 135,
    color: (v) => {
      if (v === ETIQUETAS_ESTADO_PRESTAMO.entregado) return 'text-amber-700'
      if (v === ETIQUETAS_ESTADO_PRESTAMO.por_atender || v === ETIQUETAS_ESTADO_PRESTAMO.preparando) return 'text-sky-700'
      if (v === ETIQUETAS_ESTADO_PRESTAMO.devuelto) return 'text-emerald-700'
      if (v === ETIQUETAS_ESTADO_PRESTAMO.cancelado) return 'text-muted-foreground'
      return v === 'Disponible' ? 'text-emerald-700' : 'text-foreground'
    },
  },
  { id: 'prestamoRequester', encabezado: 'Solicitante Préstamo', etiqueta: 'Solicitante del Préstamo', categoria: 'Préstamos', ancho: 175 },
  { id: 'prestamoGerencia', encabezado: 'Gerencia Solicitante', etiqueta: 'Área del Solicitante del Préstamo', categoria: 'Préstamos', ancho: 150 },
  { id: 'prestamoDueDate', encabezado: 'Vencimiento Préstamo', etiqueta: 'Fecha de Vencimiento del Préstamo', categoria: 'Préstamos', ancho: 145, alinear: 'center', fecha: 'dia', codigo: true },
  { id: 'prestamoDispatchedAt', encabezado: 'Fecha Entrega', etiqueta: 'Fecha de Entrega del Préstamo', categoria: 'Préstamos', ancho: 145, alinear: 'center', fecha: 'hora', codigo: true },
  { id: 'prestamoDispatchedBy', encabezado: 'Atendido por', etiqueta: 'Atendido por (Equipo de Archivo)', categoria: 'Préstamos', ancho: 175 },

  { id: 'expedienteCode', encabezado: 'Cód. Carpeta', etiqueta: 'Código de Carpeta de Proceso', categoria: 'Carpetas de Proceso', ancho: 135, codigo: true },
  { id: 'expedienteName', encabezado: 'Carpeta de Proceso', etiqueta: 'Nombre de Carpeta de Proceso', categoria: 'Carpetas de Proceso', ancho: 240 },
]

export const COLUMNA_POR_ID = new Map<ColumnaId, Columna>(COLUMNAS.map((c) => [c.id, c]))

export interface Disposicion {
  id: string
  nombre: string
  descripcion: string
  porDefecto: boolean
  columnas: ColumnaId[]
  orden?: { columna: ColumnaId; sentido: 'asc' | 'desc' }
  /** Las del sistema no se borran. */
  delSistema?: boolean
}

export const ID_DISPOSICION_GENERAL = '/DEFAULT'

/** «Vista General»: la de por defecto mientras nadie elija otra. */
export const DISPOSICION_GENERAL: Disposicion = {
  id: ID_DISPOSICION_GENERAL,
  nombre: 'Vista General',
  descripcion: 'Columnas principales para consulta general de documentos.',
  porDefecto: true,
  delSistema: true,
  columnas: ['intakeCode', 'documentCode', 'title', 'gerencia', 'documentType', 'stage', 'origin', 'intakeDate', 'boxCode', 'assignee', 'prestamoStatus'],
}

export const DISPOSICIONES_DEL_SISTEMA: Disposicion[] = [
  DISPOSICION_GENERAL,
  {
    id: '/UBIC_FIS',
    nombre: 'Cajas y Ubicación Física',
    descripcion: 'Inventario físico de cajas, contenedores, folios y ubicaciones.',
    porDefecto: false,
    delSistema: true,
    columnas: ['documentCode', 'title', 'gerencia', 'origin', 'boxCode', 'containerCode', 'physicalStorageLocation', 'stage', 'prestamoStatus', 'folio'],
  },
  {
    id: '/AUDIT_FLUX',
    nombre: 'Seguimiento y Trazabilidad',
    descripcion: 'Etapas, responsables, tiempos de proceso y control de calidad.',
    porDefecto: false,
    delSistema: true,
    columnas: ['intakeCode', 'documentCode', 'title', 'gerencia', 'stage', 'submittedBy', 'collectedBy', 'collectedAt', 'productionAssignee', 'qcValidatedBy', 'qcConcludedAt', 'elapsedTime', 'concluded'],
  },
  {
    id: '/DIGITAL',
    nombre: 'Digitalización y PDF',
    descripcion: 'Verificación de origen digital y archivos PDF cargados.',
    porDefecto: false,
    delSistema: true,
    columnas: ['documentCode', 'title', 'gerencia', 'documentType', 'origin', 'hasPdf', 'pdfFileName', 'stage', 'intakeDate'],
  },
  {
    id: '/PRESTAMOS',
    nombre: 'Control de Préstamos',
    descripcion: 'Seguimiento de préstamos físicos, solicitantes y entregas.',
    porDefecto: false,
    delSistema: true,
    columnas: ['documentCode', 'title', 'gerencia', 'prestamoStatus', 'prestamoRequester', 'prestamoGerencia', 'prestamoDispatchedAt', 'prestamoDispatchedBy', 'boxCode', 'physicalStorageLocation'],
  },
  {
    id: '/EXPEDIENTES',
    nombre: 'Carpetas de Proceso',
    descripcion: 'Documentos agrupados y vinculados a sus Carpetas de Proceso.',
    porDefecto: false,
    delSistema: true,
    columnas: ['documentCode', 'title', 'expedienteCode', 'expedienteName', 'gerencia', 'documentType', 'stage', 'intakeDate'],
  },
]

/**
 * Las disposiciones que se ven: las del sistema más las guardadas por la persona. Solo una es la de «por defecto»: la que la persona
 * eligió (si no eligió, «Vista General»). Una guardada con el mismo id reemplaza a la del sistema.
 */
export function disposicionesVisibles(guardadas: readonly Disposicion[], idPorDefecto: string | null): Disposicion[] {
  const ids = new Set(guardadas.map((d) => d.id))
  const todas = [...DISPOSICIONES_DEL_SISTEMA.filter((d) => !ids.has(d.id)), ...guardadas]
  const elegida = todas.some((d) => d.id === idPorDefecto) ? idPorDefecto : ID_DISPOSICION_GENERAL
  return todas.map((d) => ({ ...d, porDefecto: d.id === elegida }))
}

/** Quita las columnas que ya no existen, por si una disposición guardada es de una versión anterior. */
export function columnasValidas(columnas: readonly ColumnaId[]): ColumnaId[] {
  const validas = columnas.filter((c) => COLUMNA_POR_ID.has(c))
  return validas.length > 0 ? validas : [...DISPOSICION_GENERAL.columnas]
}

// ---------- Armado de las filas ----------

export interface OrigenDeDatos {
  documentos: readonly Documento[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
  prestamos: readonly Prestamo[]
  carpetas: readonly Carpeta[]
  usuarios: readonly Usuario[]
  gerencias: readonly Gerencia[]
  tiposDocumentales: readonly TipoDocumental[]
  /** El día de hoy (AAAA-MM-DD): hasta él se cuenta la duración de lo que aún no se archiva. */
  hoy: string
}

/** El pedido que cuenta para un documento: el abierto y, si no hay, el más reciente. */
function prestamoDe(documentoId: string, prestamos: readonly Prestamo[]): Prestamo | undefined {
  const suyos = prestamos.filter((p) => p.items.some((i) => i.documentoId === documentoId))
  const abierto = suyos.find((p) => ['por_atender', 'preparando', 'entregado'].includes(p.estado) && p.items.some((i) => i.documentoId === documentoId && i.estado !== 'no_disponible'))
  if (abierto) return abierto
  return [...suyos].sort((a, b) => b.fechaPedido.localeCompare(a.fechaPedido))[0]
}

function diasEntre(desde: string, hasta: string): number {
  const a = Date.parse(desde.slice(0, 10))
  const b = Date.parse(hasta.slice(0, 10))
  if (Number.isNaN(a) || Number.isNaN(b)) return 0
  return Math.max(0, Math.round((b - a) / 86_400_000))
}

export function etapaDeReporte(documento: Documento, solicitud: Solicitud | undefined): string {
  if (documento.estado === 'anulado') return 'Anulado'
  if (documento.despachoExterno) return 'Archivo Final'
  if (documento.estado === 'publicado') return 'Archivo Intermedio'
  if (solicitud && solicitud.estado === 'enviada' && solicitud.formato !== 'digital') return 'Recolección'
  const etapa = etapaDelDocumento(documento, solicitud)
  switch (etapa) {
    case 'ingreso':
      return 'Ingreso'
    case 'procesamiento':
      return 'Producción'
    case 'calidad':
      return 'Control de Calidad'
    case 'digitalizacion':
      return 'Digitalización'
    case 'archivo':
      return 'Archivo Intermedio'
    default:
      return 'Ingreso'
  }
}

export const ETAPAS_DE_REPORTE = ['Recolección', 'Ingreso', 'Producción', 'Control de Calidad', 'Digitalización', 'Archivo Intermedio', 'Archivo Final'] as const
export const ESTADOS_DE_PRESTAMO_DE_REPORTE = ['Disponible', ...Object.values(ETIQUETAS_ESTADO_PRESTAMO)] as const

export function armarFilas(origen: OrigenDeDatos): FilaDeReporte[] {
  const solicitudes = new Map(origen.solicitudes.map((s) => [s.id, s]))
  const cajas = new Map(origen.cajas.map((c) => [c.id, c]))
  const carpetas = new Map(origen.carpetas.map((c) => [c.id, c]))
  const usuarios = new Map(origen.usuarios.map((u) => [u.id, u]))
  const gerencias = new Map(origen.gerencias.map((g) => [g.id, g]))
  const tipos = new Map(origen.tiposDocumentales.map((t) => [t.id, t]))
  const nombre = (id: string | null | undefined) => (id ? (usuarios.get(id)?.nombre ?? SIN_DATO) : SIN_DATO)

  return origen.documentos.map((d) => {
    const solicitud = solicitudes.get(d.solicitudId)
    const tipo = tipos.get(d.tipoDocumentalId)
    const caja = d.cajaId ? cajas.get(d.cajaId) : undefined
    const etapa = etapaDeReporte(d, solicitud)
    const intermedia = d.cajasPorEtapa?.archivo_intermedio ?? (etapa === 'Archivo Intermedio' ? caja?.numero : undefined)
    const externa = d.despachoExterno?.cajaExterna ?? d.cajasPorEtapa?.custodia_externa
    const cajaActiva = externa || intermedia || caja?.numero || d.cajasPorEtapa?.trabajo || ''
    const prestamo = prestamoDe(d.id, origen.prestamos)
    const solicitanteDelPrestamo = prestamo ? usuarios.get(prestamo.solicitanteId) : undefined
    const carpeta = d.carpetaId ? carpetas.get(d.carpetaId) : undefined
    const concluido = Boolean(d.despachoExterno)
    const fin = d.despachoExterno?.fecha ?? origen.hoy
    const responsableId = d.responsableDeEtapaId ?? solicitud?.responsableId ?? null
    const grupo = tipo?.grupo?.trim()
    const subtipo = tipo?.subtipo?.trim()

    return {
      id: d.id,
      documentCode: d.codigoBarras,
      intakeCode: solicitud?.codigoGenerico ?? SIN_DATO,
      title: d.titulo,
      gerencia: gerencias.get(d.gerenciaId)?.codigo ?? SIN_DATO,
      workstation: solicitud?.ubicacionTemporal || SIN_DATO,
      documentCategory: grupo || tipo?.nombre || SIN_DATO,
      documentType: subtipo || tipo?.nombre || SIN_DATO,
      stage: etapa,
      origin: d.formato === 'digital' ? 'Digital' : 'Físico',
      documentDate: d.fechaDocumento ?? SIN_DATO,
      intakeDate: solicitud?.fechaRecepcion ?? SIN_DATO,
      submittedBy: solicitud?.solicitante ?? SIN_DATO,
      collectedBy: nombre(solicitud?.recoleccion?.recolectadoPorId),
      collectedAt: solicitud?.recoleccion?.fechaHora ?? SIN_DATO,
      productionAssignee: nombre(solicitud?.responsableDeProduccionId),
      sentToQcAt: SIN_DATO,
      qcValidatedBy: nombre(solicitud?.verificacionDeCalidad?.porId ?? solicitud?.atendidaEnCalidadPorIds?.[0]),
      qcConcludedAt: solicitud?.verificacionDeCalidad?.fecha ?? SIN_DATO,
      assignee: responsableId ? nombre(responsableId) : 'Sin asignar',
      elapsedTime: solicitud ? `${diasEntre(solicitud.fechaRecepcion, fin)} días` : SIN_DATO,
      concluded: concluido ? 'Sí' : 'No',
      concludedAt: d.despachoExterno?.fecha ?? SIN_DATO,
      folio: d.folio || SIN_DATO,
      hasPdf: d.pdf ? 'Sí' : 'No',
      pdfFileName: d.pdf?.nombre ?? SIN_DATO,
      boxCode: cajaActiva || SIN_DATO,
      containerCode: d.despachoExterno?.contenedor || d.contenedor || SIN_DATO,
      intermediateBoxCode: intermedia || SIN_DATO,
      externalBoxCode: externa || SIN_DATO,
      physicalStorageLocation: caja?.ubicacion || (d.formato === 'digital' ? 'Repositorio Digital' : SIN_DATO),
      boxArchiveType: d.formato === 'digital' ? 'Digital' : concluido ? 'Archivo Final' : etapa === 'Archivo Intermedio' ? 'Archivo Intermedio' : SIN_DATO,
      expedienteCode: carpeta?.codigo ?? SIN_DATO,
      expedienteName: carpeta?.nombre ?? SIN_DATO,
      prestamoStatus: prestamo ? ETIQUETAS_ESTADO_PRESTAMO[prestamo.estado] : 'Disponible',
      prestamoRequester: solicitanteDelPrestamo?.nombre ?? SIN_DATO,
      prestamoGerencia: solicitanteDelPrestamo?.area || SIN_DATO,
      prestamoDueDate: SIN_DATO,
      prestamoDispatchedAt: prestamo?.fechaEntrega ?? SIN_DATO,
      prestamoDispatchedBy: nombre(prestamo?.atendidoPorId),
    }
  })
}

// ---------- Criterios de selección ----------

export interface Criterios {
  docCodeFrom: string
  docCodeTo: string
  intakeFrom: string
  intakeTo: string
  dateFrom: string
  dateTo: string
  gerencia: string
  category: string
  docType: string
  stage: string
  origin: string
  boxFrom: string
  boxTo: string
  prestamoStatus: string
  searchSubject: string
  assignee: string
  concluded: string
  hasPdf: string
}

export const CRITERIOS_VACIOS: Criterios = {
  docCodeFrom: '',
  docCodeTo: '',
  intakeFrom: '',
  intakeTo: '',
  dateFrom: '',
  dateTo: '',
  gerencia: '',
  category: '',
  docType: '',
  stage: '',
  origin: '',
  boxFrom: '',
  boxTo: '',
  prestamoStatus: '',
  searchSubject: '',
  assignee: '',
  concluded: '',
  hasPdf: '',
}

export const hayCriterios = (c: Criterios): boolean => (Object.keys(CRITERIOS_VACIOS) as (keyof Criterios)[]).some((k) => c[k].trim() !== '')

function dentroDelRango(valor: string, desde: string, hasta: string): boolean {
  const d = desde.trim()
  const h = hasta.trim()
  if (!d && !h) return true
  if (valor === SIN_DATO) return false
  if (d && valor < d) return false
  // Hasta incluye los códigos que empiezan igual (un día con hora, por ejemplo).
  if (h && valor > h && !valor.startsWith(h)) return false
  return true
}

/**
 * Deja las filas que cumplen todos los criterios. `codigosDeGerencia` son las siglas de la gerencia elegida y sus subáreas.
 * Quien se busca como «Responsable» puede ser el actual, quien recolectó, quien produjo o quien revisó en Calidad.
 */
export function filtrarFilas(filas: readonly FilaDeReporte[], c: Criterios, codigosDeGerencia: ReadonlySet<string> | null = null): FilaDeReporte[] {
  const texto = normalizarTexto(c.searchSubject.trim())
  return filas.filter((f) => {
    if (!dentroDelRango(f.documentCode, c.docCodeFrom, c.docCodeTo)) return false
    if (!dentroDelRango(f.intakeCode, c.intakeFrom, c.intakeTo)) return false
    if (!dentroDelRango(f.boxCode, c.boxFrom, c.boxTo)) return false
    if (!dentroDelRango(f.intakeDate, c.dateFrom, c.dateTo)) return false
    if (c.gerencia && !(codigosDeGerencia ?? new Set([c.gerencia])).has(f.gerencia)) return false
    if (c.category && f.documentCategory !== c.category) return false
    if (c.docType && f.documentType !== c.docType) return false
    if (c.stage && f.stage !== c.stage) return false
    if (c.origin && f.origin !== c.origin) return false
    if (c.prestamoStatus && f.prestamoStatus !== c.prestamoStatus) return false
    if (c.concluded && f.concluded !== c.concluded) return false
    if (c.hasPdf && f.hasPdf !== c.hasPdf) return false
    if (c.assignee && ![f.assignee, f.collectedBy, f.productionAssignee, f.qcValidatedBy].includes(c.assignee)) return false
    if (texto) {
      const pajar = normalizarTexto([f.title, f.documentCode, f.intakeCode, f.submittedBy, f.documentType, f.documentCategory, f.expedienteName, f.expedienteCode, f.pdfFileName].join(' '))
      if (!pajar.includes(texto)) return false
    }
    return true
  })
}

/** La gerencia y todas sus subáreas, por sus siglas. */
export function codigosConSubareas(gerencias: readonly Gerencia[], codigo: string): Set<string> {
  const raiz = gerencias.find((g) => g.codigo === codigo)
  const resultado = new Set<string>([codigo])
  if (!raiz) return resultado
  let pendientes = [raiz.id]
  while (pendientes.length > 0) {
    const hijas = gerencias.filter((g) => g.padreId !== null && pendientes.includes(g.padreId))
    hijas.forEach((g) => resultado.add(g.codigo))
    pendientes = hijas.map((g) => g.id)
  }
  return resultado
}

// ---------- Tabla ----------

/** Lo que se ve en una celda: las fechas, día/mes/año. */
export function textoDeCelda(columna: Columna, fila: FilaDeReporte): string {
  const valor = fila[columna.id]
  if (columna.fecha === 'hora') return valor === SIN_DATO ? valor : formatearFechaHora(valor)
  if (columna.fecha === 'dia') return valor === SIN_DATO ? valor : formatearFecha(valor)
  return valor
}

/** Ordena por una columna: como número si ambos lo son (los códigos de ceros a la izquierda también), y si no como texto. */
export function ordenarFilas(filas: readonly FilaDeReporte[], columna: ColumnaId, sentido: 'asc' | 'desc'): FilaDeReporte[] {
  const signo = sentido === 'asc' ? 1 : -1
  return [...filas].sort((a, b) => {
    const x = String(a[columna] ?? '').toLowerCase()
    const y = String(b[columna] ?? '').toLowerCase()
    const nx = Number(x)
    const ny = Number(y)
    if (x !== '' && y !== '' && !Number.isNaN(nx) && !Number.isNaN(ny)) return (nx - ny) * signo
    return x.localeCompare(y, 'es') * signo
  })
}

export function totalDeFolios(filas: readonly FilaDeReporte[]): number {
  return filas.reduce((suma, f) => {
    const n = parseInt(f.folio, 10)
    return suma + (Number.isNaN(n) ? 0 : n)
  }, 0)
}

// ---------- Descarga ----------

const celdaCsv = (texto: string) => (/[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto)

/** El CSV para Excel: separado por «;», con la marca de orden de bytes para que se vean bien las tildes. */
export function aCsv(filas: readonly FilaDeReporte[], columnas: readonly ColumnaId[]): string {
  const defs = columnas.map((id) => COLUMNA_POR_ID.get(id)).filter((c): c is Columna => Boolean(c))
  const lineas = [defs.map((c) => celdaCsv(c.encabezado)).join(';'), ...filas.map((f) => defs.map((c) => celdaCsv(textoDeCelda(c, f))).join(';'))]
  return `\uFEFF${lineas.join('\r\n')}`
}

/** La tabla como filas de texto (títulos y datos), para el archivo .xlsx. */
export function aFilasDeTexto(filas: readonly FilaDeReporte[], columnas: readonly ColumnaId[]): string[][] {
  const defs = columnas.map((id) => COLUMNA_POR_ID.get(id)).filter((c): c is Columna => Boolean(c))
  return [defs.map((c) => c.encabezado), ...filas.map((f) => defs.map((c) => textoDeCelda(c, f)))]
}

export function nombreDeExcel(disposicion: string, hoy: string): string {
  return nombreDeCsv(disposicion, hoy).replace(/\.csv$/, '.xlsx')
}

export function nombreDeCsv(disposicion: string, hoy: string): string {
  const limpio = disposicion
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
  return `Reporte_Documentos_${limpio || 'General'}_${hoy.replace(/-/g, '')}.csv`
}

/** El id de una disposición nueva, a partir de su nombre. */
export function idDeDisposicion(nombre: string, existentes: readonly string[]): string {
  const base = nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  let id = `custom-${base || 'layout'}`
  let n = 2
  while (existentes.includes(id)) id = `custom-${base || 'layout'}-${n++}`
  return id
}
