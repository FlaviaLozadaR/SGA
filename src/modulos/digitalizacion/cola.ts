import type { Actor, Id } from '@/modelo'
import { ErrorLimpieza, type Servicios } from '@/servicios'

/** Cuántos documentos se limpian a la vez: la limpieza usa mucho el procesador. */
export const MAXIMO_EN_PARALELO = 2

/** En qué está el trabajo de un documento. Solo existe mientras el trabajo está en marcha o esperando. */
export type FaseTrabajo = 'esperando' | 'subiendo' | 'limpiando' | 'cancelando'

export interface ProgresoDeDocumento {
  documentoId: Id
  fase: FaseTrabajo
  /** Páginas ya procesadas (limpias, dudosas o con error) de las que tocan en este trabajo. */
  hechas: number
  total: number
  /** Página del escaneo que se está limpiando ahora. */
  paginaActual: number | null
}

type Origen = { tipo: 'subir'; archivos: readonly File[] } | { tipo: 'reintentar' }

interface Trabajo extends ProgresoDeDocumento {
  origen: Origen
  actor: Actor
  control: AbortController
}

type Dependencias = Pick<Servicios, 'limpieza' | 'digitalizacion' | 'paginas'>

/**
 * La cola de digitalización: limpia en segundo plano, página por página, hasta `maximoEnParalelo` documentos a
 * la vez. No parte nada: un documento largo se limpia entero. Solo habla con el servicio de limpieza y con el
 * repositorio; las reglas (estados, permisos, auditoría) están en el repositorio.
 *
 * Los trabajos viven en memoria: si se recarga la página, un documento que estaba «limpiando» queda sin trabajo
 * y la pantalla lo muestra como interrumpido, con la opción de reintentar.
 */
export class ColaLimpieza {
  private readonly trabajos = new Map<Id, Trabajo>()
  private readonly escuchas = new Set<() => void>()
  /** Último motivo por el que falló un documento antes de empezar (por ejemplo, el servicio no responde). */
  private readonly fallos = new Map<Id, string>()
  private enMarcha = 0
  private instantanea: readonly ProgresoDeDocumento[] = []
  private inactivos: Array<() => void> = []

  constructor(
    private readonly dependencias: Dependencias,
    private readonly maximoEnParalelo = MAXIMO_EN_PARALELO,
  ) {}

  // ---------- Lo que ven las pantallas ----------

  suscribir = (escucha: () => void): (() => void) => {
    this.escuchas.add(escucha)
    return () => this.escuchas.delete(escucha)
  }

  /** Cambia de identidad solo cuando algo cambió: sirve para `useSyncExternalStore`. */
  obtenerInstantanea = (): readonly ProgresoDeDocumento[] => this.instantanea

  progreso(documentoId: Id): ProgresoDeDocumento | undefined {
    return this.instantanea.find((p) => p.documentoId === documentoId)
  }

  fallo(documentoId: Id): string | undefined {
    return this.fallos.get(documentoId)
  }

  olvidarFallo(documentoId: Id) {
    if (this.fallos.delete(documentoId)) this.avisar()
  }

  // ---------- Lo que se le pide ----------

  /** Sube el escaneo de un documento y lo limpia. Si ya hay un trabajo para ese documento, no hace nada. */
  encolarEscaneo(documentoId: Id, archivos: readonly File[], actor: Actor) {
    this.poner(documentoId, { tipo: 'subir', archivos }, actor)
  }

  /** Vuelve a limpiar las páginas que fallaron o quedaron sin limpiar. */
  encolarReintento(documentoId: Id, actor: Actor) {
    this.poner(documentoId, { tipo: 'reintentar' }, actor)
  }

  /** Detiene la limpieza. Lo ya limpio se conserva; el documento queda «con error: cancelada». */
  cancelar(documentoId: Id) {
    const trabajo = this.trabajos.get(documentoId)
    if (!trabajo) return
    if (trabajo.fase === 'esperando') {
      // Todavía no empezó: no hay nada guardado que deshacer.
      this.trabajos.delete(documentoId)
      this.avisar()
      return
    }
    trabajo.fase = 'cancelando'
    trabajo.control.abort()
    this.avisar()
  }

  /** Para las pruebas: se cumple cuando no queda nada en marcha ni esperando. */
  alTerminar(): Promise<void> {
    if (this.trabajos.size === 0) return Promise.resolve()
    return new Promise((resolver) => this.inactivos.push(resolver))
  }

  // ---------- Por dentro ----------

