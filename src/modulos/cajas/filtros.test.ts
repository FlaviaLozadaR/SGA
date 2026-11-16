import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { ESTADOS_CAJA } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { cargarContadoresDeTrabajo } from '../inicio/contadores'
import { filtrarCajas, hayCriteriosDeCajas, leerCriteriosCajas } from './filtros'

const cajas = datos.cajas
const gerencias = datos.gerencias
const criterios = (consulta: string) => leerCriteriosCajas(new URLSearchParams(consulta))

describe('los filtros de cajas', () => {
  it('sin filtros se ven todas', () => {
    expect(hayCriteriosDeCajas(criterios(''))).toBe(false)
    expect(filtrarCajas(cajas, criterios(''), gerencias)).toHaveLength(cajas.length)
  })

  it('leen la URL: estados (uno o varios), tipo, gerencia y responsable; lo desconocido se ignora', () => {
    const c = criterios('estado=abierta,en_calidad,inventado&tipo=definitiva&gerencia=g-sup&responsable=u-marco&q=vagón')
    expect(c).toEqual({ texto: 'vagón', estados: ['abierta', 'en_calidad'], tipo: 'definitiva', gerenciaId: 'g-sup', responsable: 'u-marco' })
    expect(criterios('tipo=otro').tipo).toBe('')
  })

  it('filtran por estado', () => {
    for (const estado of ESTADOS_CAJA) {
      const resultado = filtrarCajas(cajas, criterios(`estado=${estado}`), gerencias)
      expect(resultado.length, estado).toBe(cajas.filter((c) => c.estado === estado).length)
      expect(resultado.every((c) => c.estado === estado)).toBe(true)
    }
    const varios = filtrarCajas(cajas, criterios('estado=abierta,en_calidad'), gerencias)
    expect(varios.length).toBe(cajas.filter((c) => c.estado === 'abierta' || c.estado === 'en_calidad').length)
  })

  it('filtran por tipo, por gerencia (con sus subáreas) y por responsable', () => {
    expect(filtrarCajas(cajas, criterios('tipo=temporal'), gerencias).every((c) => c.tipo === 'temporal')).toBe(true)
    // Todas las gerencias cuelgan de la general (PEB): elegirla deja pasar a todas.
    expect(filtrarCajas(cajas, criterios('gerencia=g-peb'), gerencias)).toHaveLength(cajas.length)
    const deMant = filtrarCajas(cajas, criterios('gerencia=g-mant'), gerencias)
    expect(deMant.length).toBeGreaterThan(0)
    expect(deMant.every((c) => c.gerenciaId === 'g-mant')).toBe(true)
    const responsable = cajas.find((c) => c.responsableId)!.responsableId!
    const suyas = filtrarCajas(cajas, criterios(`responsable=${responsable}`), gerencias)
    expect(suyas.every((c) => c.responsableId === responsable)).toBe(true)
  })

  it('combinan varios filtros y la búsqueda de texto sin tildes ni mayúsculas', () => {
    const una = cajas[0]!
    const porNumero = filtrarCajas(cajas, criterios(`q=${una.numero}`), gerencias)
    expect(porNumero.map((c) => c.id)).toContain(una.id)
    expect(filtrarCajas(cajas, criterios(`q=${una.numero}&estado=${una.estado}&tipo=${una.tipo}`), gerencias).map((c) => c.id)).toContain(una.id)
    expect(filtrarCajas(cajas, criterios('q=zzzzzz'), gerencias)).toHaveLength(0)
  })

  it('el acceso «Cajas que trabajo» del Inicio abre la lista con los mismos filtros y muestra las mismas cajas', async () => {
    const usuario = datos.usuarios.find((u) => u.id === 'u-daniela')!
    const { crearServiciosMock } = await import('@/servicios/mock')
    const { OcrSimulado } = await import('@/servicios/ocr/ocr-simulado')
    const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), structuredClone(datos))
    const contadores = await cargarContadoresDeTrabajo({ servicios, usuario, rol: 'colaborador', usuarios: datos.usuarios, configuracion: datos.configuracion })
    const contador = contadores.find((c) => c.id === 'mis-cajas')!
    const ruta = rutaDe(contador.destino)
    const consulta = ruta.slice(ruta.indexOf('?'))
    expect(ruta.startsWith('/cajas?')).toBe(true)
    expect(filtrarCajas(cajas, leerCriteriosCajas(new URLSearchParams(consulta)), gerencias)).toHaveLength(contador.valor!)
  })
})
