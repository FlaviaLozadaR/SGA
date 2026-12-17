import { puede, esSupervisor } from './permisos'
import { normalizarTexto } from '@/lib/texto'
import type { TipoDocumental } from './administracion'
import type { FechaISO, Id, NivelSeguridad } from './comunes'
import { NIVELES_SEGURIDAD } from './comunes'
import { puedeCambiarEstado, type Documento, type EstadoDocumento } from './flujo'
import type { Actor, Solicitud } from './solicitud'
import { solicitudSegunDocumento } from './reparto'

/**
 * Reglas del registro de documentos, en un solo lugar: lo que consultan las pantallas para avisar
 * y el repositorio para rechazar. Los formatos de pedido, HES o contrato marco no se validan: salen
 * de los datos de ejemplo y no están confirmados.
 */

// ---------- Campos base ----------

export const CAMPOS_BASE = [
  'numeroPedido',
  'numeroBoletin',
  'detalleBoletin',
  'ges',
  'contratoMarco',
  'proveedorId',
  'fechaInicio',
  'fechaFinal',
] as const
export type CampoBase = (typeof CAMPOS_BASE)[number]

export interface DefinicionCampoBase {
  etiqueta: string
  tipo: 'texto' | 'numero' | 'proveedor' | 'fecha'
  /** Solo orienta a quien escribe; no se valida. */
  ejemplo?: string
}

export const DEFINICION_CAMPOS_BASE: Record<CampoBase, DefinicionCampoBase> = {
  numeroPedido: { etiqueta: 'Número de pedido', tipo: 'numero', ejemplo: '4500123456' },
  numeroBoletin: { etiqueta: 'Número de boletín', tipo: 'texto', ejemplo: 'BM-2417' },
  detalleBoletin: { etiqueta: 'Detalle del boletín', tipo: 'texto' },
  ges: { etiqueta: 'HES', tipo: 'numero', ejemplo: '1000001909' },
  contratoMarco: { etiqueta: 'Contrato marco', tipo: 'numero', ejemplo: '2024017' },
  proveedorId: { etiqueta: 'Proveedor', tipo: 'proveedor' },
  fechaInicio: { etiqueta: 'Fecha de inicio', tipo: 'fecha' },
  fechaFinal: { etiqueta: 'Fecha final', tipo: 'fecha' },
}

/** Clave de un campo del formulario: un campo base o uno propio del tipo, `valoresCampos.<id>`. */
export type ClaveCampo = CampoBase | `valoresCampos.${string}`

export const claveCampoPropio = (campoId: Id): ClaveCampo => `valoresCampos.${campoId}`
export const esCampoPropio = (clave: string): clave is `valoresCampos.${string}` => clave.startsWith('valoresCampos.')
export const idDeCampoPropio = (clave: `valoresCampos.${string}`): Id => clave.slice('valoresCampos.'.length)

// ---------- Datos que escribe quien registra ----------

export const VERSIONES_DOCUMENTO = ['original', 'copia'] as const

/** Las etapas en las que se anota la caja donde está un documento físico. */
export const ETAPAS_DE_CAJA = ['ingreso', 'produccion', 'calidad', 'digitalizacion', 'archivo'] as const
export type EtapaDeCaja = (typeof ETAPAS_DE_CAJA)[number]
export const FORMATOS_DOCUMENTO = ['fisico', 'digital'] as const

