import { URL_OCR_POR_DEFECTO } from '../ocr/ocr-real'
import {
  CODIGOS_ERROR_LIMPIEZA,
  ErrorLimpieza,
  type CodigoErrorLimpieza,
  type EscaneoSubido,
  type LimpiezaService,
  type OperacionCorreccion,
  type PaginaInsertada,
  type PaginaLimpiada,
  type VersionImagen,
} from './contrato'

export const MENSAJE_SIN_SERVICIO_LIMPIEZA = 'El servicio de limpieza no está activo. Inícialo con «npm run dev:todo».'

// Subir un escaneo grande y limpiar una página son lentos; consultar la salud, no.
const TIEMPO_SUBIDA_MS = 10 * 60 * 1000
const TIEMPO_PAGINA_MS = 3 * 60 * 1000
const TIEMPO_SALUD_MS = 2500

interface Opciones {
  url?: string
  /** Se puede reemplazar en las pruebas. */
  fetch?: typeof globalThis.fetch
}

const esCodigoConocido = (codigo: unknown): codigo is CodigoErrorLimpieza =>
  typeof codigo === 'string' && (CODIGOS_ERROR_LIMPIEZA as readonly string[]).includes(codigo)

async function errorDe(respuesta: Response): Promise<ErrorLimpieza> {
  const cuerpo = (await respuesta.json().catch(() => null)) as { codigo?: unknown; mensaje?: unknown } | null
  const mensaje = typeof cuerpo?.mensaje === 'string' ? cuerpo.mensaje : 'El servicio de limpieza no pudo procesar esta página.'
  return new ErrorLimpieza(esCodigoConocido(cuerpo?.codigo) ? cuerpo.codigo : 'error_interno', mensaje)
}

/** Cliente del servicio local de limpieza. Ningún escaneo sale de este computador. */
export class LimpiezaReal implements LimpiezaService {
  private readonly url: string
  private readonly pedir: typeof globalThis.fetch

  constructor({ url = URL_OCR_POR_DEFECTO, fetch: pedir }: Opciones = {}) {
    this.url = url.replace(/\/$/, '')
    this.pedir = pedir ?? ((...argumentos) => globalThis.fetch(...argumentos))
  }

  async disponible(): Promise<boolean> {
    try {
      const respuesta = await this.pedir(`${this.url}/salud`, { signal: AbortSignal.timeout(TIEMPO_SALUD_MS) })
      if (!respuesta.ok) return false
      const cuerpo = (await respuesta.json()) as { limpieza?: boolean }
      return cuerpo.limpieza === true
    } catch {
      return false
    }
  }

  async subirEscaneo(documentoId: string, archivos: readonly File[], senal?: AbortSignal): Promise<EscaneoSubido> {
    const formulario = new FormData()
    formulario.append('documentoId', documentoId)
    for (const archivo of archivos) formulario.append('archivos', archivo, archivo.name)
    const cuerpo = await this.enviar(`${this.url}/escaneos`, { method: 'POST', body: formulario }, TIEMPO_SUBIDA_MS, senal)
    const respuesta = cuerpo as Partial<EscaneoSubido> | null
    if (!respuesta || typeof respuesta.totalPaginas !== 'number' || typeof respuesta.hashArchivo !== 'string') {
      throw new ErrorLimpieza('error_interno', 'El servicio de limpieza devolvió una respuesta que no se puede interpretar.')
    }
    return {
      escaneo: Number(respuesta.escaneo),
      nombreArchivo: String(respuesta.nombreArchivo),
      tipo: respuesta.tipo === 'imagenes' ? 'imagenes' : 'pdf',
      hashArchivo: respuesta.hashArchivo,
      totalPaginas: respuesta.totalPaginas,
    }
  }

