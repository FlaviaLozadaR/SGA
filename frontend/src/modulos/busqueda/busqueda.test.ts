import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { anioDeGestion, aniosDisponibles, filtrarDocumentos, FILTROS_VACIOS, nombreArchivoDescarga } from './busqueda'

const catalogos = {
  tiposDocumentales: datos.tiposDocumentales,
  proveedores: datos.proveedores,
}

describe('filtrarDocumentos — solo publicados', () => {
  it('sin filtros devuelve únicamente documentos publicados', () => {
    const result = filtrarDocumentos(datos.documentos, FILTROS_VACIOS, catalogos)
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((d) => d.estado === 'publicado')).toBe(true)
  })

  it('no devuelve documentos en ningún otro estado', () => {
    const result = filtrarDocumentos(datos.documentos, FILTROS_VACIOS, catalogos)
    const estados = [...new Set(result.map((d) => d.estado))]
    expect(estados).toEqual(['publicado'])
  })

  it('excluye los no publicados incluso si coinciden con el texto', () => {
    const noPub = datos.documentos.find((d) => d.estado !== 'publicado')
    if (!noPub) return
    const result = filtrarDocumentos(
      datos.documentos,
      { ...FILTROS_VACIOS, texto: noPub.titulo.split(' ')[0]! },
      catalogos,
    )
    expect(result.map((d) => d.id)).not.toContain(noPub.id)
  })
})

describe('filtrarDocumentos — búsqueda de texto', () => {
  it('busca en el título', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado')!
    const palabra = doc.titulo.split(' ')[0]!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: palabra }, catalogos)
    expect(result.map((d) => d.id)).toContain(doc.id)
  })

  it('busca por número de pedido', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado' && d.numeroPedido)!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: doc.numeroPedido! }, catalogos)
    expect(result.map((d) => d.id)).toContain(doc.id)
  })

  it('busca por nombre de empresa del proveedor', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado' && d.proveedorId)!
    const proveedor = datos.proveedores.find((p) => p.id === doc.proveedorId)!
    const palabra = proveedor.empresa.split(' ')[0]!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: palabra }, catalogos)
    expect(result.map((d) => d.id)).toContain(doc.id)
  })

  it('busca por nombre del tipo documental', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado')!
    const tipo = datos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: tipo.nombre }, catalogos)
    expect(result.map((d) => d.id)).toContain(doc.id)
  })

  it('la búsqueda no distingue tildes ni mayúsculas', () => {
    const result1 = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: 'PEDIDO' }, catalogos)
    const result2 = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: 'pedido' }, catalogos)
    expect(result1.map((d) => d.id).sort()).toEqual(result2.map((d) => d.id).sort())
  })

  it('texto en blanco no descarta ningún publicado', () => {
    const sinFiltro = filtrarDocumentos(datos.documentos, FILTROS_VACIOS, catalogos)
    const conEspacios = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: '   ' }, catalogos)
    expect(conEspacios.length).toBe(sinFiltro.length)
  })

  it('texto que no existe da lista vacía', () => {
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, texto: 'zzz-no-existe-zzz' }, catalogos)
    expect(result).toHaveLength(0)
  })
})

describe('filtrarDocumentos — filtro por gestión', () => {
  it('filtra por año de gestión y solo devuelve de ese año', () => {
    const anios = aniosDisponibles(datos.documentos)
    if (anios.length === 0) return
    const anio = anios[0]!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, anio }, catalogos)
    expect(result.length).toBeGreaterThan(0)
    expect(result.every((d) => anioDeGestion(d) === anio)).toBe(true)
  })

  it('año inexistente da lista vacía', () => {
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, anio: '1900' }, catalogos)
    expect(result).toHaveLength(0)
  })
})

describe('filtrarDocumentos — filtros avanzados', () => {
  it('filtra por tipo documental', () => {
    const tipo = datos.tiposDocumentales[0]!
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, tipoDocumentalId: tipo.id }, catalogos)
    expect(result.every((d) => d.tipoDocumentalId === tipo.id)).toBe(true)
  })

  it('filtra por subtipo (clase) fiscalizacion', () => {
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, clase: 'fiscalizacion' }, catalogos)
    expect(result.every((d) => d.clase === 'fiscalizacion')).toBe(true)
    expect(result.length).toBeGreaterThan(0)
  })

  it('filtra por subtipo (clase) contrato', () => {
    const result = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, clase: 'contrato' }, catalogos)
    expect(result.every((d) => d.clase === 'contrato')).toBe(true)
  })

  it('texto y año de gestión se combinan (AND)', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado' && d.numeroPedido)!
    const anio = anioDeGestion(doc)
    const result = filtrarDocumentos(
      datos.documentos,
      { ...FILTROS_VACIOS, texto: doc.numeroPedido!, anio },
      catalogos,
    )
    expect(result.map((d) => d.id)).toContain(doc.id)
  })

  it('texto y año incompatibles dan lista vacía', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado' && d.numeroPedido)!
    const result = filtrarDocumentos(
      datos.documentos,
      { ...FILTROS_VACIOS, texto: doc.numeroPedido!, anio: '1900' },
      catalogos,
    )
    expect(result).toHaveLength(0)
  })
})