/** Lo que se guarda al registrar. El código de barras, el gestor y la fecha de registro los pone el sistema. */
export interface DatosDocumento {
  solicitudId: Id
  /** Si es un adjunto, el documento del que depende. */
  documentoPadreId: Id | null
  codigoDocumento: string | null
  titulo: string
  fechaDocumento: FechaISO | null
  folio: string | null
  observaciones: string | null
  version: 'original' | 'copia'
  seDigitaliza: boolean
  seEscanea: boolean
  gerenciaId: Id
  tipoDocumentalId: Id
  numeroPedido: string | null
  numeroBoletin: string | null
  detalleBoletin: string | null
  ges: string | null
  contratoMarco: string | null
  proveedorId: Id | null
  fechaInicio: FechaISO | null
  fechaFinal: FechaISO | null
  valoresCampos: Record<Id, string>
  tema: string | null
  formato: 'fisico' | 'digital'
  nivelSeguridad: NivelSeguridad
  cajaId: Id | null
  contenedor: string | null
  cantidadPaginas: number
  motivoDuplicado: string | null
  /** Documento físico: el número de caja donde estuvo o está en cada etapa. Es una anotación; la caja con la que se trabaja es `cajaId`. */
  cajasPorEtapa?: Partial<Record<string, string>>
  /** El contenedor (número de cosido) dentro de cada caja, con las mismas claves. */
  contenedoresPorEtapa?: Partial<Record<string, string>>
}

// ---------- Estados y permisos ----------

/**
 * El HES del documento. El SGA lo llama HES; en los datos puede estar en el campo propio del tipo (`c-hes`) o, en los
 * documentos más antiguos, en el dato fijo `ges`. Es el mismo dato: se muestra con un solo nombre.
 */
export function hesDelDocumento(doc: Pick<Documento, 'valoresCampos' | 'ges'>): string | null {
  return doc.valoresCampos['c-hes'] || doc.ges || null
}

/**
 * Registrado, pero todavía sin llegar a Calidad: sus datos se pueden corregir sin cambiar su estado. Como ya está registrado,
 * cada corrección debe dejarlo completo, igual que al registrarlo.
 */
export const ESTADOS_DE_CORRECCION: readonly EstadoDocumento[] = ['por_digitalizar', 'en_digitalizacion']

/**
 * Un documento se edita mientras es borrador, mientras está registrado pero sin llegar a Calidad, o cuando Calidad lo
 * devolvió por un error de datos. En Calidad (y después) ya no: allí decide Calidad.
 */
export const ESTADOS_EDITABLES: readonly EstadoDocumento[] = ['borrador', 'observado_datos', ...ESTADOS_DE_CORRECCION]

/** Una solicitud admite documentos desde que ingresa (ya recogida, si es física) hasta que empieza a cerrarse. */
const ESTADOS_SOLICITUD_QUE_ADMITEN_DOCUMENTOS = ['recibida', 'asignada', 'en_proceso', 'en_calidad', 'en_digitalizacion'] as const

/** El estado al que pasa un documento al registrarse. `null` si ya no se puede registrar. */
export function estadoTrasRegistrar(estado: EstadoDocumento): EstadoDocumento | null {
  if (estado === 'borrador') return 'por_digitalizar'
  // Calidad lo devolvió por un error de datos: corregido, vuelve a Calidad.
  if (estado === 'observado_datos') return 'en_calidad'
  return null
}

/** Todo cambio de estado del registro debe estar permitido por el flujo. */
export function transicionDeRegistroValida(estado: EstadoDocumento): boolean {
  const destino = estadoTrasRegistrar(estado)
  return destino !== null && puedeCambiarEstado(estado, destino)
}

export function motivoNoPuedeRegistrarEn(solicitud: Solicitud, actor: Actor): string | null {
  if (!puede('crear_documentos', actor.rol)) {
    return 'Solo un Supervisor, un Auxiliar o el Administrador puede crear documentos.'
  }
  // En Control de Calidad solo verifican y corrigen los Supervisores (todos, a la vez si hace falta).
  if (solicitud.estado === 'en_calidad' && !esSupervisor(actor.rol)) return `${solicitud.codigoGenerico} está en Control de Calidad: solo la revisan los Supervisores.`
  // El administrador cataloga en las demás etapas. Una cancelada no admite nada.
  if (actor.rol === 'administrador' && solicitud.estado !== 'cancelada') return null
  if (!(ESTADOS_SOLICITUD_QUE_ADMITEN_DOCUMENTOS as readonly string[]).includes(solicitud.estado)) {
    return `${solicitud.codigoGenerico} está ${solicitud.estado === 'cancelada' ? 'cancelada' : solicitud.estado === 'en_digitalizacion' || solicitud.estado === 'completada' ? 'cerrada al registro' : solicitud.formato === 'fisico' && solicitud.estado === 'enviada' ? 'todavía en Recolección (se registran documentos cuando se recoge y pasa a Ingreso)' : 'a la espera de que se le asigne un responsable'}: ya no admite documentos nuevos.`
  }
  return null
}

