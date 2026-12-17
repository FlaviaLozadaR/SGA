const ENTERO = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 })
const UN_DECIMAL = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const COMPACTO = new Intl.NumberFormat('es-BO', { notation: 'compact', maximumFractionDigits: 1 })

export const formatearEntero = (valor: number) => ENTERO.format(valor)
export const formatearDecimal = (valor: number) => UN_DECIMAL.format(valor)
export const formatearCompacto = (valor: number) => (valor < 10_000 ? ENTERO.format(valor) : COMPACTO.format(valor))
