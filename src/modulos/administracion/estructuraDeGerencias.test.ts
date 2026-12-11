import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { filasDeGerencias } from '@/modelo/reglas/estructuraDeGerencias'

const admin = { usuarioId: 'u-mariela', rol: 'administrador' as const }

describe('estructura de gerencias', () => {
  it('ordena cada subárea debajo de su superior, con la raíz en el nivel 0', () => {
    const filas = filasDeGerencias(datos.gerencias, datos.documentos)
    expect(filas[0]).toMatchObject({ sigla: 'PEB', superior: null, nivel: 0 })
    for (const [i, f] of filas.entries()) if (f.superior) expect(filas.slice(0, i).map((x) => x.sigla)).toContain(f.superior)
    expect(filas.reduce((n, f) => n + f.archivados, 0)).toBe(datos.documentos.filter((d) => d.estado === 'publicado').length)
  })

  it('solo el administrador agrega siglas, sin repetirlas dentro de su dependencia', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const nueva = await sv.gerencias.crear({ padreId: 'g-corp', sigla: ' leg ', nombre: '' }, admin)
    expect(nueva).toMatchObject({ codigo: 'LEG', nombre: 'LEG', padreId: 'g-corp', nivel: 3 })
    expect(await listarTodo(sv.gerencias)).toHaveLength(datos.gerencias.length + 1)
    await expect(sv.gerencias.crear({ padreId: 'g-corp', sigla: 'LEG', nombre: '' }, admin)).rejects.toThrow(/Ya existe/)
    await expect(sv.gerencias.crear({ padreId: 'g-corp', sigla: 'A/B', nombre: '' }, admin)).rejects.toThrow(/sigla/)
    await expect(sv.gerencias.crear({ padreId: 'g-corp', sigla: 'OTRA', nombre: '' }, { usuarioId: 'u-lucia', rol: 'colaborador' })).rejects.toThrow()
  })
})