/** `null` si se puede; si no, por qué. Con `documento` nulo se pregunta por crear uno nuevo. */
export function motivoNoPermitidoDocumento(documento: Documento | null, entera: Solicitud, actor: Actor): string | null {
  // En una solicitud repartida manda la etapa de este documento.
  const solicitud = solicitudSegunDocumento(entera, documento)
  const motivo = motivoNoPuedeRegistrarEn(solicitud, actor)
  if (motivo) return motivo
  if (documento && documento.solicitudId !== solicitud.id) return 'El documento no pertenece a esta solicitud.'
  if (!documento && (solicitud.estado === 'en_calidad' || solicitud.estado === 'en_digitalizacion')) {
    return `${solicitud.codigoGenerico} está en ${solicitud.estado === 'en_calidad' ? 'Control de Calidad' : 'Digitalización'}: ya no admite documentos nuevos.`
  }
  // En Control de Calidad corrige quien revisa, aunque la solicitud todavía figure en otra etapa por sus otros documentos.
  const editableEnCalidad = documento?.estado === 'en_calidad' && esSupervisor(actor.rol)
  if (documento && !ESTADOS_EDITABLES.includes(documento.estado) && !editableEnCalidad) {
    return 'Este documento ya no se puede editar: solo se edita hasta que llega a Calidad (borrador, por digitalizar o en digitalización) o si Calidad lo devolvió por un error de datos.'
  }
  return null
}

// ---------- Código de barras ----------

export const FORMATO_CODIGO_BARRAS = /^\d{9}$/
const MAXIMO_CODIGO_BARRAS = 999_999_999

/** El siguiente código de 9 dígitos, mayor que todos los existentes. Nunca se escribe a mano. */
export function siguienteCodigoBarras(existentes: readonly string[]): string {
  const mayor = existentes.reduce((maximo, codigo) => (FORMATO_CODIGO_BARRAS.test(codigo) ? Math.max(maximo, Number(codigo)) : maximo), 0)
  if (mayor >= MAXIMO_CODIGO_BARRAS) throw new Error('Se agotaron los códigos de barras de 9 dígitos.')
  return String(mayor + 1).padStart(9, '0')
}

// ---------- Contenedor ----------

/** El contenedor es una referencia dentro de la caja (carpeta, anillado, sobre, CD…), no un estante. */
export const formatearContenedor = (tipo: string, numero: string) => `${tipo.trim()} ${numero.trim()}`.trim()

export function leerContenedor(texto: string | null): { tipo: string; numero: string } {
  const limpio = (texto ?? '').trim()
  const coincidencia = /^(.*?)\s+(\S+)$/.exec(limpio)
  return coincidencia ? { tipo: coincidencia[1] ?? '', numero: coincidencia[2] ?? '' } : { tipo: limpio, numero: '' }
}

// ---------- Validación ----------

const vacio = (valor: string | null | undefined) => (valor ?? '').trim() === ''

/** Lo mínimo para guardar un borrador: saber de qué tipo y de qué gerencia es. */
export function problemasParaGuardar(datos: DatosDocumento, tipo: TipoDocumental | undefined): string[] {
  const problemas: string[] = []
  if (!tipo) problemas.push('Elige el tipo documental.')
  if (vacio(datos.gerenciaId)) problemas.push('Elige la gerencia.')
  if (!(NIVELES_SEGURIDAD as readonly string[]).includes(datos.nivelSeguridad)) problemas.push('Elige el nivel de seguridad.')
  if (datos.cantidadPaginas < 0 || !Number.isInteger(datos.cantidadPaginas)) problemas.push('La cantidad de páginas debe ser un número entero.')
  if (datos.fechaInicio && datos.fechaFinal && datos.fechaInicio > datos.fechaFinal) {
    problemas.push('La fecha de inicio no puede ser posterior a la fecha final.')
  }
  return problemas
}

