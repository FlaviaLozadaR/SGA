import { textoDeLasPaginas } from '@/lib/pdf'
import type { Actor, Documento } from '@/modelo'
import { servicios } from '@/servicios'
import { transcribirPdf } from '@/servicios/ocr/transcribir'

const EN_CURSO = new Map<string, Promise<boolean>>()
/** De a uno: leer varios escaneos a la vez dejaría sin memoria al OCR. */
let cola: Promise<unknown> = Promise.resolve()

const clave = (documento: Documento) => `${documento.id}:${documento.pdf?.fecha}`

/** La lectura de este PDF, si todavía se está haciendo. */
export const lecturaEnCurso = (documento: Documento) => EN_CURSO.get(clave(documento))

/** Lee el texto del PDF y lo guarda con el documento. `false` si no se pudo sacar texto. */
export function leerTextoDelPdf(documento: Documento, archivo: File, actor: Actor): Promise<boolean> {
  const pdf = documento.pdf
  if (!pdf) return Promise.resolve(false)
  const ya = lecturaEnCurso(documento)
  if (ya) return ya
  const tarea = cola
    .then(async () => {
      const transcripcion = await transcribirPdf(archivo, textoDeLasPaginas, servicios.ocr)
      if (transcripcion) await servicios.documentos.guardarTranscripcion(documento.id, pdf, transcripcion, actor)
      return transcripcion !== null
    })
    .finally(() => EN_CURSO.delete(clave(documento)))
  cola = tarea.catch(() => {})
  EN_CURSO.set(clave(documento), tarea)
  return tarea
}
