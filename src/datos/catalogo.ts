import type { Campo, CampoBase, CampoBaseDeTipo, CampoDeTipo, ClaseDocumento, Id, TipoCampo, TipoDocumental } from '@/modelo'
import { CAMPOS_BASE } from '@/modelo'

/**
 * El catálogo real del SGA vive en UN solo archivo, `catalogo-sga.json`, que se amplía copiando el formato de un
 * bloque. Aquí se convierte a las estructuras que usa el sistema (tipos documentales y campos).
 */

export type ControlCatalogo = TipoCampo | 'proveedor'

export interface EntradaCampo {
  etiqueta: string
  control: ControlCatalogo
  obligatorio?: boolean
  identificador?: boolean
  /** Lo liga a uno de los datos fijos del documento (pedido, contrato marco, proveedor, fechas). */
  base?: CampoBase
  /** Nombre de una de las listas reutilizables. */
  lista?: string
  /** Opciones propias, si no usa una lista reutilizable. */
  opciones?: string[]
  porDefecto?: string
  clavesOcr?: string[]
  comentario?: string
}

export interface EntradaTipo {
  id: Id
  nombre: string
  clase?: ClaseDocumento | null
  plantillaOcr?: string
  comentario?: string
  campos: EntradaCampo[]
}

export interface ListaReutilizable {
  opciones: string[]
  porDefecto?: string
}

export interface CatalogoSga {
  comentario: string
  /** Gerencias a las que aplican todos los tipos (el real no los restringe por gerencia). */
  gerenciaIds: Id[]
  listas: Record<string, ListaReutilizable>
  tipos: EntradaTipo[]
}

/** «Código de Proveedor» → `codigo-de-proveedor`: sin tildes, en minúsculas y con guiones. */
export function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** El id de un campo propio sale de su etiqueta: el mismo nombre en dos tipos es el mismo campo. */
export const idDeCampo = (etiqueta: string): Id => `c-${slug(etiqueta)}`

export interface CatalogoConvertido {
  tiposDocumentales: TipoDocumental[]
  campos: Campo[]
}

const mismasOpciones = (a?: string[], b?: string[]) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function construirCatalogo(catalogo: CatalogoSga): CatalogoConvertido {
  const campos = new Map<Id, Campo>()
  const idsDeTipos = new Set<Id>()

  const tiposDocumentales = catalogo.tipos.map((tipo): TipoDocumental => {
    if (idsDeTipos.has(tipo.id)) throw new Error(`Catálogo: el tipo «${tipo.nombre}» repite el id ${tipo.id}.`)
    idsDeTipos.add(tipo.id)

    const camposBase: CampoBaseDeTipo[] = []
    const camposPropios: CampoDeTipo[] = []

    tipo.campos.forEach((entrada, indice) => {
      const orden = indice + 1
      if (entrada.base) {
        if (!(CAMPOS_BASE as readonly string[]).includes(entrada.base)) {
          throw new Error(`Catálogo: «${entrada.etiqueta}» (${tipo.nombre}) usa un campo base desconocido: ${entrada.base}.`)
        }
        if (camposBase.some((c) => c.campo === entrada.base)) {
          throw new Error(`Catálogo: el tipo «${tipo.nombre}» repite el campo base ${entrada.base}.`)
        }
        camposBase.push({
          campo: entrada.base,
          obligatorio: entrada.obligatorio ?? false,
          identificador: entrada.identificador ?? false,
          etiqueta: entrada.etiqueta,
          orden,
        })
        return
      }

      const lista = entrada.lista ? catalogo.listas[entrada.lista] : undefined
      if (entrada.lista && !lista) throw new Error(`Catálogo: «${entrada.etiqueta}» (${tipo.nombre}) usa una lista que no existe: ${entrada.lista}.`)
      if (entrada.control === 'lista' && !lista && !entrada.opciones) {
        throw new Error(`Catálogo: «${entrada.etiqueta}» (${tipo.nombre}) es una lista sin opciones.`)
      }
      if (entrada.control === 'proveedor') throw new Error(`Catálogo: el selector de proveedor se liga al campo base proveedorId («${entrada.etiqueta}»).`)

      const id = idDeCampo(entrada.etiqueta)
      const porDefecto = entrada.porDefecto ?? lista?.porDefecto
      const opciones = entrada.opciones ?? lista?.opciones
      const nuevo: Campo = {
        id,
        nombre: entrada.etiqueta,
        tipo: entrada.control as TipoCampo,
        catalogo: 'SGA',
        ...(opciones ? { opciones: [...opciones] } : {}),
        ...(porDefecto !== undefined ? { porDefecto } : {}),
        ...(entrada.clavesOcr ? { clavesOcr: [...entrada.clavesOcr] } : {}),
      }
      const existente = campos.get(id)
      if (existente) {
        const igual =
          existente.tipo === nuevo.tipo &&
          mismasOpciones(existente.opciones, nuevo.opciones) &&
          existente.porDefecto === nuevo.porDefecto &&
          mismasOpciones(existente.clavesOcr, nuevo.clavesOcr)
        if (!igual) throw new Error(`Catálogo: «${entrada.etiqueta}» se define distinto en dos tipos (${tipo.nombre}).`)
      } else {
        campos.set(id, nuevo)
      }
      if (camposPropios.some((c) => c.campoId === id)) throw new Error(`Catálogo: el tipo «${tipo.nombre}» repite el campo «${entrada.etiqueta}».`)
      camposPropios.push({ campoId: id, orden, obligatorio: entrada.obligatorio ?? false, cargaMasiva: false, identificador: entrada.identificador ?? false })
    })

    return {
      id: tipo.id,
      nombre: tipo.nombre,
      clase: tipo.clase ?? null,
      gerenciaIds: [...catalogo.gerenciaIds],
      camposBase,
      campos: camposPropios,
      plantillaOcr: tipo.plantillaOcr ?? null,
      ...(tipo.comentario ? { comentario: tipo.comentario } : {}),
    }
  })

  return { tiposDocumentales, campos: [...campos.values()] }
}
