import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { CATALOGOS_DE_CAMPOS, TIPOS_DE_DATO } from '@/modelo'
import { descriptoresDelTipo } from '@/modulos/documentos/campos'
import { usoDeCampos, vistaDeCampos } from '@/modulos/administracion/usoDeCampos'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import previos from './descriptores-previos.json'
import { idDeCatalogo } from './catalogo'

/**
 * `descriptores-previos.json` es la «foto» de los 27 tipos tomada con el modelo anterior (antes de unificar los campos con
 * los catálogos): metadatos del tipo, datos fijos, marca «G» y los campos tal como los arma el formulario. El modelo
 * nuevo debe producir exactamente lo mismo.
 */
/** El tipo al que se le agregaron los campos del dibujo del cliente (Monto, HES, Boletín…). */
const ID_AMPLIADO = 'td-pago-a-proveedores-contratacion-directa'

describe('migración al modelo unificado: los 27 tipos no cambian', () => {
  it('se compararon 27 tipos y 171 campos del formulario', () => {
    expect(previos).toHaveLength(27)
    expect(previos.reduce((n, t) => n + t.descriptores.length, 0)).toBe(171)
    expect(datos.tiposDocumentales).toHaveLength(27)
  })

  it.each(previos.map((t) => [t.nombre, t] as const))('%s: mismos campos, etiquetas, obligatoriedad, valores por defecto y listas', (_nombre, previo) => {
    const tipo = datos.tiposDocumentales.find((t) => t.id === previo.id)!
    expect(tipo).toBeDefined()
    // Este tipo ya tiene los campos del dibujo del cliente además de los 4 de antes: los de antes siguen primero y sin cambios.
    const descriptores = descriptoresDelTipo(tipo, datos.campos)
    const ampliado = tipo.id === ID_AMPLIADO
    expect(ampliado ? descriptores.slice(0, previo.descriptores.length) : descriptores).toEqual(previo.descriptores)
    expect({
      nombre: tipo.nombre,
      clase: tipo.clase,
      gerenciaIds: tipo.gerenciaIds,
      plantillaOcr: tipo.plantillaOcr ?? null,
      comentario: tipo.comentario ?? null,
      camposBase: ampliado ? tipo.camposBase.slice(0, previo.camposBase.length) : tipo.camposBase,
    }).toEqual({
      nombre: previo.nombre,
      clase: previo.clase,
      gerenciaIds: previo.gerenciaIds,
      plantillaOcr: previo.plantillaOcr,
      comentario: previo.comentario,
      camposBase: previo.camposBase,
    })
    // La marca «G» se conserva sin interpretarla.
    expect(tipo.campos.map((c) => [c.campoId, c.cargaMasiva]).slice(0, previo.cargaMasiva.length)).toEqual(previo.cargaMasiva)
  })

  it('los 10 tipos provisionales conservan sus 4 campos', () => {
    const provisionales = datos.tiposDocumentales.filter((t) => t.comentario?.includes('PENDIENTE'))
    expect(provisionales).toHaveLength(10)
    for (const tipo of provisionales) {
      const etiquetas = descriptoresDelTipo(tipo, datos.campos).map((d) => d.etiqueta)
      expect(tipo.id === ID_AMPLIADO ? etiquetas.slice(0, 4) : etiquetas).toEqual(['Nivel PTD', 'Fecha de Inicio', 'Fecha Fin', 'RefGestión'])
    }
  })
})

describe('modelo unificado: catálogos, campos y tipos', () => {
  const catalogoDe = (id: string) => datos.catalogos.find((c) => c.id === id)?.nombre

  it('hay 27 catálogos con id y nombre, y cada campo pertenece a uno', () => {
    expect(datos.catalogos.map((c) => c.nombre)).toEqual([...CATALOGOS_DE_CAMPOS])
    expect(new Set(datos.catalogos.map((c) => c.id)).size).toBe(27)
    for (const campo of datos.campos) expect(catalogoDe(campo.catalogoId), campo.nombre).toBeDefined()
  })

  it('cada campo tiene un tipo de dato válido y los de tipo L tienen opciones', () => {
    for (const campo of datos.campos) {
      expect(TIPOS_DE_DATO).toContain(campo.tipoDato)
      expect(campo.tipoDato === 'L', campo.nombre).toBe(Boolean(campo.opciones?.length))
    }
  })

  it('el nombre de un campo no se repite dentro de su catálogo (sí entre catálogos)', () => {
    const claves = datos.campos.map((c) => `${c.catalogoId}|${c.nombre.toLowerCase()}`)
    expect(new Set(claves).size).toBe(claves.length)
    const matriculas = datos.campos.filter((c) => c.nombre === 'Matrícula').map((c) => catalogoDe(c.catalogoId))
    expect(matriculas.sort()).toEqual(['CSMS Salud', 'Recursos Humanos'])
  })

  it('Fecha de Inicio y Fecha Fin están en «Fecha»; RefGestión y Nivel PTD, en «Genérico»', () => {
    const de = (nombre: string) => catalogoDe(datos.campos.find((c) => c.nombre === nombre)!.catalogoId)
    expect(de('Fecha de Inicio')).toBe('Fecha')
    expect(de('Fecha Fin')).toBe('Fecha')
    expect(de('RefGestión')).toBe('Genérico')
    expect(de('Nivel PTD')).toBe('Genérico')
    expect(datos.campos.find((c) => c.base === 'fechaInicio')?.id).toBe(datos.campos.find((c) => c.nombre === 'Fecha de Inicio')?.id)
  })

  it('las listas reutilizables (Nivel PTD, Tipo de Proceso) son campos de tipo L con su valor por defecto', () => {
    const nivel = datos.campos.find((c) => c.id === 'c-nivel-ptd')!
    expect(nivel).toMatchObject({ tipoDato: 'L', opciones: ['Documento', 'Serie'], porDefecto: 'Documento' })
    const proceso = datos.campos.find((c) => c.id === 'c-tipo-de-proceso')!
    expect(proceso).toMatchObject({ tipoDato: 'L', porDefecto: 'Entrada' })
    expect(proceso.opciones).toContain('InterEdificio')
  })

  it('los cinco datos fijos del documento son campos del catálogo', () => {
    const bases = datos.campos.filter((c) => c.base).map((c) => c.base)
    expect(bases.sort()).toEqual(['contratoMarco', 'fechaFinal', 'fechaInicio', 'numeroPedido', 'proveedorId'])
  })

  it('cada tipo tiene sus tiempos AI / AC / CE y las gerencias que pueden usarlo', () => {
    for (const tipo of datos.tiposDocumentales) {
      expect(tipo.gerenciaIds.length, tipo.nombre).toBeGreaterThan(0)
      const tiempos = datos.retencion.find((r) => r.tipoDocumentalId === tipo.id)
      expect(tiempos, tipo.nombre).toBeDefined()
      expect(typeof tiempos!.tiempoAI + typeof tiempos!.tiempoAC + typeof tiempos!.tiempoCE).toBe('numbernumbernumber')
    }
  })

  it('los ids de catálogo salen del nombre', () => {
    expect(idDeCatalogo('Registro de Proveedores')).toBe('cat-registro-de-proveedores')
  })
})

