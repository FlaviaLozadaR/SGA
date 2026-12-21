import type { Caja, Carpeta, Documento, Gerencia, Solicitud, TipoDocumental } from '@/modelo'
import { etapaDelDocumento, type Etapa } from '@/modelo/reglas/etapasDelFlujo'
import { idsConSubareas, rutaGerencia } from '@/lib/gerencias'

/** Todo lo que hace falta para describir un documento al armar carpetas y nombres. */
export interface ContextoDeDescarga {
  gerencias: readonly Gerencia[]
  tipos: readonly TipoDocumental[]
  carpetas: readonly Carpeta[]
  solicitudes: readonly Solicitud[]
  cajas: readonly Caja[]
  /** Los campos del catálogo (id y nombre): sirven para cruzar un Excel contra cualquier campo de búsqueda. */
  campos?: readonly { id: string; nombre: string }[]
}

export const ETIQUETA_DE_ETAPA: Record<Etapa, string> = {
  recoleccion: 'Recolección',
  ingreso: 'Ingreso',
  procesamiento: 'Producción',
  calidad: 'Control de Calidad',
  digitalizacion: 'Digitalización',
  archivo: 'Archivo Intermedio',
}

// ---------- Qué descargar ----------

export interface FiltrosDeDescarga {
  gerenciaId: string
  categoria: string
  tipoId: string
  /** `''` todas, `'sin'` solo las que no están en carpeta, o el id de una carpeta de proceso. */
  carpetaId: string
  desde: string
  hasta: string
  origen: '' | 'fisico' | 'digital'
  /** Estado en el repositorio: `''` todos, una etapa, o `'con_pdf'` / `'sin_pdf'`. */
  estado: '' | Etapa | 'con_pdf' | 'sin_pdf'
  codigos: string
  texto: string
}

export const FILTROS_VACIOS: FiltrosDeDescarga = { gerenciaId: '', categoria: '', tipoId: '', carpetaId: '', desde: '', hasta: '', origen: '', estado: '', codigos: '', texto: '' }

export const categoriaDelTipo = (tipo: TipoDocumental | undefined): string => tipo?.grupo ?? tipo?.nombre ?? 'Sin clasificar'
export const subtipoDelTipo = (tipo: TipoDocumental | undefined): string => tipo?.subtipo ?? (tipo?.nombre ?? 'Sin clasificar').split(' › ').pop() ?? 'Sin clasificar'

const normal = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Los códigos que pegó la persona, separados por coma, espacio o salto de línea. */
export const codigosPegados = (texto: string): string[] => texto.split(/[\s,;]+/).map((c) => c.trim()).filter(Boolean)

/** Los documentos que cumplen todos los filtros. Los anulados nunca se incluyen. */
export function filtrarParaDescarga(documentos: readonly Documento[], f: FiltrosDeDescarga, ctx: ContextoDeDescarga): Documento[] {
  const gerencias = f.gerenciaId ? idsConSubareas(f.gerenciaId, ctx.gerencias) : null
  const codigos = new Set(codigosPegados(f.codigos).map(normal))
  const texto = normal(f.texto.trim())
  return documentos.filter((d) => {
    if (d.estado === 'anulado') return false
    const tipo = ctx.tipos.find((t) => t.id === d.tipoDocumentalId)
    if (gerencias && !gerencias.has(d.gerenciaId)) return false
    if (f.categoria && categoriaDelTipo(tipo) !== f.categoria) return false
    if (f.tipoId && d.tipoDocumentalId !== f.tipoId) return false
    if (f.carpetaId === 'sin' ? d.carpetaId : f.carpetaId && d.carpetaId !== f.carpetaId) return false
    if (f.origen && d.formato !== f.origen) return false
    if (f.desde && d.fechaRegistro < f.desde) return false
    if (f.hasta && d.fechaRegistro > f.hasta) return false
    if (f.estado === 'con_pdf' && !d.pdf) return false
    if (f.estado === 'sin_pdf' && d.pdf) return false
    if (f.estado && f.estado !== 'con_pdf' && f.estado !== 'sin_pdf' && etapaDelDocumento(d, ctx.solicitudes.find((s) => s.id === d.solicitudId)) !== f.estado) return false
    if (codigos.size > 0) {
      const solicitud = ctx.solicitudes.find((s) => s.id === d.solicitudId)
      const suyos = [d.codigoDocumento, d.codigoBarras, solicitud?.codigoGenerico].filter(Boolean).map((c) => normal(String(c)))
      if (!suyos.some((c) => codigos.has(c))) return false
    }
    if (texto) {
      const solicitud = ctx.solicitudes.find((s) => s.id === d.solicitudId)
      const caja = ctx.cajas.find((c) => c.id === d.cajaId)
      const tema = [d.codigoDocumento, d.codigoBarras, d.titulo, d.tema, subtipoDelTipo(tipo), categoriaDelTipo(tipo), d.numeroPedido, solicitud?.solicitante, caja?.numero].filter(Boolean).join(' ')
      if (!normal(tema).includes(texto)) return false
    }
    return true
  })
}

