import type { ClaveCampo } from '@/modelo'
import type { DescriptorCampo } from './campos'
import { leerValor, type ValoresFormulario } from './formulario'

/** Lo que pasa con los campos del formulario al cambiar el tipo documental. */
export interface PlanDeCambioDeTipo {
  /** Campos del tipo anterior que el nuevo no tiene: se vacían. */
  vaciar: ClaveCampo[]
  /** Etiquetas de los campos que se vaciarán y tenían datos escritos: de eso se avisa. */
  perdidos: string[]
  /** Campos del tipo nuevo que empiezan con su valor por defecto. */
  porDefecto: { clave: ClaveCampo; valor: string }[]
}

type Valores = Pick<ValoresFormulario, 'valoresCampos' | 'numeroPedido' | 'numeroBoletin' | 'detalleBoletin' | 'ges' | 'contratoMarco' | 'proveedorId' | 'fechaInicio' | 'fechaFinal'>

/**
 * Los campos del tipo anterior se reemplazan por los del nuevo. Los que tienen los dos (por ejemplo, la fecha de
 * inicio) conservan lo escrito. Un campo con solo su valor por defecto, o una casilla sin marcar, no cuenta como
 * «datos escritos».
 */
export function planearCambioDeTipo(actuales: readonly DescriptorCampo[], nuevos: readonly DescriptorCampo[], valores: Valores): PlanDeCambioDeTipo {
  const clavesNuevas = new Set(nuevos.map((d) => d.clave))
  const salen = actuales.filter((d) => !clavesNuevas.has(d.clave))
  const perdidos = salen
    .filter((d) => {
      const valor = leerValor(valores, d.clave).trim()
      return valor !== '' && valor !== 'false' && valor !== d.porDefecto
    })
    .map((d) => d.etiqueta)
  const porDefecto = nuevos.flatMap((d) =>
    d.porDefecto !== undefined && leerValor(valores, d.clave).trim() === '' ? [{ clave: d.clave, valor: d.porDefecto }] : [],
  )
  return { vaciar: salen.map((d) => d.clave), perdidos, porDefecto }
}