describe('«Tipos que lo usan» y «Documentos» se calculan', () => {
  const vista = vistaDeCampos(datos.campos, datos.catalogos, datos.tiposDocumentales, datos.documentos)
  const de = (nombre: string, catalogo: string) => vista.find((c) => c.nombre === nombre && c.catalogo === catalogo)!

  it('no se guardan en los campos', () => {
    for (const campo of datos.campos) {
      expect(campo).not.toHaveProperty('tiposQueLoUsan')
      expect(campo).not.toHaveProperty('documentos')
    }
  })

  it('coinciden con los tipos y los documentos de los datos', () => {
    const nivel = de('Nivel PTD', 'Genérico')
    expect(nivel.tiposQueLoUsan).toBe(datos.tiposDocumentales.filter((t) => t.campos.some((c) => c.campoId === 'c-nivel-ptd')).length)
    expect(nivel.documentos).toBe(datos.documentos.filter((d) => (d.valoresCampos['c-nivel-ptd'] ?? '').trim() !== '').length)
    expect(nivel.tiposQueLoUsan).toBeGreaterThan(1)
    expect(nivel.documentos).toBeGreaterThan(0)
  })

  it('un dato fijo cuenta los tipos que lo piden y los documentos que lo tienen', () => {
    const inicio = de('Fecha de Inicio', 'Fecha')
    expect(inicio.tiposQueLoUsan).toBe(datos.tiposDocumentales.filter((t) => t.camposBase.some((b) => b.campo === 'fechaInicio') || t.campos.some((c) => c.campoId === 'c-fecha-de-inicio')).length)
    expect(inicio.documentos).toBe(datos.documentos.filter((d) => d.fechaInicio || (d.valoresCampos['c-fecha-de-inicio'] ?? '') !== '').length)
  })

  it('cambian si cambian los tipos o los documentos', () => {
    const campo = { id: 'c-x', base: undefined }
    const tipos = [{ campos: [{ campoId: 'c-x', orden: 1, obligatorio: false, cargaMasiva: false, identificador: false }], camposBase: [] }, { campos: [], camposBase: [] }]
    expect(usoDeCampos([campo], tipos, [{ valoresCampos: { 'c-x': 'a' } }, { valoresCampos: { 'c-x': '  ' } }, { valoresCampos: {} }]).get('c-x')).toEqual({ tiposQueLoUsan: 1, documentos: 1 })
    expect(usoDeCampos([campo], [], []).get('c-x')).toEqual({ tiposQueLoUsan: 0, documentos: 0 })
  })

  it('los campos de ejemplo que ningún tipo usa quedan en 0 y 0', () => {
    const sinUso = vista.filter((c) => c.tiposQueLoUsan === 0 && c.documentos === 0)
    expect(sinUso.length).toBeGreaterThanOrEqual(40)
    expect(sinUso.map((c) => c.id).every((id) => id.startsWith('ca-'))).toBe(true)
  })

  it('todo campo que piden los 27 tipos aparece en uso', () => {
    for (const tipo of datos.tiposDocumentales) {
      for (const c of tipo.campos) expect(vista.find((v) => v.id === c.campoId)!.tiposQueLoUsan, c.campoId).toBeGreaterThan(0)
    }
  })
})

describe('«N · Número» sigue disponible para campos nuevos', () => {
  it('se crea un campo numérico desde el catálogo y queda sin uso', async () => {
    const sv = serviciosDePrueba(JSON.parse(JSON.stringify(datos)))
    const admin = { usuarioId: 'u-admin', rol: 'administrador' as const }
    const nuevo = await sv.camposAdministrados.crear({ catalogo: 'Importaciones', nombre: 'Peso bruto', tipoDato: 'N', lista: '' }, admin)
    expect(nuevo).toMatchObject({ tipoDato: 'N', tiposQueLoUsan: 0, documentos: 0, catalogo: 'Importaciones' })
    expect(TIPOS_DE_DATO).toContain('N')
  })
})
