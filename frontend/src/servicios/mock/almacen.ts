import { conFolioDeLosPdf } from '@/modelo'
import { conEtapasCoherentes } from '@/datos/coherencia'
import { siglaDelTipo, siguienteCodigoDeDocumento } from '@/lib/tiposDocumentales'
import type { DatosEjemplo } from '@/datos'
import { ErrorServicio } from '../errores'
import { convertirRoles } from '@/modelo/permisos'

/** Lo mínimo de `localStorage` que se usa; las pruebas pasan uno propio. */
export type Almacenamiento = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const CLAVE_ALMACEN_DATOS = 'archivo-digital.datos'

/** Subir este número al cambiar la forma de los datos: lo guardado antes se descarta. */
export const VERSION_DATOS = 6

type NombreTabla = keyof DatosEjemplo

/**
 * Los datos en uso: el JSON de ejemplo más los cambios guardados en el navegador.
 * Solo se guardan las tablas que cambiaron.
 *
 * Varias pestañas comparten el mismo `localStorage`. Antes de leer o escribir se compara lo guardado
 * con lo último que se aplicó y, si otra pestaña cambió algo, se vuelve a cargar. Así dos registros
 * hechos a la vez en pestañas distintas se suman en lugar de pisarse, y los códigos únicos (como el
 * de barras) se calculan sobre los datos más recientes.
 */
const PASOS_DE_ETAPA = ['Comenzó el registro', 'Envió la solicitud a Control de Calidad', 'Envió la solicitud a Digitalización', 'Envió la solicitud al Archivo']

/** Agrega los cambios de etapa de ejemplo a las solicitudes que no tienen ninguno anotado; las trabajadas no se tocan. */
function conPasosDeEjemplo(guardado: DatosEjemplo['historial'], deEjemplo: DatosEjemplo['historial']): DatosEjemplo['historial'] {
  const esPaso = (e: DatosEjemplo['historial'][number]) => e.entidad === 'solicitud' && PASOS_DE_ETAPA.includes(e.accion)
  const conPasos = new Set(guardado.filter(esPaso).map((e) => e.entidadId))
  const faltan = deEjemplo.filter((e) => esPaso(e) && !conPasos.has(e.entidadId) && guardado.some((g) => g.entidad === 'solicitud' && g.entidadId === e.entidadId))
  if (faltan.length === 0) return guardado
  let numero = guardado.reduce((maximo, e) => Math.max(maximo, Number(e.id.slice(2)) || 0), 0)
  return [...guardado, ...faltan.map((e) => ({ ...e, id: `h-${String(++numero).padStart(5, '0')}` }))]
}

const PDF_DE_PRUEBA = /^(014230106|014230107|014230108|014230139)\.pdf$/

/** Quita lo que dejó la prueba de la carga masiva, que se retiró: sus PDF de menos de 2 KB y sus líneas del historial. */
function sinPdfDePrueba(datos: DatosEjemplo) {
  const deLaPrueba = new Set(datos.documentos.filter((d) => d.pdf && PDF_DE_PRUEBA.test(d.pdf.nombre) && d.pdf.tamano < 2000).map((d) => d.id))
  if (deLaPrueba.size === 0) return
  datos.documentos = datos.documentos.map((d) => (deLaPrueba.has(d.id) ? { ...d, pdf: null, estado: d.estado === 'en_digitalizacion' ? 'por_digitalizar' : d.estado } : d))
  datos.historial = datos.historial.filter((e) => !(e.entidad === 'documento' && deLaPrueba.has(e.entidadId) && /^(Cargó|Reemplazó) el PDF/.test(e.accion)))
}

/** Los tipos que venían escritos todo en mayúsculas, como se muestran ahora. */
const NOMBRES_EN_NORMAL: [string, string][] = [
  ['INFORMACION CONFIDENCIAL', 'Información Confidencial'],
  ['ASIENTO CONTABLE', 'Asiento Contable'],
  ['PUBLICIDAD Y MARCA', 'Publicidad y Marca'],
]

function conNombresSinMayusculas(tipos: DatosEjemplo['tiposDocumentales']): DatosEjemplo['tiposDocumentales'] {
  const normal = (texto: string) => NOMBRES_EN_NORMAL.reduce((t, [antes, ahora]) => t.replace(antes, ahora), texto)
  return tipos.map((t) => ({ ...t, nombre: normal(t.nombre), ...(t.grupo ? { grupo: normal(t.grupo) } : {}), ...(t.subtipo ? { subtipo: normal(t.subtipo) } : {}) }))
}

/** Las cajas guardadas con los procesos de antes (DIG, AC, descarte…) quedan en uno de los dos archivos. */
function conSoloDosArchivos(cajas: DatosEjemplo['cajas']): DatosEjemplo['cajas'] {
  const archivo = (valor: string) => (valor === 'CE' ? ('CE' as const) : ('AI' as const))
  return cajas.map((c) => {
    const proceso = archivo(c.proceso)
    const anterior = c.procesoAnterior ? archivo(c.procesoAnterior) : null
    return { ...c, proceso, procesoAnterior: anterior === proceso ? null : anterior }
  })
}

