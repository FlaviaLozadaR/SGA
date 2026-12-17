import { motivoNoPuedeSubirEscaneo, type Actor, type Documento } from '@/modelo'

/** Un grupo de archivos que pertenecen a un mismo documento, reconocido por su código de barras en el nombre. */
export interface ArchivosDeDocumento {
  documento: Documento
  /** Un PDF, o las imágenes en el orden de su nombre. */
  archivos: File[]
}

export interface ArchivoRechazado {
  nombre: string
  motivo: string
}

export interface Emparejamiento {
  aceptados: ArchivosDeDocumento[]
  rechazados: ArchivoRechazado[]
}

const CODIGO = /(?<!\d)(\d{9})(?!\d)/
const ES_PDF = (archivo: File) => archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name)
const ES_IMAGEN = (archivo: File) => /^image\//.test(archivo.type) || /\.(png|jpe?g|tiff?|bmp)$/i.test(archivo.name)

/** El código de barras de 9 dígitos que trae el nombre del archivo, si trae uno. */
export const codigoDelNombre = (nombre: string): string | null => CODIGO.exec(nombre)?.[1] ?? null

/**
 * Reparte los archivos elegidos entre los documentos de la cola, por el código de barras que lleva cada nombre
 * (`014230108.pdf`, `014230108_001.png`). Es la misma comprobación que se hace hoy al migrar: que el archivo
 * corresponda al documento. Lo que no se puede asignar se devuelve con el motivo, sin tocar nada.
 */
export function emparejarArchivos(archivos: readonly File[], documentos: readonly Documento[], actor: Actor): Emparejamiento {
  const rechazados: ArchivoRechazado[] = []
  const porCodigo = new Map<string, File[]>()
  for (const archivo of archivos) {
    if (!ES_PDF(archivo) && !ES_IMAGEN(archivo)) {
      rechazados.push({ nombre: archivo.name, motivo: 'No es un PDF ni una imagen (PNG, JPG o TIFF).' })
      continue
    }
    const codigo = codigoDelNombre(archivo.name)
    if (!codigo) {
      rechazados.push({ nombre: archivo.name, motivo: 'El nombre no trae el código de barras de 9 dígitos del documento.' })
      continue
    }
    porCodigo.set(codigo, [...(porCodigo.get(codigo) ?? []), archivo])
  }

  const aceptados: ArchivosDeDocumento[] = []
  for (const [codigo, grupo] of porCodigo) {
    const documento = documentos.find((d) => d.codigoBarras === codigo)
    const rechazarGrupo = (motivo: string) => grupo.forEach((a) => rechazados.push({ nombre: a.name, motivo }))
    if (!documento) {
      rechazarGrupo(`No hay un documento con el código ${codigo} en la cola.`)
      continue
    }
    const motivo = motivoNoPuedeSubirEscaneo(documento, actor)
    if (motivo) {
      rechazarGrupo(motivo)
      continue
    }
    const pdfs = grupo.filter(ES_PDF)
    if (pdfs.length > 0 && grupo.length > 1) {
      rechazarGrupo('Para un mismo documento sube un solo PDF, o varias imágenes, no las dos cosas.')
      continue
    }
    aceptados.push({
      documento,
      archivos: pdfs.length > 0 ? pdfs : [...grupo].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })),
    })
  }
  return { aceptados, rechazados }
}
