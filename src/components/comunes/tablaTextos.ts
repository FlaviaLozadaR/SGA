/** Cómo se llaman los elementos de una tabla en los textos del pie y del estado vacío. */
export interface UnidadTabla {
  singular: string
  plural: string
  /** «Ningún documento»: lleva el género, por eso se da completo. */
  ninguno: string
}

export const UNIDAD_ELEMENTOS: UnidadTabla = { singular: 'elemento', plural: 'elementos', ninguno: 'Ningún elemento' }

/** «12 documentos», o «5 de 12 documentos» cuando hay una búsqueda o un filtro que oculta algunos. */
export function textoConteo(total: number, visibles: number, unidad: UnidadTabla, hayFiltros: boolean): string {
  const nombre = total === 1 ? unidad.singular : unidad.plural
  return hayFiltros ? `${visibles} de ${total} ${nombre}` : `${total} ${nombre}`
}

interface DatosSinResultados {
  consulta: string
  /** Valor elegido en el filtro (por ejemplo, «Por digitalizar»); vacío si no hay. */
  filtro: string
  unidad: UnidadTabla
  /** Lo que se dice cuando no hay nada filtrado y la tabla está vacía. */
  mensajeVacio: string
}

/** Qué decir cuando ninguna fila cumple la búsqueda o el filtro, y qué probar. */
export function mensajeSinResultados({ consulta, filtro, unidad, mensajeVacio }: DatosSinResultados): string {
  const texto = consulta.trim()
  if (texto === '' && filtro === '') return mensajeVacio
  const motivo =
    texto !== '' && filtro !== ''
      ? `coincide con «${texto}» en el estado «${filtro}»`
      : texto !== ''
        ? `coincide con «${texto}»`
        : `tiene el estado «${filtro}»`
  return `${unidad.ninguno} ${motivo}. Prueba con otras palabras o quita los filtros.`
}
