import {
  claveCampoPropio,
  CONTROL_DE_TIPO_DE_DATO,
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
  /** Valor con el que aparece en un documento nuevo. */
  porDefecto?: string
}

/** Los campos del tipo en el orden del catálogo (los datos de la contratación y los propios van mezclados). */
export function descriptoresDelTipo(tipo: TipoDocumental | undefined, campos: readonly Campo[]): DescriptorCampo[] {
  if (!tipo) return []
  const base: Ordenado[] = tipo.camposBase.map((c, indice) => {
    const definicion = DEFINICION_CAMPOS_BASE[c.campo]
    return {
      orden: c.orden ?? indice - 1000,
      clave: c.campo,
      etiqueta: c.etiqueta ?? definicion.etiqueta,
      control: definicion.tipo === 'texto' ? 'texto' : definicion.tipo,
      obligatorio: c.obligatorio,
      identificador: c.identificador,
      opciones: [],
      ...(definicion.ejemplo ? { ejemplo: definicion.ejemplo } : {}),
      // El OCR entrega el proveedor por su código y por el nombre de su empresa.
      clavesOcr: c.campo === 'proveedorId' ? ['proveedor', 'proveedorEmpresa'] : [c.campo],
    }
  })
  const propios: Ordenado[] = tipo.campos
    .flatMap((c) => {
      const campo = campos.find((x) => x.id === c.campoId)
      if (!campo) return []
      return [
        {
          orden: c.orden,
          clave: claveCampoPropio(campo.id),
          etiqueta: campo.nombre,
          control: CONTROL_DE_TIPO_DE_DATO[campo.tipoDato],
          obligatorio: c.obligatorio,
          identificador: c.identificador,
          opciones: campo.opciones ?? [],
          clavesOcr: campo.clavesOcr ?? [campo.id],
          ...(campo.porDefecto !== undefined ? { porDefecto: campo.porDefecto } : {}),
        },
      ]
    })
  return [...base, ...propios].sort((a, b) => a.orden - b.orden).map(({ orden: _orden, ...descriptor }) => descriptor)
}

type Ordenado = DescriptorCampo & { orden: number }