/** «Archivo Externo» pasó a llamarse «Archivo Final» y «Cocido» estaba mal escrito: se corrige en los textos guardados, sin tocar los nombres de los campos. */
function conCosidoConS<T>(valor: T): T {
  if (typeof valor === 'string') return valor.replace(/Archivo Externo/g, 'Archivo Final').replace(/Caja Externa/g, 'Caja de Archivo Final').replace(/\bCocid(o|os)\b/g, 'Cosid$1').replace(/\bcocid(o|os)\b/g, 'cosid$1') as T
  if (Array.isArray(valor)) return valor.map(conCosidoConS) as T
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, conCosidoConS(v)])) as T
  return valor
}

/**
 * Una caja no mezcla gerencias. Las que en los datos de ejemplo figuraban de una y guardaban documentos de otra (y ninguno de
 * la suya) pasan a la de sus documentos.
 */
function conLaGerenciaDeSusDocumentos(cajas: DatosEjemplo['cajas'], documentos: DatosEjemplo['documentos']): DatosEjemplo['cajas'] {
  return cajas.map((caja) => {
    const suyas = new Set(documentos.filter((d) => d.cajaId === caja.id && d.estado !== 'anulado' && !d.despachoExterno && !d.sinCaja && !d.cajasPorEtapa).map((d) => d.gerenciaId))
    const [unica] = suyas
    return suyas.size === 1 && unica !== caja.gerenciaId ? { ...caja, gerenciaId: unica! } : caja
  })
}

export class Almacen {
  private datosActuales: DatosEjemplo
  private readonly base: DatosEjemplo
  private readonly almacenamiento: Almacenamiento | null
  private modificadas = new Set<NombreTabla>()
  /** El texto guardado que se aplicó por última vez. */
  private ultimoLeido: string | null = null
  private enTransaccion = false

  constructor(base: DatosEjemplo, almacenamiento: Almacenamiento | null) {
    this.base = base
    this.almacenamiento = almacenamiento
    this.datosActuales = { ...base }
    this.sincronizar()
  }

  get datos(): DatosEjemplo {
    if (!this.enTransaccion) this.sincronizar()
    return this.datosActuales
  }

  /** Aplica lo guardado si cambió desde la última vez. */
  private sincronizar() {
    if (!this.almacenamiento) return
    let guardado: string | null
    try {
      guardado = this.almacenamiento.getItem(CLAVE_ALMACEN_DATOS) ?? null
    } catch {
      return
    }
    if (guardado === this.ultimoLeido) return
    this.datosActuales = { ...this.base }
    this.modificadas = new Set()
    this.ultimoLeido = guardado
    if (!guardado) return
    try {
      const { version, tablas } = JSON.parse(guardado) as { version: number; tablas: Partial<DatosEjemplo> }
      if (version !== VERSION_DATOS) return this.olvidarGuardado()
      for (const nombre of Object.keys(tablas) as NombreTabla[]) {
        if (!(nombre in this.base)) continue
        Object.assign(this.datosActuales, { [nombre]: tablas[nombre] })
        this.modificadas.add(nombre)
      }
      // Los usuarios guardados con los roles de antes pasan a Supervisor o Administrador, sin subir la versión de los datos.
      // Ya no existe el formato «mixto»: lo guardado con él pasa a «físico».
      if (tablas.solicitudes) {
        this.datosActuales.solicitudes = tablas.solicitudes.map((s) => ((s.formato as string) === 'mixto' ? { ...s, formato: 'fisico' as const } : s))
      }
      if (tablas.usuarios) {
        this.datosActuales.usuarios = tablas.usuarios.map((u) => ({ ...u, roles: convertirRoles(u.roles) }))
      }
      // Los documentos guardados antes de que el sistema les diera su código DOC-AAA-0000 lo reciben al cargar, sin pedir restablecer los datos.
      if (tablas.documentos) {
        this.datosActuales.documentos = conCodigosDeDocumento(tablas.documentos, this.datosActuales.tiposDocumentales)
      }
      // Las solicitudes de ejemplo no tenían anotados sus cambios de etapa: se completan sin pedir restablecer.
      if (tablas.historial) this.datosActuales.historial = conPasosDeEjemplo(tablas.historial, this.base.historial)
      sinPdfDePrueba(this.datosActuales)
      // Lo cargado antes de que el folio sumara las páginas de los PDF se pone al día al leer.
      if (tablas.documentos) this.datosActuales.documentos = conFolioDeLosPdf(this.datosActuales.documentos, this.datosActuales.solicitudes)
      for (const nombre of ['historial', 'documentos', 'contenedores', 'tiposContenedor'] as const) {
        if (tablas[nombre]) Object.assign(this.datosActuales, { [nombre]: conCosidoConS(this.datosActuales[nombre]) })
      }
      // Los tipos de carpeta guardados antes de tener tipos documentales permitidos los reciben al cargar, sin subir la versión.
      if (tablas.tiposDeCarpeta) {
        this.datosActuales.tiposDeCarpeta = tablas.tiposDeCarpeta.map((t) => ({ ...t, tiposPermitidos: t.tiposPermitidos ?? this.base.tiposDeCarpeta.find((b) => b.id === t.id)?.tiposPermitidos ?? [] }))
      }
      if (tablas.cajas) this.datosActuales.cajas = conSoloDosArchivos(this.datosActuales.cajas)
      if (tablas.cajas || tablas.documentos) this.datosActuales.cajas = conLaGerenciaDeSusDocumentos(this.datosActuales.cajas, this.datosActuales.documentos)
      if (tablas.tiposDocumentales) this.datosActuales.tiposDocumentales = conNombresSinMayusculas(this.datosActuales.tiposDocumentales)
      // Lo guardado antes podía mezclar etapas dentro de una solicitud: se acomoda al cargar, sin pedir restablecer.
      if ((tablas.documentos || tablas.solicitudes) && sinMezclaDeEtapas(this.base)) Object.assign(this.datosActuales, conEtapasCoherentes(this.datosActuales.solicitudes, this.datosActuales.documentos))
    } catch {
      // Lo guardado está dañado: se vuelve a los datos de ejemplo.
      this.olvidarGuardado()
    }
  }