/** Que los datos del documento estén completos: título y los campos obligatorios de su tipo (sin pedir caja, contenedor ni páginas). */
export function problemasDeLosDatos(
  datos: DatosDocumento,
  tipo: TipoDocumental | undefined,
  nombreCampo: (campoId: Id) => string = (campoId) => campoId,
): string[] {
  const problemas = problemasParaGuardar(datos, tipo)
  if (vacio(datos.titulo)) problemas.push('Escribe el título del documento.')
  if (tipo) {
    for (const base of tipo.camposBase) {
      if (base.obligatorio && vacio(datos[base.campo] as string | null)) {
        problemas.push(`Completa «${base.etiqueta ?? DEFINICION_CAMPOS_BASE[base.campo].etiqueta}».`)
      }
    }
    for (const campo of tipo.campos) {
      if (campo.obligatorio && vacio(datos.valoresCampos[campo.campoId])) {
        problemas.push(`Completa «${nombreCampo(campo.campoId)}».`)
      }
    }
  }
  return problemas
}

/** Todo lo que debe estar completo para registrar. */
export function problemasParaRegistrar(
  datos: DatosDocumento,
  tipo: TipoDocumental | undefined,
  nombreCampo: (campoId: Id) => string = (campoId) => campoId,
): string[] {
  const problemas = problemasDeLosDatos(datos, tipo, nombreCampo)
  if (!datos.cajaId) problemas.push('Elige o crea la caja donde va el documento.')
  if (vacio(datos.contenedor)) problemas.push('Indica el contenedor dentro de la caja.')
  if (datos.cantidadPaginas < 1) problemas.push('Indica cuántas páginas tiene el documento.')
  return problemas
}

// ---------- Caja y contenedor de un documento físico ----------

/** Dónde puede estar la caja de un documento físico: la de trabajo (Producción, Calidad y Digitalización) y las de cada destino de archivo. */
export const CLAVES_DE_CAJA = ['trabajo', 'archivo_intermedio', 'custodia_externa'] as const
export type ClaveDeCaja = (typeof CLAVES_DE_CAJA)[number]

export const TITULOS_DE_CAJA: Record<ClaveDeCaja, string> = {
  trabajo: 'Producción / Control de Calidad / Digitalización',
  archivo_intermedio: 'Archivo Intermedio',
  custodia_externa: 'Custodia Externa',
}

export interface CajaYContenedor {
  caja: string
  /** El número de cosido dentro de la caja. */
  contenedor: string
}

export type CajasDelDocumento = Partial<Record<ClaveDeCaja, CajaYContenedor>>

/**
 * Cada etapa de trabajo anota su caja y su contenedor, que pueden ser los mismos o no. La clave `trabajo` guarda lo último
 * anotado: es donde está el papel hoy.
 */
export const ETAPAS_DE_TRABAJO = ['produccion', 'calidad', 'digitalizacion'] as const
export type EtapaDeTrabajo = (typeof ETAPAS_DE_TRABAJO)[number]
export type ClaveDeAnotacion = ClaveDeCaja | EtapaDeTrabajo

/** Lo que cada etapa de trabajo anotó en esos documentos. */
export function cajasDeCadaEtapa(documentos: readonly ConCajas[]): Partial<Record<EtapaDeTrabajo, CajaYContenedor>> {
  const resultado: Partial<Record<EtapaDeTrabajo, CajaYContenedor>> = {}
  for (const etapa of ETAPAS_DE_TRABAJO) {
    const caja = documentos.map((d) => d.cajasPorEtapa?.[etapa]?.trim()).find(Boolean)
    const contenedor = documentos.map((d) => d.contenedoresPorEtapa?.[etapa]?.trim()).find(Boolean)
    if (caja || contenedor) resultado[etapa] = { caja: caja ?? '', contenedor: contenedor ?? '' }
  }
  return resultado
}