describe('datos de ejemplo — coherencia de campos', () => {
  it('los documentos publicados de Anexos Procesos tienen HES (c-hes)', () => {
    const conHES = datos.documentos.filter((d) => d.estado === 'publicado' && d.tipoDocumentalId === 'td-anexos-procesos')
    expect(conHES.length).toBeGreaterThan(0)
    for (const doc of conHES) {
      expect(doc.valoresCampos['c-hes'], `${doc.id} debe tener c-hes`).toBeTruthy()
    }
  })

  it('los valores de HES empiezan con 1000 y tienen 10 dígitos', () => {
    const conHES = datos.documentos.filter((d) => d.valoresCampos['c-hes'])
    for (const doc of conHES) {
      const hes = doc.valoresCampos['c-hes']!
      expect(hes, `${doc.id}: HES debe tener 10 dígitos`).toMatch(/^\d{10}$/)
      expect(hes.startsWith('1000'), `${doc.id}: HES debe empezar con 1000`).toBe(true)
    }
  })

  it('los documentos con ges usan formato 4500xxxxxx', () => {
    const conGes = datos.documentos.filter((d) => d.ges)
    expect(conGes.length).toBeGreaterThan(0)
    for (const doc of conGes) {
      expect(doc.ges, `${doc.id}: ges debe ser 4500xxxxxx`).toMatch(/^4500\d{6}$/)
    }
  })

  it('los documentos publicados tienen codigoDocumento (Ref. Gestor)', () => {
    const publicados = datos.documentos.filter((d) => d.estado === 'publicado')
    for (const doc of publicados) {
      expect(doc.codigoDocumento, `${doc.id} debe tener codigoDocumento`).toBeTruthy()
    }
  })
})

describe('anioDeGestion', () => {
  it('usa fechaDocumento si existe', () => {
    expect(anioDeGestion({ fechaDocumento: '2025-06-15', fechaRegistro: '2026-10-01' })).toBe('2025')
  })

  it('usa fechaRegistro cuando fechaDocumento es null', () => {
    expect(anioDeGestion({ fechaDocumento: null, fechaRegistro: '2026-10-01' })).toBe('2026')
  })
})

describe('nombreArchivoDescarga', () => {
  it('usa el código de barras como nombre y extensión .txt', () => {
    expect(nombreArchivoDescarga({ codigoBarras: '014230101' })).toBe('014230101.txt')
  })

  it('el nombre de archivo de un documento publicado es su codigoBarras + .txt', () => {
    const doc = datos.documentos.find((d) => d.estado === 'publicado')!
    expect(nombreArchivoDescarga(doc)).toBe(`${doc.codigoBarras}.txt`)
  })
})

describe('aniosDisponibles', () => {
  it('devuelve años únicos de publicados, de mayor a menor', () => {
    const anios = aniosDisponibles(datos.documentos)
    expect(anios.length).toBeGreaterThan(0)
    expect(new Set(anios).size).toBe(anios.length)
    for (let i = 0; i < anios.length - 1; i++) {
      expect(anios[i]! > anios[i + 1]!).toBe(true)
    }
  })

  it('no incluye años de documentos no publicados', () => {
    const soloNoPub = datos.documentos.filter((d) => d.estado !== 'publicado')
    if (soloNoPub.length === 0) return
    const anios = aniosDisponibles(soloNoPub)
    expect(anios).toHaveLength(0)
  })
})

describe('filtrarDocumentos — rango de fechas', () => {
  const todos = filtrarDocumentos(datos.documentos, FILTROS_VACIOS, catalogos)
  const fechaDe = (d: (typeof todos)[number]) => (d.fechaDocumento ?? d.fechaRegistro).slice(0, 10)

  it('«desde» y «hasta» incluyen sus propios días', () => {
    const fecha = fechaDe(todos[0]!)
    const exacto = filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, desde: fecha, hasta: fecha }, catalogos)
    expect(exacto.length).toBeGreaterThan(0)
    expect(exacto.every((d) => fechaDe(d) === fecha)).toBe(true)
  })

  it('recorta por cada extremo y un rango sin documentos da vacío', () => {
    const fechas = todos.map(fechaDe).sort()
    const mitad = fechas[Math.floor(fechas.length / 2)]!
    expect(filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, desde: mitad }, catalogos).every((d) => fechaDe(d) >= mitad)).toBe(true)
    expect(filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, hasta: mitad }, catalogos).every((d) => fechaDe(d) <= mitad)).toBe(true)
    expect(filtrarDocumentos(datos.documentos, { ...FILTROS_VACIOS, desde: '1900-01-01', hasta: '1900-12-31' }, catalogos)).toEqual([])
  })
})
