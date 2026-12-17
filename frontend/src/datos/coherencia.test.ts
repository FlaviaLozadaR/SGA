import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { conEtapasCoherentes } from './coherencia'

describe('todos los documentos de una solicitud están en su etapa', () => {
  const { solicitudes, documentos } = conEtapasCoherentes(datos.solicitudes, datos.documentos)
  const PERMITIDOS: Record<string, string[]> = {
    en_proceso: ['borrador', 'observado_datos', 'observado_imagen'],
    en_calidad: ['en_calidad'],
    en_digitalizacion: ['por_digitalizar', 'en_digitalizacion'],
  }

  it('ninguna solicitud de los datos de ejemplo mezcla etapas', () => {
    for (const s of solicitudes) {
      const permitidos = PERMITIDOS[s.estado]
      if (!permitidos) continue
      for (const d of documentos.filter((x) => x.solicitudId === s.id && x.estado !== 'anulado' && x.estado !== 'publicado')) {
        expect(permitidos, `${s.codigoGenerico} ${d.id} ${d.estado}`).toContain(d.estado)
      }
    }
  })

  it('la que tenía documentos en Calidad queda en Calidad, sin responsable', () => {
    const solicitud = solicitudes.find((s) => s.codigoGenerico.endsWith('0133'))!
    expect(solicitud).toMatchObject({ estado: 'en_calidad', responsableId: null })
    expect(solicitud.responsableDeProduccionId).toBeTruthy()
  })

  it('acomodar dos veces no cambia nada más', () => {
    const otra = conEtapasCoherentes(solicitudes, documentos)
    expect(otra.solicitudes).toEqual(solicitudes)
    expect(otra.documentos).toEqual(documentos)
  })
})