type ConCajas = Pick<Documento, 'cajasPorEtapa' | 'contenedoresPorEtapa'>

/**
 * ¿En qué contenedor de esta caja está el documento? `null` si no está en ella. Vale lo último anotado (custodia, Archivo
 * Intermedio o la caja de trabajo); los documentos sin anotación usan la caja que tienen asignada. Los números de caja se
 * reciclan: por número solo coincide una caja abierta y de la misma gerencia.
 */
export function contenedorEnCaja(
  caja: { id: Id; numero: string; gerenciaId: Id; estado: string },
  documento: ConCajas & Pick<Documento, 'cajaId' | 'contenedor' | 'gerenciaId' | 'sinCaja' | 'despachoExterno'>,
): string | null {
  const porNumero = (numero: string) => caja.estado !== 'cerrada' && caja.gerenciaId === documento.gerenciaId && numero.trim().toLowerCase() === caja.numero.toLowerCase()
  // Despachado a Archivo Final: ya no está en la caja donde estaba, sino en la externa.
  if (documento.despachoExterno) return porNumero(documento.despachoExterno.cajaExterna) ? documento.despachoExterno.contenedor.trim() : null
  if (documento.sinCaja) return null
  const anotadas = cajasDelDocumento(documento)
  const ultima = [anotadas.custodia_externa, anotadas.archivo_intermedio, anotadas.trabajo].find((c) => c?.caja.trim())
  if (ultima) return porNumero(ultima.caja) ? ultima.contenedor.trim() : null
  return documento.cajaId === caja.id ? (documento.contenedor?.trim() ?? '') : null
}

/**
 * La caja y el contenedor de cada lugar. Los documentos anotados antes del contenedor traen la caja por etapa (producción, calidad,
 * digitalización): la primera que tengan se toma como la de trabajo.
 */
export function cajasDelDocumento(documento: ConCajas): CajasDelDocumento {
  const cajas = documento.cajasPorEtapa ?? {}
  const contenedores = documento.contenedoresPorEtapa ?? {}
  const resultado: CajasDelDocumento = {}
  const deTrabajo = [cajas.trabajo, cajas.produccion, cajas.calidad, cajas.digitalizacion].find((c) => (c ?? '').trim() !== '')
  if (deTrabajo) resultado.trabajo = { caja: deTrabajo, contenedor: contenedores.trabajo ?? '' }
  for (const clave of ['archivo_intermedio', 'custodia_externa'] as const) {
    if ((cajas[clave] ?? '').trim() !== '' || (contenedores[clave] ?? '').trim() !== '') resultado[clave] = { caja: cajas[clave] ?? '', contenedor: contenedores[clave] ?? '' }
  }
  return resultado
}

/** Lo que se guarda: solo lo escrito, sin espacios sobrantes. */
export function cajasParaGuardar(cajas: Partial<Record<ClaveDeAnotacion, CajaYContenedor>>): { cajasPorEtapa: Record<string, string>; contenedoresPorEtapa: Record<string, string> } {
  const cajasPorEtapa: Record<string, string> = {}
  const contenedoresPorEtapa: Record<string, string> = {}
  for (const [clave, valor] of Object.entries(cajas) as [ClaveDeAnotacion, CajaYContenedor][]) {
    if (valor.caja.trim() !== '') cajasPorEtapa[clave] = valor.caja.trim()
    if (valor.contenedor.trim() !== '') contenedoresPorEtapa[clave] = valor.contenedor.trim()
  }
  return { cajasPorEtapa, contenedoresPorEtapa }
}

