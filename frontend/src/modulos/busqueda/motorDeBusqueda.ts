import { idsConSubareas } from '@/lib/gerencias'
import { normalizarTexto } from '@/lib/texto'
import { grupoDe } from '@/lib/tiposDocumentales'
import { ETIQUETAS_FORMATO_SOLICITUD, ETIQUETAS_SEGURIDAD } from '@/lib/etiquetas'
import { rutaGerencia } from '@/lib/gerencias'
import { ETIQUETAS_PROCESO_DE_CAJA, hesDelDocumento, type Caja, type Documento, type FormatoSolicitud, type Gerencia, type Id, type Proveedor, type Solicitud, type TipoDocumental, type Usuario } from '@/modelo'
import { etapaDelDocumento } from '../administracion/repositorio'
import { cajaActualDe } from '../cajas/contenidoDeCaja'
import { ETAPAS, type Etapa } from '../inicio/etapas'
import { anioDeGestion, textoBusquedaDoc } from './busqueda'

/**
 * El buscador: un solo cuadro que mira los datos del documento y lo que dice por dentro, con filtros que se pueden combinar y
 * que nunca son obligatorios. Lo mejor que coincide sale primero.
 */

export interface FiltrosDelBuscador {
  texto: string
  gerenciaId: Id | ''
  /** El Tipo documental, con todos sus subtipos. */
  tipo: string
  anio: string
  /** Fechas en ISO (aaaa-mm-dd), ambas incluidas. */
  desde: string
  hasta: string
  etapa: Etapa | ''
  origen: FormatoSolicitud | ''
  /** Uno de los subtipos del Tipo documental elegido: el id del tipo. */
  subtipo: string
}

export const SIN_FILTROS: FiltrosDelBuscador = {
  texto: '',
  gerenciaId: '',
  tipo: '',
  anio: '',
  desde: '',
  hasta: '',
  etapa: '',
  origen: '',
  subtipo: '',
}

export interface DatosDelBuscador {
  documentos: readonly Documento[]
  solicitudes: readonly Solicitud[]
  /** Lo que dice cada documento por dentro, por id. */
  contenidos: Readonly<Record<Id, string>>
  gerencias: readonly Gerencia[]
  tiposDocumentales: readonly TipoDocumental[]
  proveedores: readonly Proveedor[]
  cajas: readonly Caja[]
  usuarios: readonly Pick<Usuario, 'id' | 'nombre'>[]
}

export interface Hallazgo {
  documento: Documento
  solicitud: Solicitud | undefined
  etapa: Etapa
  puntos: number
  /** El trozo del contenido donde está lo buscado, cuando alguna palabra se encontró ahí. */
  fragmento: string | null
  /** Dónde más coincidió lo escrito (estado, fecha, ubicación…), para que se entienda por qué salió. */
  coincideEn: string[]
}

export type Orden = 'relevancia' | 'recientes' | 'antiguos' | 'titulo'

/** Palabras que no dicen nada de lo que se busca. */
const VACIAS = new Set(['a', 'al', 'con', 'de', 'del', 'donde', 'el', 'en', 'la', 'las', 'lo', 'los', 'o', 'para', 'por', 'que', 'se', 'un', 'una', 'y'])

/** «inspecciones» también encuentra «inspección», y «contratos», «contrato». */
const raiz = (palabra: string) => (palabra.length > 5 && /[^aeiou]es$/.test(palabra) ? palabra.slice(0, -2) : palabra.length > 4 && palabra.endsWith('s') ? palabra.slice(0, -1) : palabra)

/** Los rótulos que se ven en pantalla («Empresa:», «Estado», «Contrato:»): si se escriben junto con el dato, no cuentan como algo que buscar. */
const ROTULOS = new Set(['empresa', 'contrato', 'ubicacion', 'solicita', 'solicitud', 'documento', 'codigo', 'cod', 'gerencia', 'propietaria', 'estado', 'origen', 'tipo', 'ficha', 'coincide'])