// ---------- Carpetas y nombres ----------

export const CAMPOS_DE_NOMBRE = [
  { id: 'categoria', etiqueta: 'Categoría Documental' },
  { id: 'tipo', etiqueta: 'Tipo Documental' },
  { id: 'gerencia', etiqueta: 'Gerencia' },
  { id: 'codigo', etiqueta: 'Código de Documento' },
  { id: 'descripcion', etiqueta: 'Descripción' },
  { id: 'solicitud', etiqueta: 'Código de Solicitud' },
  { id: 'carpetaProceso', etiqueta: 'Carpeta de Proceso' },
  { id: 'origen', etiqueta: 'Origen (Físico/Digital)' },
  { id: 'etapa', etiqueta: 'Etapa' },
  { id: 'anio', etiqueta: 'Año del documento' },
  { id: 'pedido', etiqueta: 'Número de pedido' },
] as const
export type CampoDeNombre = (typeof CAMPOS_DE_NOMBRE)[number]['id']

/** Una pieza de un nombre: un dato del documento o un texto fijo. */
/** `columna` solo existe al descargar desde un Excel: toma el valor de esa columna del Excel para ese documento. */
/** `dato` es un campo propio del tipo documental (No. Asiento Contable, Orden de Servicio…): toma su valor del documento. */
export type ParteDeNombre = { tipo: 'campo'; campo: CampoDeNombre } | { tipo: 'texto'; texto: string } | { tipo: 'columna'; columna: string } | { tipo: 'dato'; campoId: string; etiqueta: string }

export const SEPARADORES = [
  { id: 'guion_bajo', etiqueta: 'Guion bajo (_)', valor: '_' },
  { id: 'guion', etiqueta: 'Guion (-)', valor: '-' },
  { id: 'raya', etiqueta: 'Raya (–)', valor: '–' },
  { id: 'espacio', etiqueta: 'Espacio', valor: ' ' },
  { id: 'punto', etiqueta: 'Punto (.)', valor: '.' },
  { id: 'ninguno', etiqueta: 'Ninguno', valor: '' },
] as const
export type IdSeparador = (typeof SEPARADORES)[number]['id']
export const valorDeSeparador = (id: IdSeparador) => SEPARADORES.find((s) => s.id === id)?.valor ?? '_'

export interface NivelDeCarpeta {
  partes: ParteDeNombre[]
  separador: IdSeparador
}

export interface EstructuraDeDescarga {
  /** Hasta cuatro niveles de subcarpetas; vacío = todo en la raíz. */
  niveles: NivelDeCarpeta[]
  archivo: NivelDeCarpeta
}

export const MAXIMO_DE_NIVELES = 4

export const ESTRUCTURA_INICIAL: EstructuraDeDescarga = {
  niveles: [
    { partes: [{ tipo: 'campo', campo: 'categoria' }], separador: 'guion_bajo' },
    { partes: [{ tipo: 'campo', campo: 'tipo' }], separador: 'guion_bajo' },
  ],
  archivo: { partes: [{ tipo: 'campo', campo: 'codigo' }, { tipo: 'campo', campo: 'descripcion' }], separador: 'guion_bajo' },
}

/** Atajos de estructura. */
export const ATAJOS_DE_ESTRUCTURA: { etiqueta: string; niveles: NivelDeCarpeta[] }[] = [
  { etiqueta: 'Categoría / Tipo', niveles: ESTRUCTURA_INICIAL.niveles },
  { etiqueta: 'Gerencia / Tipo', niveles: [{ partes: [{ tipo: 'campo', campo: 'gerencia' }], separador: 'guion_bajo' }, { partes: [{ tipo: 'campo', campo: 'tipo' }], separador: 'guion_bajo' }] },
  { etiqueta: 'Sin subcarpetas (raíz)', niveles: [] },
]

/** Un nombre que Windows acepta como carpeta o archivo. */
export function nombreSeguro(texto: string, respaldo = 'Sin dato'): string {
  const limpio = texto.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '')
  return (limpio || respaldo).slice(0, 120)
}

