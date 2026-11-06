import { describe, expect, it } from 'vitest'
import { filtrarCajas, type CajaElegible } from './SelectorCaja'
import { filtrarOpciones } from './SelectorConBuscador'
import { filtrarSolicitudes, type SolicitudElegible } from './SelectorSolicitud'

const gerencias: Record<string, string> = {
  g1: 'Operaciones y Mantenimiento',
  g2: 'Producción',
  g3: 'Suministros y Contrataciones',
}
const nombreGerencia = (id: string) => gerencias[id] ?? id

const cajas: CajaElegible[] = [
  { id: 'cx-1', numero: '013000515', codigoAnterior: '900100200', tipo: 'temporal', ubicacion: 'Vagón Producción', gerenciaId: 'g2', descripcion: 'Contratos 2025' },
  { id: 'cx-2', numero: '013000516', codigoAnterior: null, tipo: 'temporal', ubicacion: 'Vagón Mantenimiento', gerenciaId: 'g1', descripcion: '' },
  { id: 'cx-3', numero: '020000007', codigoAnterior: null, tipo: 'definitiva', ubicacion: 'Estante B-12, Almacén Yacuiba', gerenciaId: 'g3', descripcion: 'Facturas de proveedores' },
]

const solicitudes: SolicitudElegible[] = [
  { id: 's-1', codigoGenerico: 'SOL-2026-0401', gerenciaId: 'g2', solicitante: 'Óscar Suárez Montaño', estado: 'en_proceso', cantidadDocumentos: 10, ubicacionTemporal: 'Vagón 3' },
  { id: 's-2', codigoGenerico: 'SOL-2026-0402', gerenciaId: 'g1', solicitante: 'Verónica Ibáñez', estado: 'asignada', cantidadDocumentos: 4, ubicacionTemporal: null },
  { id: 's-3', codigoGenerico: 'SOL-2026-0410', gerenciaId: 'g3', solicitante: 'Ángel Terrazas', estado: 'recibida', cantidadDocumentos: 1, ubicacionTemporal: 'Vagón 3' },
]

const numeros = (consulta: string) => filtrarCajas(cajas, consulta, nombreGerencia).map((c) => c.numero)
const codigos = (consulta: string) => filtrarSolicitudes(solicitudes, consulta, nombreGerencia).map((s) => s.codigoGenerico)

describe('filtrarOpciones', () => {
  const frutas = ['Manzana verde', 'Pera', 'Piña tropical', 'Uva']
  const texto = (f: string) => f

  it('sin texto devuelve todas, sin tocar la lista original', () => {
    const copia = [...frutas]
    expect(filtrarOpciones(frutas, '  ', texto)).toEqual(frutas)
    expect(frutas).toEqual(copia)
  })

  it('ignora tildes y mayúsculas, tanto en lo escrito como en el texto', () => {
    expect(filtrarOpciones(frutas, 'PINA', texto)).toEqual(['Piña tropical'])
    expect(filtrarOpciones(frutas, 'piña', texto)).toEqual(['Piña tropical'])
  })

  it('con varias palabras exige todas, en cualquier orden', () => {
    expect(filtrarOpciones(frutas, 'tropical pi', texto)).toEqual(['Piña tropical'])
    expect(filtrarOpciones(frutas, 'verde pera', texto)).toEqual([])
  })

  it('el código exacto va primero aunque otras opciones lo contengan', () => {
    const opciones = [{ c: '10', t: 'Anexo 1' }, { c: '1', t: 'Uno' }]
    expect(filtrarOpciones(opciones, '1', (o) => `${o.c} ${o.t}`, (o) => o.c).map((o) => o.c)).toEqual(['1', '10'])
  })
})

describe('filtrarCajas', () => {
  it('sin texto devuelve todas', () => {
    expect(numeros('')).toHaveLength(3)
  })

  it('busca por parte del número', () => {
    expect(numeros('3000515')).toEqual(['013000515'])
    expect(numeros('0130')).toEqual(['013000515', '013000516'])
  })

  it('busca por el código anterior', () => {
    expect(numeros('900100')).toEqual(['013000515'])
  })

  it('busca por ubicación y por descripción, sin tildes ni mayúsculas', () => {
    expect(numeros('almacen yacuiba')).toEqual(['020000007'])
    expect(numeros('VAGON')).toEqual(['013000515', '013000516'])
    expect(numeros('contratos 2025')).toEqual(['013000515'])
  })

  it('busca por el nombre de la gerencia, no solo por su id', () => {
    expect(numeros('produccion')).toEqual(['013000515'])
    expect(numeros('suministros')).toEqual(['020000007'])
    expect(numeros('g3')).toEqual([])
  })

  it('busca por tipo y combina palabras de campos distintos', () => {
    expect(numeros('definitiva')).toEqual(['020000007'])
    expect(numeros('temporal operaciones')).toEqual(['013000516'])
  })

  it('un número completo pegado va primero', () => {
    expect(numeros('013000516')[0]).toBe('013000516')
  })

  it('sin coincidencias devuelve vacío', () => {
    expect(numeros('zzz')).toEqual([])
  })

  it('si un número se reciclo, aparecen las dos cajas y se distinguen por su id', () => {
    const reciclada: CajaElegible = { ...cajas[0]!, id: 'cx-h61', ubicacion: 'Archivo histórico', gerenciaId: 'g1' }
    const resultado = filtrarCajas([...cajas, reciclada], '013000515', nombreGerencia)
    expect(resultado.map((c) => c.id).sort()).toEqual(['cx-1', 'cx-h61'])
  })
})

describe('filtrarSolicitudes', () => {
  it('busca por parte del código', () => {
    expect(codigos('0401')).toEqual(['SOL-2026-0401'])
    expect(codigos('sol-2026-04')).toHaveLength(3)
  })

  it('busca por gerencia, sin tildes ni mayúsculas', () => {
    expect(codigos('PRODUCCION')).toEqual(['SOL-2026-0401'])
    expect(codigos('mantenimiento')).toEqual(['SOL-2026-0402'])
  })

  it('busca por solicitante, por estado y por vagón', () => {
    expect(codigos('veronica')).toEqual(['SOL-2026-0402'])
    expect(codigos('en proceso')).toEqual(['SOL-2026-0401'])
    expect(codigos('vagon 3')).toEqual(['SOL-2026-0401', 'SOL-2026-0410'])
  })

  it('combina código y gerencia', () => {
    expect(codigos('0410 suministros')).toEqual(['SOL-2026-0410'])
    expect(codigos('0410 produccion')).toEqual([])
  })

  it('un código completo va primero', () => {
    expect(codigos('SOL-2026-0402')[0]).toBe('SOL-2026-0402')
  })
})
