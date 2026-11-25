import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { problemasDeCaja, type Actor, type DatosCaja } from '@/modelo'
import { listarTodo } from '@/servicios'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

const SUPERVISOR: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const AUXILIAR: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const CAJA: DatosCaja = {
  numero: 'C-100',
  tipo: 'temporal',
  gerenciaId: 'g-mant',
  ubicacion: 'Vagón 3',
  codigoAnterior: null,
  precinto1: null,
  precinto2: null,
  descripcion: 'Prueba',
  fechaRecepcion: '2026-11-05',
}
const nuevos = () => serviciosDePrueba(structuredClone(originales), null)

describe('el número de caja y de contenedor lo escribe el Supervisor', () => {
  it('la caja queda con el número escrito, sin que el sistema lo cambie', async () => {
    const s = nuevos()
    const caja = await s.cajas.crear(CAJA, SUPERVISOR)
    expect(caja.numero).toBe('C-100')
  })

  it('no admite dos cajas abiertas con el mismo número', async () => {
    const s = nuevos()
    await s.cajas.crear(CAJA, SUPERVISOR)
    await expect(s.cajas.crear({ ...CAJA, numero: 'c-100' }, SUPERVISOR)).rejects.toThrow(/Ya hay una caja abierta/)
  })

  it('un número vacío o de más de 20 caracteres no vale', () => {
    expect(problemasDeCaja({ ...CAJA, numero: '  ' })).not.toEqual([])
    expect(problemasDeCaja({ ...CAJA, numero: 'x'.repeat(21) })).not.toEqual([])
    expect(problemasDeCaja(CAJA)).toEqual([])
  })

  it('solo el Supervisor crea cajas y contenedores', async () => {
    const s = nuevos()
    await expect(s.cajas.crear(CAJA, AUXILIAR)).rejects.toThrow()
    const caja = await s.cajas.crear(CAJA, SUPERVISOR)
    await expect(s.contenedores.crear({ cajaId: caja.id, texto: 'Cocido 01' }, AUXILIAR)).rejects.toThrow()
    const contenedor = await s.contenedores.crear({ cajaId: caja.id, texto: 'Cocido 01' }, SUPERVISOR)
    expect(contenedor.texto).toBe('Cocido 01')
    expect((await listarTodo(s.contenedores)).some((c) => c.id === contenedor.id)).toBe(true)
  })
})