export function valorDelCampo(campo: CampoDeNombre, d: Documento, ctx: ContextoDeDescarga): string {
  const tipo = ctx.tipos.find((t) => t.id === d.tipoDocumentalId)
  const solicitud = ctx.solicitudes.find((s) => s.id === d.solicitudId)
  switch (campo) {
    case 'categoria': return categoriaDelTipo(tipo)
    case 'tipo': return subtipoDelTipo(tipo)
    case 'gerencia': return rutaGerencia(d.gerenciaId, ctx.gerencias).replace(/\//g, '-') || 'Sin gerencia'
    case 'codigo': return d.codigoDocumento ?? d.codigoBarras
    case 'descripcion': return d.titulo
    case 'solicitud': return solicitud?.codigoGenerico ?? 'Sin solicitud'
    case 'carpetaProceso': return ctx.carpetas.find((c) => c.id === d.carpetaId)?.codigo ?? 'Sin carpeta'
    case 'origen': return d.formato === 'digital' ? 'Digital' : 'Físico'
    case 'etapa': {
      const etapa = etapaDelDocumento(d, solicitud)
      return etapa ? ETIQUETA_DE_ETAPA[etapa] : 'Sin etapa'
    }
    case 'anio': return (d.fechaDocumento ?? d.fechaRegistro).slice(0, 4)
    case 'pedido': return d.numeroPedido ?? 'Sin pedido'
  }
}

export function nombreDeNivel(nivel: NivelDeCarpeta, d: Documento, ctx: ContextoDeDescarga, columnas?: Record<string, string>): string {
  const textos = nivel.partes.map((p) => (p.tipo === 'campo' ? valorDelCampo(p.campo, d, ctx) : p.tipo === 'columna' ? (columnas?.[p.columna] ?? '').trim() : p.tipo === 'dato' ? (d.valoresCampos?.[p.campoId] ?? '').trim() : p.texto.trim())).filter((t) => t !== '')
  return nombreSeguro(textos.join(valorDeSeparador(nivel.separador)))
}

/** Ajustes finos de las rutas (solo al descargar desde un Excel): por tipo documental y por archivo. */
export interface AjustesDeRutas {
  /** Por tipo documental: otro nombre de archivo y/o cuántos niveles de carpeta usa (0 = en la raíz). */
  porTipo?: Readonly<Record<string, { archivo?: NivelDeCarpeta; niveles?: number }>>
  /** Por documento: el nombre final escrito a mano (sin «.pdf»). Manda sobre todo lo demás. */
  nombres?: Readonly<Record<string, string>>
}

/** La ruta dentro del .ZIP, con una sola copia de cada nombre aunque dos documentos se llamen igual. */
export function rutasDelPaquete(documentos: readonly Documento[], estructura: EstructuraDeDescarga, ctx: ContextoDeDescarga, columnasPorDocumento?: ReadonlyMap<string, Record<string, string>>, ajustes: AjustesDeRutas = {}): Map<string, string> {
  const rutas = new Map<string, string>()
  const usados = new Set<string>()
  for (const d of documentos) {
    const columnas = columnasPorDocumento?.get(d.id)
    const delTipo = ajustes.porTipo?.[d.tipoDocumentalId]
    const niveles = estructura.niveles.filter((n) => n.partes.length > 0).slice(0, delTipo?.niveles ?? MAXIMO_DE_NIVELES)
    const carpetas = niveles.map((n) => nombreDeNivel(n, d, ctx, columnas))
    const escrito = ajustes.nombres?.[d.id]
    const base = escrito !== undefined && escrito.trim() !== '' ? nombreSeguro(escrito) : nombreDeNivel(delTipo?.archivo ?? estructura.archivo, d, ctx, columnas)
    let ruta = [...carpetas, `${base}.pdf`].join('/')
    for (let n = 2; usados.has(ruta.toLowerCase()); n++) ruta = [...carpetas, `${base} (${n}).pdf`].join('/')
    usados.add(ruta.toLowerCase())
    rutas.set(d.id, ruta)
  }
  return rutas
}

export interface NodoDeArbol {
  nombre: string
  esCarpeta: boolean
  hijos: NodoDeArbol[]
}

/** El árbol de carpetas y archivos tal como quedará en el .ZIP (para la vista previa). */
export function arbolDelPaquete(rutas: Iterable<string>): NodoDeArbol[] {
  const raiz: NodoDeArbol = { nombre: '', esCarpeta: true, hijos: [] }
  for (const ruta of rutas) {
    const partes = ruta.split('/')
    let nodo = raiz
    partes.forEach((nombre, i) => {
      const esCarpeta = i < partes.length - 1
      let hijo = nodo.hijos.find((h) => h.nombre === nombre && h.esCarpeta === esCarpeta)
      if (!hijo) {
        hijo = { nombre, esCarpeta, hijos: [] }
        nodo.hijos.push(hijo)
      }
      nodo = hijo
    })
  }
  const ordenar = (n: NodoDeArbol) => {
    n.hijos.sort((a, b) => Number(b.esCarpeta) - Number(a.esCarpeta) || a.nombre.localeCompare(b.nombre, 'es'))
    n.hijos.forEach(ordenar)
  }
  ordenar(raiz)
  return raiz.hijos
}

/** Un ejemplo del patrón con los nombres de los campos, para el encabezado de la vista previa. */
export const patronEnTexto = (nivel: NivelDeCarpeta): string => nivel.partes.map((p) => (p.tipo === 'campo' ? `[${CAMPOS_DE_NOMBRE.find((c) => c.id === p.campo)?.etiqueta}]` : p.tipo === 'columna' ? `[Excel: ${p.columna}]` : p.tipo === 'dato' ? `[${p.etiqueta}]` : p.texto)).join(valorDeSeparador(nivel.separador))

// ---------- Lo que lleva el paquete ----------

/** `Paquete_Auditoria_PEB_2026-12-18`: lleva la gerencia elegida (o PEB) y la fecha de hoy. */
export const nombreDelPaquete = (rutaDeGerencia: string, hoy: string): string => `Paquete_Auditoria_${nombreSeguro(rutaDeGerencia.replace(/\//g, '-'), 'PEB')}_${hoy}`

export const folios = (documentos: readonly Documento[]): number => documentos.reduce((s, d) => s + (d.pdf?.paginas ?? d.cantidadPaginas ?? 0), 0)

/** Cuántas carpetas distintas tendrá el paquete. */
export const carpetasDelPaquete = (rutas: Iterable<string>): number => new Set([...rutas].map((r) => r.split('/').slice(0, -1).join('/')).filter(Boolean)).size

export const ENCABEZADOS_DEL_INDICE = ['Código de documento', 'Código de barras', 'Descripción', 'Categoría', 'Tipo documental', 'Gerencia', 'Solicitud', 'Origen', 'Etapa', 'Fecha del documento', 'Páginas', 'Carpeta de proceso', 'Ruta en el ZIP', 'PDF incluido'] as const

/** Una fila del índice maestro por documento. `ruta` vacía si no se pudo incluir su PDF. */
export function filaDelIndice(d: Documento, ctx: ContextoDeDescarga, ruta: string, incluido: boolean): (string | number)[] {
  return [
    d.codigoDocumento ?? '',
    d.codigoBarras,
    d.titulo,
    valorDelCampo('categoria', d, ctx),
    valorDelCampo('tipo', d, ctx),
    valorDelCampo('gerencia', d, ctx),
    valorDelCampo('solicitud', d, ctx),
    valorDelCampo('origen', d, ctx),
    valorDelCampo('etapa', d, ctx),
    d.fechaDocumento ?? '',
    d.pdf?.paginas ?? d.cantidadPaginas,
    valorDelCampo('carpetaProceso', d, ctx),
    incluido ? ruta : '',
    incluido ? 'Sí' : 'No (sin PDF en este computador)',
  ]
}

export interface DatosDeCaratula {
  paquete: string
  motivo: string
  quien: string
  fecha: string
  total: number
  incluidos: number
}

export function caratulaDeEntrega(d: DatosDeCaratula): string {
  return [
    'ACTA DE ENTREGA DE DOCUMENTOS',
    '==============================',
    `Paquete: ${d.paquete}.zip`,
    `Fecha: ${d.fecha}`,
    `Preparado por: ${d.quien}`,
    `Motivo / auditoría: ${d.motivo.trim() || 'No indicado'}`,
    '',
    `Documentos seleccionados: ${d.total}`,
    `PDF incluidos en el paquete: ${d.incluidos}`,
    `Sin PDF disponible (solo figuran en el índice): ${d.total - d.incluidos}`,
    '',
    'El detalle de cada documento está en 00_Indice_Maestro_Documentos.xlsx.',
    '',
  ].join('\r\n')
}

// ---------- Nombres de archivo automáticos por tipo documental (como el prototipo de Mariela) ----------

const sinTildes = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export interface ReglaDeNombre {
  archivo: NivelDeCarpeta
  /** Cuántos niveles de carpeta usa este tipo; sin indicar, los de la estructura. */
  niveles?: number
}

/**
 * El nombre de archivo que se propone para un tipo documental, antes de que alguien lo cambie:
 * Asiento Contable → AC_[Nro. de asiento]_[Código]; Fiscalización → FISC_[Orden de Servicio]_[Código];
 * Contrato Jurídico → CONTRATO_[Contrato Marco/Pedido]_[No. AJUR]; Adenda → ADENDA_[Addenda No.]_[Contrato];
 * Resumen Ejecutivo → RE_[Contrato]_[Código]; Reportes → REP_[Orden de Servicio]_[Código].
 * Se prefiere la columna del Excel que tenga ese dato; si no hay, el campo del propio tipo. Cualquier otro tipo:
 * [Tipo documental]_[primera columna del Excel]_[Código]. Si la primera carpeta es el contrato, los de contrato van en ella.
 */
export function reglaDeNombrePorDefecto(subtipo: string, columnasDelExcel: readonly string[], camposDelTipo: readonly { id: string; nombre: string }[], niveles: readonly NivelDeCarpeta[]): ReglaDeNombre {
  const norm = sinTildes(subtipo)
  const columnaCon = (claves: string[]): string => columnasDelExcel.find((c) => claves.some((k) => sinTildes(c).includes(k))) ?? ''
  const campoDelTipo = (nombre: string) => camposDelTipo.find((c) => sinTildes(c.nombre) === sinTildes(nombre))
  const columnaAsiento = columnaCon(['asiento', 'contable'])
  const columnaOrden = columnaCon(['orden', 'servicio', 'os'])
  const columnaContrato = columnaCon(['contrato', 'marco', 'pedido'])
  const primera = columnasDelExcel[0] ?? ''

  const texto = (t: string): ParteDeNombre => ({ tipo: 'texto', texto: t })
  const columna = (c: string): ParteDeNombre => ({ tipo: 'columna', columna: c })
  const codigo: ParteDeNombre = { tipo: 'campo', campo: 'codigo' }
  const dato = (nombre: string): ParteDeNombre[] => {
    const campo = campoDelTipo(nombre)
    return campo ? [{ tipo: 'dato', campoId: campo.id, etiqueta: campo.nombre }] : []
  }
  const regla = (partes: ParteDeNombre[], enLaCarpetaDelContrato = false): ReglaDeNombre => {
    const nivel: NivelDeCarpeta = { partes, separador: 'guion_bajo' }
    return enLaCarpetaDelContrato && primeraCarpetaEsElContrato(niveles) ? { archivo: nivel, niveles: 1 } : { archivo: nivel }
  }

  if (norm.includes('asiento contable')) return regla([texto('AC'), ...(columnaAsiento ? [columna(columnaAsiento)] : dato('No. Asiento Contable')), codigo])
  if (norm.includes('fiscalizacion')) return regla([texto('FISC'), ...(columnaOrden ? [columna(columnaOrden)] : dato('Orden de Servicio')), codigo])
  if (norm.includes('contrato juridico') || norm.includes('contrato jur')) {
    const ajur = dato('No. AJUR')
    return regla([texto('CONTRATO'), ...(columnaContrato ? [columna(columnaContrato)] : []), ...(ajur.length > 0 ? ajur : [codigo])], true)
  }
  if (norm.includes('adenda') || norm.includes('addenda')) return regla([texto('ADENDA'), ...dato('Addenda No.'), ...(columnaContrato ? [columna(columnaContrato)] : []), codigo], true)
  if (norm.includes('resumen ejecutivo')) return regla([texto('RE'), ...(columnaContrato ? [columna(columnaContrato)] : dato('Contrato Marco/Pedido')), codigo], true)
  if (norm === 'reportes' || norm === 're') return regla([texto('REP'), ...(columnaOrden ? [columna(columnaOrden)] : primera ? [columna(primera)] : []), codigo])
  return regla([{ tipo: 'campo', campo: 'tipo' }, ...(primera ? [columna(primera)] : []), codigo])
}

/** ¿La primera carpeta del paquete es el contrato (o contrato marco/pedido)? */
function primeraCarpetaEsElContrato(niveles: readonly NivelDeCarpeta[]): boolean {
  const usados = niveles.filter((n) => n.partes.length > 0)
  if (usados.length < 2) return false
  return usados[0]!.partes.some((p) => {
    const t = sinTildes(p.tipo === 'campo' ? (CAMPOS_DE_NOMBRE.find((c) => c.id === p.campo)?.etiqueta ?? '') : p.tipo === 'columna' ? p.columna : p.tipo === 'dato' ? p.etiqueta : p.texto)
    return t.includes('contrato') || t === 'cm'
  })
}
