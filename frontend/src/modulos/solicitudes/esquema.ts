import { z } from 'zod'
import { interpretarFecha } from '@/lib/fechas'
import { FORMATOS_SOLICITUD, NIVELES_SEGURIDAD, PRIORIDADES_SOLICITUD, requiereUbicacion, type Id } from '@/modelo'
import type { NuevaSolicitud } from '@/servicios'

export const MAXIMO_DOCUMENTOS = 5000
export const MAXIMO_OBSERVACIONES = 500

interface OpcionesEsquema {
  /** La fecha de hoy (AAAA-MM-DD): la recepción no puede ser futura. */
  hoy: string
}

export function crearEsquemaSolicitud({ hoy }: OpcionesEsquema) {
  return z.object({
    fechaRecepcion: z
      .string()
      .trim()
      .min(1, 'Escribe la fecha de recepción.')
      .refine((texto) => interpretarFecha(texto) !== null, 'Escribe una fecha real, como dd/mm/aaaa.')
      .refine((texto) => (interpretarFecha(texto) ?? '') <= hoy, 'La fecha de recepción no puede ser futura.'),
    gerenciaId: z.string().min(1, 'Elige la gerencia.'),
    solicitante: z.string().trim().min(3, 'Escribe el nombre de quien solicita, con al menos 3 letras.'),
    // Los tipos documentales se definen después, al registrar cada documento.
    tipoDocumentalIds: z.array(z.string()),
    cantidadDocumentos: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d+$/.test(v), 'Escribe solo números enteros, sin puntos ni letras.')
      .refine((v) => v === '' || Number(v) >= 1, 'Debe haber al menos 1 documento.')
      .refine((v) => v === '' || Number(v) <= MAXIMO_DOCUMENTOS, `Una solicitud admite hasta ${MAXIMO_DOCUMENTOS} documentos.`),
    formato: z.enum(FORMATOS_SOLICITUD),
    nivelSeguridad: z.enum(NIVELES_SEGURIDAD),
    prioridad: z.enum(PRIORIDADES_SOLICITUD),
    ubicacionTemporal: z.string(),
    observaciones: z
      .string()
      .trim()
      .max(MAXIMO_OBSERVACIONES, `Las observaciones admiten hasta ${MAXIMO_OBSERVACIONES} caracteres.`),
  })
}

export type ValoresSolicitud = z.infer<ReturnType<typeof crearEsquemaSolicitud>>

/** Convierte lo que escribió la persona a lo que recibe el repositorio. */
export function aNuevaSolicitud(valores: ValoresSolicitud, solicitanteId: Id | null, archivos: string[] = []): NuevaSolicitud {
  return {
    fechaRecepcion: interpretarFecha(valores.fechaRecepcion) as string,
    gerenciaId: valores.gerenciaId,
    solicitante: valores.solicitante.trim(),
    solicitanteId,
    tipoDocumentalIds: valores.tipoDocumentalIds,
    cantidadDocumentos: valores.cantidadDocumentos ? Number(valores.cantidadDocumentos) : 0,
    formato: valores.formato,
    nivelSeguridad: valores.nivelSeguridad,
    prioridad: valores.prioridad,
    ubicacionTemporal: requiereUbicacion(valores.formato) && valores.ubicacionTemporal ? valores.ubicacionTemporal : null,
    observaciones: valores.observaciones.trim() || null,
    archivosEntregados: valores.formato === 'digital' ? archivos : [],
  }
}