  private olvidarGuardado() {
    this.datosActuales = { ...this.base }
    this.modificadas = new Set()
    this.ultimoLeido = null
    try {
      this.almacenamiento?.removeItem(CLAVE_ALMACEN_DATOS)
    } catch {
      // Sin almacenamiento disponible no hay nada que olvidar.
    }
  }

  /**
   * Aplica cambios a todo o nada: si algo falla, incluido guardar, los datos
   * quedan como estaban. `cambio` debe reemplazar las tablas, no modificarlas.
   */
  transaccion<R>(tablas: readonly NombreTabla[], cambio: () => R): R {
    this.sincronizar()
    const anterior = this.datosActuales
    const modificadasAntes = new Set(this.modificadas)
    this.datosActuales = { ...anterior }
    this.enTransaccion = true
    try {
      const resultado = cambio()
      for (const nombre of tablas) this.modificadas.add(nombre)
      this.guardar()
      return resultado
    } catch (error) {
      this.datosActuales = anterior
      this.modificadas = modificadasAntes
      throw error
    } finally {
      this.enTransaccion = false
    }
  }

  private guardar() {
    if (!this.almacenamiento) return
    const tablas = Object.fromEntries([...this.modificadas].map((nombre) => [nombre, this.datosActuales[nombre]]))
    const texto = JSON.stringify({ version: VERSION_DATOS, tablas })
    try {
      this.almacenamiento.setItem(CLAVE_ALMACEN_DATOS, texto)
    } catch {
      throw new ErrorServicio('sin_almacenamiento', 'No se pudo guardar el cambio en este navegador. No se aplicó.')
    }
    this.ultimoLeido = texto
  }

  /** Vuelve a los datos de ejemplo originales. */
  restablecer() {
    this.olvidarGuardado()
  }
}

/** A los documentos que no tienen código se les da el siguiente de su sigla, en el orden en que se registraron. Los adjuntos no llevan. */
/** ¿Los datos de partida ya respetan que cada solicitud esté en una sola etapa? Solo entonces se acomoda lo guardado. */
function sinMezclaDeEtapas(base: DatosEjemplo): boolean {
  const { solicitudes, documentos } = conEtapasCoherentes(base.solicitudes, base.documentos)
  return solicitudes.every((s, i) => s === base.solicitudes[i]) && documentos.every((d, i) => d === base.documentos[i])
}

function conCodigosDeDocumento(documentos: DatosEjemplo['documentos'], tipos: DatosEjemplo['tiposDocumentales']): DatosEjemplo['documentos'] {
  const codigos: (string | null)[] = documentos.map((d) => d.codigoDocumento)
  const nuevos = new Map<string, string>()
  for (const documento of [...documentos].sort((a, b) => a.id.localeCompare(b.id))) {
    if (documento.codigoDocumento || documento.documentoPadreId) continue
    const tipo = tipos.find((t) => t.id === documento.tipoDocumentalId)
    if (!tipo) continue
    const codigo = siguienteCodigoDeDocumento(siglaDelTipo(tipo), codigos)
    codigos.push(codigo)
    nuevos.set(documento.id, codigo)
  }
  return nuevos.size === 0 ? documentos : documentos.map((d) => (nuevos.has(d.id) ? { ...d, codigoDocumento: nuevos.get(d.id)! } : d))
}
