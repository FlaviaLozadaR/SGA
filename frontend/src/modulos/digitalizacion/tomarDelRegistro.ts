import { estadoDeCola, type Documento, type EstadoCola, type Id } from '@/modelo'

/**
 * Cuando un documento se registra con un archivo adjunto, ese archivo queda guardado. Digitalización lo toma de ahí, lo
 * limpia sola y lo deja listo para revisar; «Subir escaneo» se pide solo si el documento no tiene imagen.
 */

/** Los documentos que esperan su escaneo y ya traen el archivo del registro: se encolan solos. */
export function documentosPorTomar(documentos: readonly Documento[], idsConArchivo: ReadonlySet<Id>, yaTomados: ReadonlySet<Id>): Documento[] {
  return documentos.filter((d) => idsConArchivo.has(d.id) && !yaTomados.has(d.id) && estadoDeCola(d) === 'por_digitalizar')
}

const NECESITAN_EL_ARCHIVO: readonly (EstadoCola | null)[] = ['por_digitalizar', 'limpiando', 'con_error']

/** Los documentos cuyo archivo del registro ya no hace falta: ya se limpiaron (o siguieron su camino). Los borradores lo conservan. */
export function archivosYaUsados(documentos: readonly Documento[], idsConArchivo: ReadonlySet<Id>): Id[] {
  return documentos
    .filter((d) => idsConArchivo.has(d.id) && d.estado !== 'borrador' && !NECESITAN_EL_ARCHIVO.includes(estadoDeCola(d)))
    .map((d) => d.id)
}

/**
 * ¿Hay que pedir «Subir escaneo»? Solo si el documento no tiene imagen: si trae el archivo del registro se toma solo, salvo
 * que esa lectura haya fallado (entonces sí se ofrece subirlo a mano).
 */
export function pideSubirEscaneo(fila: { estado: EstadoCola; motivo: string | null }, tieneArchivoDelRegistro: boolean): boolean {
  if (fila.estado !== 'por_digitalizar') return true
  return !tieneArchivoDelRegistro || fila.motivo !== null
}
