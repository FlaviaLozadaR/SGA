import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { ESTADOS_DOCUMENTO, ROLES } from '@/modelo'
import { menuParaRol, ORDEN_SECCIONES, PANTALLAS } from '@/navegacion/pantallas'
import {
  ESTADOS_DE_DOCUMENTO_DE_ENTREGA,
  ESTADOS_DE_ENTREGA,
  ETIQUETAS_ESTADO_DE_ENTREGA,
  letraDeVersion,
  opcionesDeGerencia,
  paginarEntrega,
  rutaDeCodigos,
  traerDocumentos,
  ubicacionDelDocumento,
} from './entrega'

const documentos = datos.documentos
const gerencias = datos.gerencias

describe('los estados del SGA y los del sistema', () => {
  it('son cinco, en el orden de la pantalla: Borrador, Pendientes, Verificados, Rechazados y Aprobado', () => {
    expect(ESTADOS_DE_ENTREGA.map((e) => ETIQUETAS_ESTADO_DE_ENTREGA[e])).toEqual(['Borrador', 'Pendientes', 'Verificados', 'Rechazados', 'Aprobado'])
  })

  it('cada estado del documento cae en un solo estado de la pantalla (salvo anulado, que no sale en ninguno)', () => {
    for (const estado of ESTADOS_DOCUMENTO) {
      const donde = ESTADOS_DE_ENTREGA.filter((e) => ESTADOS_DE_DOCUMENTO_DE_ENTREGA[e].includes(estado))
      expect(donde.length, estado).toBe(estado === 'anulado' ? 0 : 1)
    }
  })
})

describe('«Traer documentos»', () => {
  it('trae los documentos del estado elegido, de todas las gerencias, por código de barras', () => {
    for (const estado of ESTADOS_DE_ENTREGA) {
      const resultado = traerDocumentos(documentos, { estado, gerenciaId: '' }, gerencias)
      const esperados = documentos.filter((d) => ESTADOS_DE_DOCUMENTO_DE_ENTREGA[estado].includes(d.estado))
      expect(resultado.length, estado).toBe(esperados.length)
      const codigos = resultado.map((d) => d.codigoBarras)
      expect(codigos, estado).toEqual([...codigos].sort())
    }
    expect(traerDocumentos(documentos, { estado: 'aprobado', gerenciaId: '' }, gerencias).length).toBeGreaterThan(0)
  })

  it('filtra por gerencia e incluye sus subáreas', () => {
    const todos = traerDocumentos(documentos, { estado: 'aprobado', gerenciaId: '' }, gerencias)
    const deUna = todos[0]!.gerenciaId
    const soloEsa = traerDocumentos(documentos, { estado: 'aprobado', gerenciaId: deUna }, gerencias)
    expect(soloEsa.length).toBeGreaterThan(0)
    expect(soloEsa.every((d) => d.estado === 'publicado')).toBe(true)
    // La gerencia general (PEB) incluye a todas las demás.
    expect(traerDocumentos(documentos, { estado: 'aprobado', gerenciaId: 'g-peb' }, gerencias)).toHaveLength(todos.length)
    expect(traerDocumentos(documentos, { estado: 'aprobado', gerenciaId: 'g-no-existe' }, gerencias)).toEqual([])
  })

  it('un estado sin documentos devuelve una lista vacía', () => {
    expect(traerDocumentos([], { estado: 'verificados', gerenciaId: '' }, gerencias)).toEqual([])
  })
})

describe('las gerencias con su ruta', () => {
  it('la ruta usa los códigos separados por «/», como en el SGA', () => {
    expect(rutaDeCodigos('g-peb', gerencias)).toBe('PEB')
    expect(rutaDeCodigos('g-cas', gerencias)).toBe('PEB/CORP/CAS')
    expect(rutaDeCodigos('g-arch', gerencias)).toBe('PEB/CORP/CAS/ARCH')
  })

  it('el selector las lista en orden alfabético de la ruta, con todas las gerencias', () => {
    const opciones = opcionesDeGerencia(gerencias)
    expect(opciones).toHaveLength(gerencias.length)
    const rutas = opciones.map((o) => o.ruta)
    expect(rutas[0]).toBe('PEB')
    expect(rutas).toEqual([...rutas].sort((a, b) => a.localeCompare(b, 'es')))
  })
})

describe('la lista en pantalla', () => {
  it('se pagina de a 25 y la página se mantiene dentro de lo posible', () => {
    const cien = Array.from({ length: 60 }, (_, i) => i)
    expect(paginarEntrega(cien, 1)).toMatchObject({ total: 60, pagina: 1, totalPaginas: 3 })
    expect(paginarEntrega(cien, 1).filas).toHaveLength(25)
    expect(paginarEntrega(cien, 3).filas).toEqual(cien.slice(50))
    expect(paginarEntrega(cien, 99).pagina).toBe(3)
    expect(paginarEntrega([], 1)).toMatchObject({ total: 0, pagina: 1, totalPaginas: 1, filas: [] })
  })

  it('la versión es O o C y la ubicación dice la caja y el cocido', () => {
    expect(letraDeVersion('original')).toBe('O')
    expect(letraDeVersion('copia')).toBe('C')
    expect(ubicacionDelDocumento({ contenedor: 'Cocido 03' }, '013000642')).toBe('Caja 013000642 · Cocido 03')
    expect(ubicacionDelDocumento({ contenedor: null }, '013000642')).toBe('Caja 013000642')
    expect(ubicacionDelDocumento({ contenedor: 'Cocido 03' }, '')).toBe('')
  })
})

describe('«Entrega de documentos» en el menú', () => {
  it('es una sección nueva, «Documentos», justo debajo de Configuración', () => {
    expect(ORDEN_SECCIONES.indexOf('Documentos')).toBe(ORDEN_SECCIONES.indexOf('Configuración') + 1)
    const p = PANTALLAS.find((x) => x.id === 'entrega-documentos')!
    expect(p).toMatchObject({ ruta: '/documentos/entrega', titulo: 'Entrega de documentos', seccion: 'Documentos' })
  })

  it('la sección «Documentos» es solo del administrador', () => {
    for (const rol of ROLES) {
      const ven = menuParaRol(rol).flatMap((g) => g.pantallas.map((x) => x.id))
      expect(ven.includes('entrega-documentos'), rol).toBe(rol === 'administrador')
    }
    for (const rol of ROLES.filter((r) => r !== 'administrador')) expect(menuParaRol(rol).map((g) => g.seccion), rol).not.toContain('Documentos')
    // En el administrador va después de «Vista general» y antes de «Sistema».
    const delAdmin = menuParaRol('administrador').map((g) => g.seccion)
    expect(delAdmin.indexOf('Documentos')).toBeGreaterThan(delAdmin.indexOf('Vista general'))
    expect(delAdmin.indexOf('Documentos')).toBeLessThan(delAdmin.indexOf('Sistema'))
  })
})
