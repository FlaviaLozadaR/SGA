import { z } from 'zod'
import { interpretarFecha } from '@/lib/fechas'
import { FORMATOS_SOLICITUD, NIVELES_SEGURIDAD, requiereUbicacion, type Id } from '@/modelo'
import type { NuevaSolicitud } from '@/servicios'

export const MAXIMO_DOCUMENTOS = 5000
export const MAXIMO_OBSERVACIONES = 500

interface OpcionesEsquema {
  /** La fecha de hoy (AAAA-MM-DD): la recepción no puede ser futura. */
  hoy: string
  /** Archivo Central recibe en el momento y debe indicar el vagón; quien pide no lo sabe. */
  exigeUbicacion: boolean
}

export function crearEsquemaSolicitud({ hoy, exigeUbicacion }: OpcionesEsquema) {
  return z
    .object({
      fechaRecepcion: z
        .string()
        .trim()
        .min(1, 'Escribe la fecha de recepción.')
        .refine((texto) => interpretarFecha(texto) !== null, 'Escribe una fecha real, como dd/mm/aaaa.')
        .refine((texto) => (interpretarFecha(texto) ?? '') <= hoy, 'La fecha de recepción no puede ser futura.'),
      gerenciaId: z.string().min(1, 'Elige la gerencia.'),
      solicitante: z.string().trim().min(3, 'Escribe el nombre de quien solicita, con al menos 3 letras.'),
      tipoDocumentalIds: z.array(z.string()).min(1, 'Elige al menos un tipo documental.'),
      cantidadDocumentos: z
        .string()
        .trim()
        .min(1, 'Escribe la cantidad aproximada de documentos.')
        .regex(/^\d+$/, 'Escribe solo números enteros, sin puntos ni letras.')
        .refine((texto) => Number(texto) >= 1, 'Debe haber al menos 1 documento.')
        .refine((texto) => Number(texto) <= MAXIMO_DOCUMENTOS, `Una solicitud admite hasta ${MAXIMO_DOCUMENTOS} documentos.`),
      formato: z.enum(FORMATOS_SOLICITUD, 'Elige el formato.'),
      nivelSeguridad: z.enum(NIVELES_SEGURIDAD, 'Elige el nivel de seguridad predominante.'),
      ubicacionTemporal: z.string(),
      observaciones: z
        .string()
        .trim()
        .max(MAXIMO_OBSERVACIONES, `Las observaciones admiten hasta ${MAXIMO_OBSERVACIONES} caracteres.`),
    })
    .superRefine((valores, contexto) => {
      if (exigeUbicacion && requiereUbicacion(valores.formato) && !valores.ubicacionTemporal) {
        contexto.addIssue({
          code: 'custom',
          path: ['ubicacionTemporal'],
          message: 'Indica en qué vagón quedan los documentos físicos.',
        })
      }
    })
}

export type ValoresSolicitud = z.infer<ReturnType<typeof crearEsquemaSolicitud>>

/** Convierte lo que escribió la persona a lo que recibe el repositorio. */
export function aNuevaSolicitud(valores: ValoresSolicitud, solicitanteId: Id | null): NuevaSolicitud {
  return {
    fechaRecepcion: interpretarFecha(valores.fechaRecepcion) as string,
    gerenciaId: valores.gerenciaId,
    solicitante: valores.solicitante.trim(),
    solicitanteId,
    tipoDocumentalIds: valores.tipoDocumentalIds,
    cantidadDocumentos: Number(valores.cantidadDocumentos),
    formato: valores.formato,
    nivelSeguridad: valores.nivelSeguridad,
    ubicacionTemporal: requiereUbicacion(valores.formato) && valores.ubicacionTemporal ? valores.ubicacionTemporal : null,
    observaciones: valores.observaciones.trim() || null,
  }
}