  async limpiarPagina(documentoId: string, indice: number, senal?: AbortSignal): Promise<PaginaLimpiada> {
    const formulario = new FormData()
    formulario.append('documentoId', documentoId)
    formulario.append('pagina', String(indice))
    return this.paginaDe(await this.enviar(`${this.url}/limpiar`, { method: 'POST', body: formulario }, TIEMPO_PAGINA_MS, senal))
  }

  async corregir(documentoId: string, indice: number, operacion: OperacionCorreccion, senal?: AbortSignal): Promise<PaginaLimpiada> {
    const { operacion: nombre, ...parametros } = operacion
    const cuerpo = JSON.stringify({ documentoId, pagina: indice, operacion: nombre, parametros })
    return this.paginaDe(
      await this.enviar(`${this.url}/corregir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo }, TIEMPO_PAGINA_MS, senal),
    )
  }

  async reemplazarPagina(documentoId: string, indice: number, archivo: File, senal?: AbortSignal): Promise<PaginaLimpiada> {
    const formulario = new FormData()
    formulario.append('documentoId', documentoId)
    formulario.append('pagina', String(indice))
    formulario.append('archivo', archivo, archivo.name)
    return this.paginaDe(await this.enviar(`${this.url}/reemplazar`, { method: 'POST', body: formulario }, TIEMPO_SUBIDA_MS, senal))
  }

  async restaurarPaginaAnterior(documentoId: string, indice: number, senal?: AbortSignal): Promise<PaginaLimpiada> {
    const formulario = new FormData()
    formulario.append('documentoId', documentoId)
    formulario.append('pagina', String(indice))
    return this.paginaDe(await this.enviar(`${this.url}/restaurar_anterior`, { method: 'POST', body: formulario }, TIEMPO_PAGINA_MS, senal))
  }

  async insertarPagina(documentoId: string, posicion: number, archivo: File, senal?: AbortSignal): Promise<PaginaInsertada> {
    const formulario = new FormData()
    formulario.append('documentoId', documentoId)
    formulario.append('posicion', String(posicion))
    formulario.append('archivo', archivo, archivo.name)
    const cuerpo = await this.enviar(`${this.url}/insertar`, { method: 'POST', body: formulario }, TIEMPO_SUBIDA_MS, senal)
    const pagina = cuerpo as Partial<PaginaInsertada> | null
    if (!pagina || typeof pagina.indice !== 'number' || typeof pagina.indiceNuevo !== 'number') {
      throw new ErrorLimpieza('error_interno', 'El servicio de limpieza devolvió una respuesta que no se puede interpretar.')
    }
    return pagina as PaginaInsertada
  }

  urlImagen(documentoId: string, indice: number, version: VersionImagen, hash?: string | null): string {
    const sufijo = hash ? `?v=${hash.slice(0, 16)}` : ''
    return `${this.url}/paginas/${encodeURIComponent(documentoId)}/${indice}/${version}${sufijo}`
  }

  private paginaDe(cuerpo: unknown): PaginaLimpiada {
    const pagina = cuerpo as Partial<PaginaLimpiada> | null
    if (!pagina || typeof pagina.indice !== 'number' || !Array.isArray(pagina.razones)) {
      throw new ErrorLimpieza('error_interno', 'El servicio de limpieza devolvió una respuesta que no se puede interpretar.')
    }
    return pagina as PaginaLimpiada
  }

  private async enviar(url: string, init: RequestInit, tiempoMs: number, senal?: AbortSignal): Promise<unknown> {
    const limite = AbortSignal.timeout(tiempoMs)
    let respuesta: Response
    try {
      respuesta = await this.pedir(url, { ...init, signal: senal ? AbortSignal.any([senal, limite]) : limite })
    } catch {
      if (senal?.aborted) throw new ErrorLimpieza('cancelado', 'Se canceló la limpieza.')
      throw new ErrorLimpieza('servicio_no_disponible', MENSAJE_SIN_SERVICIO_LIMPIEZA)
    }
    if (!respuesta.ok) throw await errorDe(respuesta)
    return respuesta.json().catch(() => null)
  }
}
