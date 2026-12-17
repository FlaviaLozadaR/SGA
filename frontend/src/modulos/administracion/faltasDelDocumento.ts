import { cajasDelDocumento, exigePdf, problemasDeLaCaja, problemasDeLosDatos, problemasDelFolio, type Campo, type Documento, type FormatoSolicitud, type TipoDocumental } from '@/modelo'

/** Lo que le falta a un documento para salir de su etapa, dicho corto: los mismos controles que hace el envío. */
export function faltasDelDocumento(documento: Documento, etapa: string, formato: FormatoSolicitud, tipos: readonly TipoDocumental[], campos: readonly Campo[]): string[] {
  const tipo = tipos.find((t) => t.id === documento.tipoDocumentalId)
  const nombreCampo = (id: string) => campos.find((c) => c.id === id)?.nombre ?? id
  const faltas = problemasDeLosDatos(documento, tipo, nombreCampo).map((p) => /«(.+)»/.exec(p)?.[1] ?? p.replace(/^Escribe el |\.$/g, ''))
  if (etapa !== 'ingreso' && formato === 'fisico') {
    if (problemasDelFolio(documento).length > 0) faltas.push('folio')
    if (problemasDeLaCaja(documento, 'trabajo').length > 0) faltas.push('caja y contenedor')
  }
  if (etapa === 'digitalizacion' && !documento.pdf && exigePdf(tipo, formato)) faltas.push('PDF')
  return faltas
}

/** «8 hojas · Caja 1098 · Cont. 3», con lo que se haya anotado. */
export function datosFisicosDe(documento: Documento): string {
  const caja = cajasDelDocumento(documento).trabajo
  return [documento.folio?.trim() && `Folio ${documento.folio.trim()}`, documento.cantidadPaginas > 0 && `${documento.cantidadPaginas} páginas`, caja?.caja.trim() && `Caja ${caja.caja.trim()}`, caja?.contenedor.trim() && `Cont. ${caja.contenedor.trim()}`]
    .filter(Boolean)
    .join(' · ')
}