  private poner(documentoId: Id, origen: Origen, actor: Actor) {
    if (this.trabajos.has(documentoId)) return
    this.fallos.delete(documentoId)
    this.trabajos.set(documentoId, { documentoId, fase: 'esperando', hechas: 0, total: 0, paginaActual: null, origen, actor, control: new AbortController() })
    this.avisar()
    this.avanzar()
  }

  private avanzar() {
    for (const trabajo of this.trabajos.values()) {
      if (this.enMarcha >= this.maximoEnParalelo) return
      if (trabajo.fase !== 'esperando') continue
      this.enMarcha += 1
      trabajo.fase = trabajo.origen.tipo === 'subir' ? 'subiendo' : 'limpiando'
      this.avisar()
      void this.ejecutar(trabajo).finally(() => {
        this.enMarcha -= 1
        this.trabajos.delete(trabajo.documentoId)
        this.avisar()
        this.avanzar()
        if (this.trabajos.size === 0) {
          for (const resolver of this.inactivos.splice(0)) resolver()
        }
      })
    }
  }

  private avisar() {
    this.instantanea = [...this.trabajos.values()].map(({ documentoId, fase, hechas, total, paginaActual }) => ({ documentoId, fase, hechas, total, paginaActual }))
    for (const escucha of this.escuchas) escucha()
  }

  private async ejecutar(trabajo: Trabajo) {
    const { limpieza, digitalizacion, paginas } = this.dependencias
    const { documentoId, actor, control } = trabajo
    let iniciada = false
    try {
      let porLimpiar: number[]
      if (trabajo.origen.tipo === 'subir') {
        const subido = await limpieza.subirEscaneo(documentoId, trabajo.origen.archivos, control.signal)
        await digitalizacion.iniciarLimpieza(
          documentoId,
          { numero: subido.escaneo, nombreArchivo: subido.nombreArchivo, tipo: subido.tipo, hashArchivo: subido.hashArchivo, totalPaginas: subido.totalPaginas },
          actor,
        )
        iniciada = true
        porLimpiar = Array.from({ length: subido.totalPaginas }, (_, i) => i + 1)
      } else {
        // El reintento deja las páginas que fallaron como pendientes; solo esas se vuelven a limpiar.
        const actuales = await paginas.listar({ filtros: { documentoId }, tamanoPagina: 5000 })
        await digitalizacion.reintentarLimpieza(documentoId, actor)
        iniciada = true
        porLimpiar = actuales.elementos
          .filter((p) => !p.eliminada && (p.estadoLimpieza === 'pendiente' || p.estadoLimpieza === 'error'))
          .map((p) => p.indice ?? p.numero)
          .sort((a, b) => a - b)
      }
      trabajo.fase = 'limpiando'
      trabajo.total = porLimpiar.length
      this.avisar()

      for (const indice of porLimpiar) {
        if (control.signal.aborted) break
        trabajo.paginaActual = indice
        this.avisar()
        try {
          const pagina = await limpieza.limpiarPagina(documentoId, indice, control.signal)
          await digitalizacion.registrarPagina(
            documentoId,
            {
              indice,
              estado: pagina.dudosa ? 'dudosa' : 'limpia',
              confianza: pagina.confianza,
              razones: pagina.razones,
              hashOriginal: pagina.hashOriginal,
              hashLimpia: pagina.hashLimpia,
            },
            actor,
          )
        } catch (error) {
          if (control.signal.aborted) break
          const sinServicio = error instanceof ErrorLimpieza && error.codigo === 'servicio_no_disponible'
          await digitalizacion.registrarPagina(documentoId, { indice, estado: 'error', motivoError: mensajeDe(error) }, actor)
          // Sin servicio, las demás páginas fallarían igual: se detiene. Con una página mala, se sigue con las otras.
          if (sinServicio) {
            trabajo.hechas += 1
            break
          }
        }
        trabajo.hechas += 1
        trabajo.paginaActual = null
        this.avisar()
      }

      if (control.signal.aborted) await digitalizacion.cancelarLimpieza(documentoId, actor)
      else await digitalizacion.terminarLimpieza(documentoId, actor)
    } catch (error) {
      if (iniciada) {
        // El documento ya estaba en limpieza: queda «con error» con el motivo, y se puede reintentar.
        await digitalizacion.cancelarLimpieza(documentoId, actor, control.signal.aborted ? undefined : mensajeDe(error)).catch(() => undefined)
      } else if (!control.signal.aborted) {
        // No llegó a empezar (por ejemplo, el servicio no responde): el documento sigue «por digitalizar».
        this.fallos.set(documentoId, mensajeDe(error))
      }
    }
  }
}

function mensajeDe(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Ocurrió un problema al limpiar este documento.'
}