export function palabrasBuscadas(texto: string): string[] {
  // Se puede escribir o pegar el texto tal como se ve: sin separadores («·», «:», «|») ni signos a los lados.
  const todas = normalizarTexto(texto)
    .split(/\s+/)
    .map((p) => p.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter(Boolean)
  const utiles = todas.filter((p) => !VACIAS.has(p) && !ROTULOS.has(p))
  return (utiles.length > 0 ? utiles : todas).map(raiz)
}

export const numeroDeContrato = (d: Documento): string => [d.contratoMarco, d.numeroPedido, d.valoresCampos['c-no-ajur']].filter(Boolean).join(' · ')

export const empresaDe = (d: Documento, proveedores: readonly Proveedor[]): string => proveedores.find((p) => p.id === d.proveedorId)?.empresa ?? ''

export const fechaDe = (d: Documento): string => (d.fechaDocumento ?? d.fechaRegistro).slice(0, 10)

/** El trozo del texto alrededor de la primera palabra encontrada. */
export function fragmentoDe(contenido: string, palabras: readonly string[], largo = 150): string | null {
  const plano = normalizarTexto(contenido)
  const posiciones = palabras.map((p) => plano.indexOf(p)).filter((i) => i >= 0)
  if (posiciones.length === 0) return null
  const desde = Math.max(0, Math.min(...posiciones) - 50)
  const inicio = desde === 0 ? 0 : contenido.indexOf(' ', desde) + 1
  const corte = contenido.length <= inicio + largo ? contenido.length : contenido.lastIndexOf(' ', inicio + largo)
  return `${inicio > 0 ? '…' : ''}${contenido.slice(inicio, corte)}${corte < contenido.length ? '…' : ''}`
}

/** Parte un texto en trozos y dice cuáles coinciden, para resaltarlos. No distingue tildes ni mayúsculas. */
export function trozosResaltados(texto: string, palabras: readonly string[]): { texto: string; coincide: boolean }[] {
  const letras = [...texto]
  // Cada letra sin tilde ocupa una posición, igual que en el original.
  const plano = letras.map((l) => normalizarTexto(l) || l).join('')
  const marcado = letras.map(() => false)
  if (plano.length === letras.length) {
    for (const palabra of palabras) {
      for (let i = plano.indexOf(palabra); i >= 0; i = plano.indexOf(palabra, i + 1)) marcado.fill(true, i, i + palabra.length)
    }
  }
  const trozos: { texto: string; coincide: boolean }[] = []
  letras.forEach((letra, i) => {
    const ultimo = trozos.at(-1)
    if (ultimo && ultimo.coincide === marcado[i]) ultimo.texto += letra
    else trozos.push({ texto: letra, coincide: marcado[i]! })
  })
  return trozos
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** Una fecha escrita de las formas en que la gente la busca: 01/12/2026, 2026-12-01, «diciembre» y el año. */
export function fechaParaBuscar(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  if (!m) return ''
  return `${m[3]}/${m[2]}/${m[1]} ${m[1]}-${m[2]}-${m[3]} ${MESES[Number(m[2]) - 1] ?? ''} ${m[1]}`
}

export const nombreDeEtapa = (etapa: Etapa) => ETAPAS.find((e) => e.id === etapa)?.titulo.slice(4) ?? ''
/** Palabras con las que también se dice cada estado. */
export const SINONIMOS_DE_ETAPA: Record<Etapa, string> = {
  recoleccion: 'por recoger pendiente de retiro',
  ingreso: 'recibido recibida mesa de archivo',
  procesamiento: 'produccion borrador catalogacion registro',
  calidad: 'revision verificacion qa',
  digitalizacion: 'escaneo por digitalizar',
  archivo: 'publicado archivado disponible',
}

/** `conContenido: false` busca solo en los datos del documento, sin mirar lo que dice por dentro. */
export function buscar(filtros: FiltrosDelBuscador, datos: DatosDelBuscador, orden: Orden = 'relevancia', { conContenido = true }: { conContenido?: boolean } = {}): Hallazgo[] {
  const palabras = palabrasBuscadas(filtros.texto)
  const frase = normalizarTexto(filtros.texto.trim())
  const gerencias = filtros.gerenciaId ? idsConSubareas(filtros.gerenciaId, datos.gerencias) : null
  const delTipo = filtros.tipo ? new Set(datos.tiposDocumentales.filter((t) => grupoDe(t) === filtros.tipo).map((t) => t.id)) : null
  const solicitudDe = new Map(datos.solicitudes.map((s) => [s.id, s]))

  const hallazgos = datos.documentos.flatMap((documento): Hallazgo[] => {
    const solicitud = solicitudDe.get(documento.solicitudId)
    const etapa = etapaDelDocumento(documento, solicitud)
    if (!etapa) return []
    const fecha = fechaDe(documento)
    if (gerencias && !gerencias.has(documento.gerenciaId)) return []
    if (delTipo && !delTipo.has(documento.tipoDocumentalId)) return []
    if (filtros.anio && anioDeGestion(documento) !== filtros.anio) return []
    if (filtros.desde && fecha < filtros.desde) return []
    if (filtros.hasta && fecha > filtros.hasta) return []
    if (filtros.etapa && etapa !== filtros.etapa) return []
    if (filtros.origen && documento.formato !== filtros.origen) return []
    if (filtros.subtipo && documento.tipoDocumentalId !== filtros.subtipo) return []

    if (palabras.length === 0) return [{ documento, solicitud, etapa, puntos: 0, fragmento: null, coincideEn: [] }]

    const tipo = datos.tiposDocumentales.find((t) => t.id === documento.tipoDocumentalId)
    const gerencia = datos.gerencias.find((g) => g.id === documento.gerenciaId)
    const titulo = normalizarTexto(documento.titulo)
    const codigos = normalizarTexto(`${documento.codigoBarras} ${documento.codigoDocumento ?? ''} ${solicitud?.codigoGenerico ?? ''} ${numeroDeContrato(documento)} ${hesDelDocumento(documento) ?? ''}`)
    const contenido = conContenido ? (datos.contenidos[documento.id] ?? '') : ''
    const dentro = normalizarTexto(contenido)
    const actual = cajaActualDe(documento, datos.cajas)
    const nombreDe = (id: Id | null | undefined) => datos.usuarios.find((u) => u.id === id)?.nombre ?? ''

    // Cada grupo es algo donde se puede buscar: con su nombre, para decir dónde coincidió, y lo que vale una coincidencia ahí.
    const grupos: { nombre: string; texto: string; valor: number }[] = [
      { nombre: 'Estado', valor: 3, texto: normalizarTexto(`${nombreDeEtapa(etapa)} ${SINONIMOS_DE_ETAPA[etapa]}`) },
      { nombre: 'Fecha', valor: 3, texto: normalizarTexto([documento.fechaDocumento, documento.fechaRegistro, solicitud?.fechaRecepcion].map(fechaParaBuscar).join(' ')) },
      { nombre: 'Origen', valor: 2, texto: normalizarTexto(`${ETIQUETAS_FORMATO_SOLICITUD[documento.formato]} ${documento.formato}`) },
      { nombre: 'Gerencia', valor: 2, texto: normalizarTexto(`${rutaGerencia(documento.gerenciaId, datos.gerencias)} ${gerencia?.nombre ?? ''}`) },
      { nombre: 'Tipo documental', valor: 2, texto: normalizarTexto(`${tipo?.nombre ?? ''} ${tipo?.grupo ?? ''} ${tipo?.subtipo ?? ''}`) },
      {
        nombre: 'Ubicación',
        valor: 2,
        texto: normalizarTexto(actual ? `${ETIQUETAS_PROCESO_DE_CAJA[actual.caja.proceso]} caja ${actual.caja.numero} ${actual.contenedor} ${actual.caja.ubicacion}` : documento.formato === 'digital' ? 'repositorio digital' : 'sin caja todavia'),
      },
      { nombre: 'Personas', valor: 2, texto: normalizarTexto(`${solicitud?.solicitante ?? ''} ${nombreDe(solicitud?.responsableId)} ${nombreDe(documento.gestorId)}`) },
      { nombre: 'Seguridad', valor: 1, texto: normalizarTexto(`${ETIQUETAS_SEGURIDAD[documento.nivelSeguridad] ?? ''} ${solicitud?.observaciones ?? ''}`) },
      { nombre: 'Datos del documento', valor: 2, texto: normalizarTexto(`${textoBusquedaDoc(documento, datos)} ${anioDeGestion(documento)}`) },
    ]

    let puntos = 0
    const coincideEn = new Set<string>()
    for (const palabra of palabras) {
      let suyos = (titulo.includes(palabra) ? 5 : 0) + (codigos.includes(palabra) ? 4 : 0) + (dentro.includes(palabra) ? 1 : 0)
      for (const g of grupos) {
        if (!g.texto.includes(palabra)) continue
        suyos += g.valor
        // Estos dos ya se ven resaltados en la fila; los demás se anotan.
        if (g.nombre !== 'Datos del documento') coincideEn.add(g.nombre)
      }
      // Todas las palabras tienen que estar en algún lado.
      if (suyos === 0) return []
      puntos += suyos
    }
    // La frase tal cual vale más que las palabras sueltas.
    if (palabras.length > 1 && (titulo.includes(frase) || dentro.includes(frase))) puntos += 6

    return [{ documento, solicitud, etapa, puntos, fragmento: fragmentoDe(contenido, palabras), coincideEn: [...coincideEn] }]
  })

  const recientes = (a: Hallazgo, b: Hallazgo) => fechaDe(b.documento).localeCompare(fechaDe(a.documento)) || b.documento.id.localeCompare(a.documento.id)
  return hallazgos.sort(
    orden === 'recientes'
      ? recientes
      : orden === 'antiguos'
        ? (a, b) => recientes(b, a)
        : orden === 'titulo'
          ? (a, b) => a.documento.titulo.localeCompare(b.documento.titulo, 'es')
          : (a, b) => b.puntos - a.puntos || recientes(a, b),
  )
}

/** Los que son parte del mismo documento: su documento principal y sus adjuntos. */
export function relacionados(documento: Documento, documentos: readonly Documento[]): Documento[] {
  const principal = documento.documentoPadreId ?? documento.id
  return documentos.filter((d) => d.id !== documento.id && d.estado !== 'anulado' && (d.id === principal || d.documentoPadreId === principal))
}

/** Cuántos otros documentos tienen el mismo contrato marco. El número de pedido no cuenta: se repite y no identifica un expediente. */
export function delMismoContrato(documento: Documento, documentos: readonly Documento[]): number {
  if (!documento.contratoMarco) return 0
  return documentos.filter((d) => d.id !== documento.id && d.estado !== 'anulado' && d.contratoMarco === documento.contratoMarco).length
}