/** Lo que falta de la caja y el contenedor en `clave`, en palabras. Vacío si está completo. */
export function problemasDeLaCaja(documento: ConCajas, clave: ClaveDeCaja): string[] {
  const { caja = '', contenedor = '' } = cajasDelDocumento(documento)[clave] ?? {}
  const donde = TITULOS_DE_CAJA[clave]
  const problemas: string[] = []
  if (caja.trim() === '') problemas.push(`Indica la caja (${donde}).`)
  if (contenedor.trim() === '') problemas.push(`Indica el contenedor, que es el número de cosido (${donde}).`)
  return problemas
}

/** El folio son las hojas de la solicitud: un número entero, el mismo en todos sus documentos. */
export function problemasDelFolio(documento: Pick<Documento, 'folio'>): string[] {
  return /^[1-9]\d*$/.test((documento.folio ?? '').trim()) ? [] : ['Indica el folio: cuántas hojas tiene la solicitud (un número).']
}

/**
 * Desde que se cargan los PDF, en Digitalización, el folio sale solo: la suma de sus páginas en toda la solicitud.
 * `null` si no hay ninguno o alguno no se pudo contar (entonces queda el anotado a mano).
 */
export function folioDeLosPdf(documentos: readonly Pick<Documento, 'estado' | 'pdf'>[]): string | null {
  const conPdf = documentos.flatMap((d) => (d.estado !== 'anulado' && d.pdf ? [d.pdf.paginas] : []))
  if (conPdf.length === 0 || conPdf.some((paginas) => !paginas)) return null
  return String(conPdf.reduce<number>((suma, paginas) => suma + (paginas ?? 0), 0))
}

/** Pone en cada documento el folio que sale de los PDF de su solicitud. En las digitales, el corregido a mano manda. */
export function conFolioDeLosPdf(documentos: Documento[], solicitudes: readonly { id: string; formato: string; folioCorregido?: string | null }[]): Documento[] {
  const porSolicitud = new Map<string, string>()
  for (const id of new Set(documentos.filter((d) => d.pdf).map((d) => d.solicitudId))) {
    const solicitud = solicitudes.find((s) => s.id === id)
    if (solicitud?.formato === 'digital' && solicitud.folioCorregido) continue
    const folio = folioDeLosPdf(documentos.filter((d) => d.solicitudId === id))
    if (folio) porSolicitud.set(id, folio)
  }
  return documentos.map((d) => {
    const folio = porSolicitud.get(d.solicitudId)
    return folio && d.estado !== 'anulado' && d.folio !== folio ? { ...d, folio } : d
  })
}

/**
 * Todos los documentos de una solicitud van en la misma caja y contenedor, con el mismo folio. Esto junta lo que ya se anotó
 * en cualquiera de ellos.
 */
export function compartidoDeLaSolicitud(documentos: readonly (ConCajas & Pick<Documento, 'folio'>)[]): { cajas: CajasDelDocumento; folio: string | null } {
  const cajas: CajasDelDocumento = {}
  for (const documento of documentos) {
    for (const [clave, valor] of Object.entries(cajasDelDocumento(documento)) as [ClaveDeCaja, CajaYContenedor][]) {
      const antes = cajas[clave]
      cajas[clave] = { caja: antes?.caja || valor.caja, contenedor: antes?.contenedor || valor.contenedor }
    }
  }
  return { cajas, folio: documentos.map((d) => d.folio?.trim()).find(Boolean) ?? null }
}

/**
 * Una caja no puede tener cosas de gerencias diferentes. Mira las cajas creadas (sin cerrar) con esos números y devuelve el
 * motivo si alguna es de otra gerencia; `null` si todo está bien.
 */
export function motivoCajaDeOtraGerencia(cajas: readonly { numero: string; gerenciaId: Id; estado: string }[], numeros: readonly string[], gerenciaId: Id): string | null {
  for (const numero of numeros.map((n) => n.trim().toLowerCase()).filter(Boolean)) {
    const conEseNumero = cajas.filter((c) => c.estado !== 'cerrada' && c.numero.toLowerCase() === numero)
    if (conEseNumero.length > 0 && !conEseNumero.some((c) => c.gerenciaId === gerenciaId)) return `La caja ${conEseNumero[0]!.numero} es de otra gerencia: una caja no puede mezclar gerencias.`
  }
  return null
}

