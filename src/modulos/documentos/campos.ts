import {
  claveCampoPropio,
  DEFINICION_CAMPOS_BASE,
  type Campo,
  type ClaveCampo,
  type TipoDocumental,
} from '@/modelo'

export type ControlCampo = 'texto' | 'numero' | 'casilla' | 'lista' | 'fecha' | 'proveedor'

/** Un campo del formulario que depende del tipo documental, ya con su etiqueta, orden y obligatoriedad. */
export interface DescriptorCampo {
  clave: ClaveCampo
  etiqueta: string
  control: ControlCampo
  obligatorio: boolean
  /** Si coincide con el de otro documento (junto con los demás identificadores), se avisa de un posible duplicado. */
  identificador: boolean
  opciones: string[]
  ejemplo?: string
  /** Claves con las que el OCR entrega este dato. */
  clavesOcr: string[]
}

/** Los campos del tipo, en orden: primero los datos de la contratación y luego los propios del tipo. */
export function descriptoresDelTipo(tipo: TipoDocumental | undefined, campos: readonly Campo[]): DescriptorCampo[] {
  if (!tipo) return []
  const base: DescriptorCampo[] = tipo.camposBase.map((c) => {
    const definicion = DEFINICION_CAMPOS_BASE[c.campo]
    return {
      clave: c.campo,
      etiqueta: definicion.etiqueta,
      control: definicion.tipo === 'texto' ? 'texto' : definicion.tipo,
      obligatorio: c.obligatorio,
      identificador: c.identificador,
      opciones: [],
      ...(definicion.ejemplo ? { ejemplo: definicion.ejemplo } : {}),
      // El OCR entrega el proveedor por su código y por el nombre de su empresa.
      clavesOcr: c.campo === 'proveedorId' ? ['proveedor', 'proveedorEmpresa'] : [c.campo],
    }
  })
  const propios: DescriptorCampo[] = [...tipo.campos]
    .sort((a, b) => a.orden - b.orden)
    .flatMap((c) => {
      const campo = campos.find((x) => x.id === c.campoId)
      if (!campo) return []
      return [
        {
          clave: claveCampoPropio(campo.id),
          etiqueta: campo.nombre,
          control: campo.tipo,
          obligatorio: c.obligatorio,
          identificador: c.identificador,
          opciones: campo.opciones ?? [],
          clavesOcr: [campo.id],
        },
      ]
    })
  return [...base, ...propios]
}
