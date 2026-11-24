import type { Campo, CampoBase, CampoBaseDeTipo, CampoDeTipo, ClaseDocumento, Id, TipoCampo, TipoDocumental } from '@/modelo'
import { CAMPOS_BASE, TIPO_DE_DATO_DE_CONTROL } from '@/modelo'

/**
 * El catálogo real del SGA vive en UN solo archivo, `catalogo-sga.json`, que se amplía copiando el formato de un
 * bloque. Aquí se convierte a las estructuras que usa el sistema (tipos documentales y campos).
 */

export type ControlCatalogo = TipoCampo | 'proveedor'

export interface EntradaCampo {
  etiqueta: string
  /** Identificador interno opcional para diferenciar campos con la misma etiqueta en tipos distintos. */
  id?: string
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
  /** El Tipo documental al que pertenece este subtipo. */
  grupo?: string
  subtipo?: string
  visibleEnSelector?: boolean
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

/** El id compartido por defecto de un campo propio sale de su etiqueta. */
export const idDeCampo = (etiqueta: string): Id => `c-${slug(etiqueta)}`

/** Usa el id explícito solo cuando un tipo necesita una definición distinta para la misma etiqueta. */
export const idDeEntradaCampo = (entrada: Pick<EntradaCampo, 'id' | 'etiqueta'>): Id =>
  idDeCampo(entrada.id ?? entrada.etiqueta)

/** El id de un catálogo de campos sale de su nombre. */
export const idDeCatalogo = (nombre: string): Id => `cat-${slug(nombre)}`

/** Catálogo (grupo de campos) al que va un campo cuando no se dice otro. */
export const CATALOGO_POR_OMISION = 'Genérico'

/** A qué catálogo pertenece cada campo y cuáles datos fijos del documento son también campos (`campos-catalogos.json`). */
export interface ConfiguracionDeCampos {
  /** Etiqueta del campo → nombre del catálogo. */
  catalogosDeCampos: Record<string, string>
  /** Dato fijo del documento → etiqueta del campo que lo representa en el catálogo. */
  datosFijos: Partial<Record<CampoBase, string>>
}

export interface CatalogoConvertido {
  tiposDocumentales: TipoDocumental[]
  campos: Campo[]
}

const mismasOpciones = (a?: string[], b?: string[]) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function construirCatalogo(catalogo: CatalogoSga, configuracion: ConfiguracionDeCampos = { catalogosDeCampos: {}, datosFijos: {} }): CatalogoConvertido {
  const catalogoDe = (etiqueta: string) => idDeCatalogo(configuracion.catalogosDeCampos[etiqueta] ?? CATALOGO_POR_OMISION)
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

      const id = idDeEntradaCampo(entrada)
      const porDefecto = entrada.porDefecto ?? lista?.porDefecto
      const opciones = entrada.opciones ?? lista?.opciones
      const nuevo: Campo = {
        id,
        nombre: entrada.etiqueta,
        tipoDato: TIPO_DE_DATO_DE_CONTROL[entrada.control as TipoCampo],
        catalogoId: catalogoDe(entrada.etiqueta),
        ...(opciones ? { opciones: [...opciones] } : {}),
        ...(porDefecto !== undefined ? { porDefecto } : {}),
        ...(entrada.clavesOcr ? { clavesOcr: [...entrada.clavesOcr] } : {}),
      }
      const existente = campos.get(id)
      if (existente) {
        const igual =
          existente.tipoDato === nuevo.tipoDato &&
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
      ...(tipo.grupo ? { grupo: tipo.grupo } : {}),
      ...(tipo.subtipo ? { subtipo: tipo.subtipo } : {}),
      ...(tipo.visibleEnSelector !== undefined ? { visibleEnSelector: tipo.visibleEnSelector } : {}),
      clase: tipo.clase ?? null,
      gerenciaIds: [...catalogo.gerenciaIds],
      camposBase,
      campos: camposPropios,
      plantillaOcr: tipo.plantillaOcr ?? null,
      ...(tipo.comentario ? { comentario: tipo.comentario } : {}),
    }
  })

  // Los datos fijos del documento (pedido, contrato marco, proveedor, fechas) también son campos del catálogo.
  for (const [base, etiqueta] of Object.entries(configuracion.datosFijos) as [CampoBase, string][]) {
    const id = idDeCampo(etiqueta)
    const existente = campos.get(id)
    if (existente) campos.set(id, { ...existente, base })
    else campos.set(id, { id, nombre: etiqueta, tipoDato: 'T', catalogoId: catalogoDe(etiqueta), base })
  }

  return { tiposDocumentales, campos: [...campos.values()] }
}