// ---------- Archivo Intermedio y Archivo Final ----------

/** Publicado y ya despachado a Archivo Final: es Archivo Final. */
export const esArchivoFinal = (documento: Pick<Documento, 'estado' | 'despachoExterno'>): boolean => documento.estado === 'publicado' && Boolean(documento.despachoExterno)

/** Publicado y todavía en las oficinas: Archivo Intermedio. */
export const esArchivoIntermedio = (documento: Pick<Documento, 'estado' | 'despachoExterno'>): boolean => documento.estado === 'publicado' && !documento.despachoExterno

/** La remesa que sigue: `REM-2026-0039` si la última del año era la 0038. */
export function siguienteRemesa(anio: string, existentes: readonly (string | null | undefined)[]): string {
  const patron = new RegExp(`^REM-${anio}-(\\d+)$`)
  const mayor = Math.max(0, ...existentes.map((r) => Number(patron.exec(r ?? '')?.[1] ?? 0)))
  return `REM-${anio}-${String(mayor + 1).padStart(4, '0')}`
}

// ---------- Duplicados ----------

/** Los campos que identifican a un documento de este tipo: si todos coinciden, puede ser un duplicado. */
export function clavesIdentificadoras(tipo: TipoDocumental): ClaveCampo[] {
  return [
    ...tipo.camposBase.filter((c) => c.identificador).map((c) => c.campo as ClaveCampo),
    ...tipo.campos.filter((c) => c.identificador).map((c) => claveCampoPropio(c.campoId)),
  ]
}

type ConValores = Pick<Documento, CampoBase | 'valoresCampos'> | Pick<DatosDocumento, CampoBase | 'valoresCampos'>

export function valorDeClave(documento: ConValores, clave: ClaveCampo): string {
  if (esCampoPropio(clave)) return documento.valoresCampos[idDeCampoPropio(clave)] ?? ''
  return (documento[clave] as string | null) ?? ''
}

/** Un documento que ya existe y coincide con el que se está registrando. */
export function encontrarDuplicados(
  candidato: ConValores & { tipoDocumentalId: Id },
  existentes: readonly Documento[],
  tipo: TipoDocumental,
  excluirId?: Id,
): Documento[] {
  const claves = clavesIdentificadoras(tipo)
  if (claves.length === 0) return []
  const valores = claves.map((clave) => normalizarTexto(valorDeClave(candidato, clave)))
  // Con un identificador vacío no hay nada que comparar: no se avisa.
  if (valores.some((valor) => valor === '')) return []
  return existentes.filter(
    (otro) =>
      otro.id !== excluirId &&
      otro.estado !== 'anulado' &&
      otro.tipoDocumentalId === candidato.tipoDocumentalId &&
      claves.every((clave, i) => normalizarTexto(valorDeClave(otro, clave)) === valores[i]),
  )
}

/** Motivos que se ofrecen al continuar con un posible duplicado. El texto de cada uno es editable. */
export const MOTIVOS_DUPLICADO = ['Es una copia', 'Es una versión distinta', 'Es un anexo del mismo trámite', 'Otro motivo'] as const

/** El PDF de un documento se llama como su código: `DOC-ITE-0506.pdf`. */
export const codigoParaElPdf = (documento: Pick<Documento, 'codigoDocumento' | 'codigoBarras'>) => documento.codigoDocumento ?? documento.codigoBarras

/** ¿El archivo se llama como el documento? No distingue mayúsculas. */
export function pdfEsDelDocumento(nombre: string, documento: Pick<Documento, 'codigoDocumento' | 'codigoBarras'>): boolean {
  return /\.pdf$/i.test(nombre) && nombre.slice(0, -4).trim().toUpperCase() === codigoParaElPdf(documento).toUpperCase()
}
