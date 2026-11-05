import type { DatosEjemplo } from '@/datos'
import { ErrorServicio } from '../errores'

/** Lo mínimo de `localStorage` que se usa; las pruebas pasan uno propio. */
export type Almacenamiento = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const CLAVE_ALMACEN_DATOS = 'archivo-digital.datos'

/** Subir este número al cambiar la forma de los datos: lo guardado antes se descarta. */
const VERSION_DATOS = 3

type NombreTabla = keyof DatosEjemplo

/**
 * Los datos en uso: el JSON de ejemplo más los cambios guardados en el navegador.
 * Solo se guardan las tablas que cambiaron.
 */
export class Almacen {
  datos: DatosEjemplo
  private readonly base: DatosEjemplo
  private readonly almacenamiento: Almacenamiento | null
  private modificadas = new Set<NombreTabla>()

  constructor(base: DatosEjemplo, almacenamiento: Almacenamiento | null) {
    this.base = base
    this.almacenamiento = almacenamiento
    this.datos = { ...base }
    this.cargar()
  }

  private cargar() {
    let guardado: string | null = null
    try {
      guardado = this.almacenamiento?.getItem(CLAVE_ALMACEN_DATOS) ?? null
      if (!guardado) return
      const { version, tablas } = JSON.parse(guardado) as { version: number; tablas: Partial<DatosEjemplo> }
      if (version !== VERSION_DATOS) return this.olvidarGuardado()
      for (const nombre of Object.keys(tablas) as NombreTabla[]) {
        if (!(nombre in this.base)) continue
        Object.assign(this.datos, { [nombre]: tablas[nombre] })
        this.modificadas.add(nombre)
      }
    } catch {
      // Lo guardado está dañado: se vuelve a los datos de ejemplo.
      this.olvidarGuardado()
    }
  }

  private olvidarGuardado() {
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
    const anterior = this.datos
    const modificadasAntes = new Set(this.modificadas)
    this.datos = { ...anterior }
    try {
      const resultado = cambio()
      for (const nombre of tablas) this.modificadas.add(nombre)
      this.guardar()
      return resultado
    } catch (error) {
      this.datos = anterior
      this.modificadas = modificadasAntes
      throw error
    }
  }

  private guardar() {
    if (!this.almacenamiento) return
    const tablas = Object.fromEntries([...this.modificadas].map((nombre) => [nombre, this.datos[nombre]]))
    try {
      this.almacenamiento.setItem(CLAVE_ALMACEN_DATOS, JSON.stringify({ version: VERSION_DATOS, tablas }))
    } catch {
      throw new ErrorServicio('sin_almacenamiento', 'No se pudo guardar el cambio en este navegador. No se aplicó.')
    }
  }

  /** Vuelve a los datos de ejemplo originales. */
  restablecer() {
    this.olvidarGuardado()
    this.modificadas.clear()
    this.datos = { ...this.base }
  }
}
