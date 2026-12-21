import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { tipoAplicaAGerencia } from '@/lib/gerencias'
import { grupoDe, gruposDeTipos, gruposVisiblesDeTipos, subtipoDe } from '@/lib/tiposDocumentales'
import { descriptoresDelTipo } from '@/modulos/documentos/campos'
import { construirCatalogo, idDeCampo, idDeEntradaCampo, slug, type CatalogoSga } from './catalogo'
import catalogoSga from './catalogo-sga.json'

const catalogo = catalogoSga as unknown as CatalogoSga

/** Los tipos documentales del catálogo, en orden. «Tipo › Subtipo»; si se llaman igual, solo el nombre. */
const NOMBRES = [
  'Financiera y Contable › Administración Tributaria',
  'Financiera y Contable › Estados Financieros',
  'Financiera y Contable › Asiento Contable',
  'Financiera y Contable › Libro Contable',
  'Contractual › Contrato Jurídico',
  'Contractual › Contrato SAP',
  'Contractual › Fiscalización de Contrato',
  'Contractual › Anexos Procesos',
  'Contractual › Cartas',
  'Contractual › Respaldos Adenda',
  'Administrativa › Correspondencia',
  'Administrativa › Información Administrativa',
  'Administrativa › Respaldos Magnéticos',
  'Administrativa › Publicidad y Marca',
  'Técnica › Documentos Técnicos',
  'Técnica › Reportes',
  'Seguridad y Salud › Comprobante RT y EPP',
  'Seguridad y Salud › Documentos SMS',
  'Materiales › Entrada de Material',
  'Materiales › Formulario Recepción/Entrega de Materiales',
  'Materiales › Salida de Material',
  'Jurídico › Biblioteca JUR',
  'Proceso de Contratación › Respaldos Magnéticos',
  'Información Técnica',
  'Información Confidencial',
  'Proceso de enajenación',
  'Recepción de Materiales',
  'PAGO A PROVEEDORES - CONTRATACION DIRECTA',
]

const tipoPor = (id: string) => catalogo.tipos.find((t) => t.id === id)!
/** Las etiquetas de un tipo, en el orden del catálogo. */
const etiquetasDe = (id: string) => tipoPor(id).campos.map((c) => c.etiqueta)

describe('catálogo de tipos documentales nuevos', () => {
  it('es un solo archivo, con su comentario', () => {
    expect(catalogo.comentario).toContain('TIPOS DOCUMENTALES Y CAMPOS')
  })

  it('tiene los tipos del archivo, con sus nombres y en su orden', () => {
    expect(datos.tiposDocumentales.map((t) => t.nombre)).toEqual(NOMBRES)
    expect(new Set(datos.tiposDocumentales.map((t) => t.id)).size).toBe(NOMBRES.length)
  })

  it('los dos tipos que el archivo no define con campos quedan vacíos y marcados PENDIENTE', () => {
    for (const id of ['td-proceso-de-enajenacion', 'td-recepcion-de-materiales']) {
      expect(tipoPor(id).campos, id).toEqual([])
      expect(tipoPor(id).comentario, id).toMatch(/PENDIENTE/)
    }
    const conCampos = catalogo.tipos.filter((t) => t.campos.length > 0)
    expect(conCampos).toHaveLength(NOMBRES.length - 2)
    for (const tipo of conCampos) expect(tipo.comentario, tipo.nombre).toBeUndefined()
  })

  it('todos los tipos aplican a la gerencia general', () => {
    for (const tipo of datos.tiposDocumentales) expect(tipoAplicaAGerencia(tipo.gerenciaIds, 'g-peb', datos.gerencias), tipo.nombre).toBe(true)
  })
})

describe('Tipo documental y Subtipo documental', () => {
  it('el selector tiene los tipos de la imagen en el orden indicado', () => {
    const grupos = gruposVisiblesDeTipos(datos.tiposDocumentales)
    expect(grupos.map((g) => g.grupo)).toEqual(['Financiera y Contable', 'Contractual', 'Administrativa', 'Técnica', 'Seguridad y Salud', 'Materiales', 'Jurídico'])
    expect(grupos.find((g) => g.grupo === 'Contractual')!.tipos.map(subtipoDe)).toEqual(['Contrato Jurídico', 'Contrato SAP', 'Fiscalización de Contrato', 'Anexos Procesos', 'Cartas', 'Respaldos Adenda'])
    expect(grupos.find((g) => g.grupo === 'Financiera y Contable')!.tipos.map(subtipoDe)).toEqual(['Administración Tributaria', 'Estados Financieros', 'Asiento Contable', 'Libro Contable'])
    expect(grupos.find((g) => g.grupo === 'Administrativa')!.tipos.map(subtipoDe)).toEqual(['Correspondencia', 'Información Administrativa', 'Respaldos Magnéticos', 'Publicidad y Marca'])
    for (const id of ['td-respaldos-magneticos', 'td-informacion-tecnica', 'td-informacion-confidencial', 'td-proceso-de-enajenacion', 'td-recepcion-de-materiales', 'td-pago-a-proveedores-contratacion-directa']) {
      expect(tipoPor(id).visibleEnSelector, id).toBe(false)
    }
  })

  it('el nombre es «Tipo › Subtipo», o solo el nombre si se llaman igual', () => {
    for (const tipo of datos.tiposDocumentales) {
      const grupo = grupoDe(tipo)
      const subtipo = subtipoDe(tipo)
      expect(tipo.nombre, tipo.id).toBe(slug(grupo) === slug(subtipo) ? subtipo : `${grupo} › ${subtipo}`)
    }
  })

  it('un tipo sin subtipos aparte (por ejemplo, uno creado a mano) es su propio tipo y subtipo', () => {
    expect(grupoDe({ nombre: 'Algo nuevo' })).toBe('Algo nuevo')
    expect(subtipoDe({ nombre: 'Algo nuevo' })).toBe('Algo nuevo')
    expect(gruposDeTipos([{ nombre: 'A' }, { nombre: 'B', grupo: 'A', subtipo: 'B2' }]).map((g) => [g.grupo, g.tipos.length])).toEqual([['A', 2]])
  })
})

describe('los campos: no entran los que el archivo marca con x ni los «No se utiliza»', () => {
  it('Anexos Procesos: sin DIPs (marcado con x)', () => {
    expect(etiquetasDe('td-anexos-procesos')).toEqual(['Addenda No.', 'Código de Proveedor', 'Contrato Marco/Pedido', 'HES', 'No. AJUR', 'Proveedor', 'Solicitud de Pedido'])
  })

  it('Comprobante RT y EPP: sin Lugar de Trabajo ni Matrícula (marcados con x)', () => {
    expect(etiquetasDe('td-comprobante-rt-y-epp')).toEqual(['Gerencia', 'Gestión', 'Nombre y Apellido', 'Nro. Solicitud'])
  })

  it('Contrato Jurídico: sin Addendas No., Anulado ni Contrato Jurídico', () => {
    expect(etiquetasDe('td-contrato-juridico')).toEqual(['Addenda No.', 'Código de Proveedor', 'Contrato Marco/Pedido', 'No. AJUR', 'Objeto', 'Proveedor', 'Solicitud de Pedido'])
  })

  it('Documentos Técnicos: sin los campos de obra y equipo ni RefGerencia, como en el mockup', () => {
    expect(etiquetasDe('td-documentos-tecnicos')).toEqual(['No. AJUR', 'Objeto', 'Proveedor', 'Contrato Marco/Pedido', 'Gestión'])
  })

  it('ningún tipo trae un campo que diga «No se utiliza», ni RefEmpresa', () => {
    for (const tipo of catalogo.tipos) {
      for (const campo of tipo.campos) {
        expect(campo.etiqueta, tipo.nombre).not.toMatch(/no se utiliza/i)
        expect(slug(campo.etiqueta), tipo.nombre).not.toBe('refempresa')
      }
    }
  })

  it('un campo no se repite dentro de su tipo', () => {
    for (const tipo of catalogo.tipos) {
      const ids = tipo.campos.map(idDeEntradaCampo)
      expect(new Set(ids).size, tipo.nombre).toBe(ids.length)
    }
  })

  it('Administración Tributaria tiene listas propias sin alterar campos homónimos', () => {
    const tributaria = tipoPor('td-administracion-tributaria')
    const campo = (etiqueta: string) => tributaria.campos.find((c) => c.etiqueta === etiqueta)

    expect(campo('Bloque')).toMatchObject({
      id: 'administracion-tributaria-bloque',
      control: 'lista',
      opciones: ['San Alberto', 'Sábalo', 'Itaú', 'Ingre', 'Corporativo'],
    })
    expect(campo('Período - Mes')).toMatchObject({
      control: 'lista',
      opciones: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
    })
    expect(campo('Gestor (Nombres y Apellidos)')).toMatchObject({ control: 'texto' })
    expect(campo('Sociedad')).toMatchObject({
      id: 'financiera-sociedad',
      control: 'lista',
      opciones: ['PEB — Petrobras Bolivia S.A.', 'PEB Operaciones', 'Consorcio San Alberto', 'Consorcio Sábalo'],
    })
    expect(tipoPor('td-estados-financieros').campos.find((c) => c.etiqueta === 'Sociedad')).toMatchObject({
      id: 'financiera-sociedad',
      control: 'lista',
      opciones: ['PEB — Petrobras Bolivia S.A.', 'PEB Operaciones', 'Consorcio San Alberto', 'Consorcio Sábalo'],
    })
    expect(tipoPor('td-libro-contable').campos.find((c) => c.etiqueta === 'Libro Contable')).toMatchObject({
      control: 'lista',
      opciones: ['Libro Diario', 'Libro Mayor', 'Libro de Compras IVA', 'Libro de Ventas IVA'],
    })
    expect(tipoPor('td-libro-contable').campos.find((c) => c.etiqueta === 'Sociedad')).toMatchObject({
      id: 'financiera-sociedad',
      control: 'lista',
      opciones: ['PEB — Petrobras Bolivia S.A.', 'PEB Operaciones', 'Consorcio San Alberto', 'Consorcio Sábalo'],
    })

    const otroTipo = { id: 'td-prueba-bloque', nombre: 'Otro tipo', campos: [{ etiqueta: 'Bloque', control: 'texto' as const }] }
    const resultado = construirCatalogo({ ...catalogo, tipos: [tributaria, otroTipo] })
    expect(resultado.campos.find((c) => c.id === 'c-administracion-tributaria-bloque')).toMatchObject({
      nombre: 'Bloque',
      tipoDato: 'L',
      opciones: ['San Alberto', 'Sábalo', 'Itaú', 'Ingre', 'Corporativo'],
    })
    expect(resultado.campos.find((c) => c.id === 'c-bloque')).toMatchObject({ nombre: 'Bloque', tipoDato: 'T' })
    const descriptorTributario = descriptoresDelTipo(
      resultado.tiposDocumentales.find((t) => t.id === tributaria.id),
      resultado.campos,
    ).find((d) => d.etiqueta === 'Bloque')
    const descriptorOtro = descriptoresDelTipo(
      resultado.tiposDocumentales.find((t) => t.id === otroTipo.id),
      resultado.campos,
    ).find((d) => d.etiqueta === 'Bloque')
    expect(descriptorTributario).toMatchObject({
      clave: 'valoresCampos.c-administracion-tributaria-bloque',
      control: 'lista',
      opciones: ['San Alberto', 'Sábalo', 'Itaú', 'Ingre', 'Corporativo'],
    })
    expect(descriptorOtro).toMatchObject({ clave: 'valoresCampos.c-bloque', control: 'texto' })
    expect(catalogo.listas['Nivel PTD']?.opciones).toEqual(['Nivel 1 — Público Interno', 'Nivel 2 — Restringido', 'Nivel 3 — Confidencial'])

    const estados = descriptoresDelTipo(datos.tiposDocumentales.find((t) => t.id === 'td-estados-financieros'), datos.campos)
    expect(estados.find((d) => d.etiqueta === 'Sociedad')).toMatchObject({
      clave: 'valoresCampos.c-financiera-sociedad',
      control: 'lista',
      opciones: ['PEB — Petrobras Bolivia S.A.', 'PEB Operaciones', 'Consorcio San Alberto', 'Consorcio Sábalo'],
    })
    const libro = descriptoresDelTipo(datos.tiposDocumentales.find((t) => t.id === 'td-libro-contable'), datos.campos)
    expect(libro.find((d) => d.etiqueta === 'Libro Contable')).toMatchObject({
      control: 'lista',
      opciones: ['Libro Diario', 'Libro Mayor', 'Libro de Compras IVA', 'Libro de Ventas IVA'],
    })
    expect(
      datos.documentos
        .filter((documento) => documento.tipoDocumentalId === 'td-estados-financieros')
        .every(
          (documento) =>
            documento.valoresCampos['c-financiera-sociedad'] === 'Consorcio San Alberto',
        ),
    ).toBe(true)
  })
})

/** Los campos con asterisco del mockup, por subtipo: sin ellos no se puede guardar el documento. */
const OBLIGATORIOS_DEL_MOCKUP: Record<string, string[]> = {
  'td-estados-financieros': ['Objeto', 'Gestión', 'Sociedad'],
  'td-libro-contable': ['Gestión', 'Libro Contable', 'Período - Mes', 'Sociedad'],
  'td-contrato-juridico': ['Código de Proveedor', 'Contrato Marco/Pedido', 'No. AJUR', 'Objeto', 'Proveedor'],
  'td-contrato-sap': ['Código de Proveedor', 'Contrato Marco/Pedido', 'Proveedor', 'Solicitud de Pedido'],
  'td-respaldos-magneticos': ['Bloque', 'Referencia', 'RefGestión', 'Sociedad'],
  'td-anexos-procesos': ['Código de Proveedor', 'Contrato Marco/Pedido', 'Proveedor', 'Solicitud de Pedido'],
  'td-cartas': ['Contrato Marco/Pedido', 'Destino', 'Emisor', 'Objeto', 'Recepción: Código, Cite, COMEP, Guía de remesas', 'Gestión', 'Tipo de Proceso'],
  'td-respaldos-adenda': ['Addenda No.', 'Contrato Marco/Pedido', 'No. AJUR', 'Objeto', 'Código de Proveedor', 'Proveedor'],
  'td-documentos-tecnicos': ['Objeto', 'Gestión'],
  'td-informacion-administrativa': ['Objeto', 'Fecha Inicio', 'Nro. Solicitud', 'Gestión'],
  'td-informacion-tecnica': ['Nro. Solicitud', 'Objeto', 'RefGestión'],
  'td-documentos-sms': ['Bloque', 'Gestión', 'Objeto'],
  'td-reportes': ['Fecha Inicio', 'Objeto', 'Gestión', 'Reporte', 'Tipo de Reporte Diario'],
}

describe('los obligatorios que muestra el mockup', () => {
  it.each(Object.entries(OBLIGATORIOS_DEL_MOCKUP))('%s', (id, obligatorios) => {
    expect(tipoPor(id).campos.filter((c) => c.obligatorio).map((c) => c.etiqueta)).toEqual(obligatorios)
  })

  it('los campos de cada subtipo son los del mockup, en su orden', () => {
    expect(etiquetasDe('td-cartas')).toEqual(['Contrato Marco/Pedido', 'Destino', 'Emisor', 'Objeto', 'Recepción: Código, Cite, COMEP, Guía de remesas', 'Gestión', 'Solicitud de Pedido', 'Tipo de Proceso'])
    expect(etiquetasDe('td-libro-contable')).toEqual(['Gestión', 'Libro Contable', 'Período - Mes', 'Sociedad', 'Volumen/Tomo'])
    expect(etiquetasDe('td-informacion-tecnica')).toEqual(['No. AJUR', 'Nro. Solicitud', 'Objeto', 'Proveedor', 'RefGestión'])
    expect(etiquetasDe('td-documentos-sms')).toEqual(['Proveedor', 'Bloque', 'Gestión', 'Objeto'])
    expect(etiquetasDe('td-entrada-de-material')).toEqual(['BRM', 'Código de Proveedor', 'Contrato Marco/Pedido', 'Orden de Servicio', 'Proveedor', 'Objeto'])
    expect(etiquetasDe('td-formulario-recepcion-entrega-de-materiales')).toEqual(['Bloque', 'Nro. Aviso', 'Nro. Formulario', 'Nro. OT', 'Nro. Pedido de Compra', 'Objeto'])
    expect(etiquetasDe('td-salida-de-material')).toEqual(['Código Material', 'Número de Documento', 'Orden Material/Nro. Reserva', 'Gestión'])
    expect(etiquetasDe('td-biblioteca-jur')).toHaveLength(15)
    const reunion = tipoPor('td-biblioteca-jur').campos.find((c) => c.etiqueta === 'Tipo de Reunión')
    expect(reunion?.opciones).toEqual(['Directorio', 'Comité Operativo', 'Asamblea de Accionistas', 'Comité Técnico', 'Reunión Interinstitucional'])
    expect(tipoPor('td-biblioteca-jur').campos.find((c) => c.etiqueta === 'Periodicidad')?.opciones).toEqual(['Mensual', 'Trimestral', 'Semestral', 'Anual', 'Eventual'])
  })

  it('Emisor en Cartas es una lista sin cambiar el campo Emisor de otros tipos', () => {
    const emisorCartas = descriptoresDelTipo(datos.tiposDocumentales.find((t) => t.id === 'td-cartas'), datos.campos)
      .find((campo) => campo.etiqueta === 'Emisor')
    const emisorCorrespondencia = descriptoresDelTipo(
      datos.tiposDocumentales.find((t) => t.id === 'td-correspondencia'),
      datos.campos,
    ).find((campo) => campo.etiqueta === 'Emisor')

    expect(emisorCartas).toMatchObject({
      clave: 'valoresCampos.c-cartas-emisor',
      control: 'lista',
      opciones: ['PEB', 'YPFB', 'ANH', 'SIN', 'Contratista / Proveedor'],
    })
    expect(emisorCorrespondencia).toMatchObject({ clave: 'valoresCampos.c-emisor', control: 'lista', opciones: ['PEB', 'YPFB', 'ANH', 'SIN', 'Contratista / Proveedor'] })
  })

  it('Cartas y Respaldos Adenda muestran sus opciones de lista solicitadas', () => {
    const tipoDeProceso = descriptoresDelTipo(datos.tiposDocumentales.find((t) => t.id === 'td-cartas'), datos.campos)
      .find((campo) => campo.etiqueta === 'Tipo de Proceso')

    expect(tipoDeProceso).toMatchObject({
      clave: 'valoresCampos.c-cartas-tipo-de-proceso',
      control: 'lista',
      opciones: ['Licitación Pública', 'Contratación Directa', 'Concurso de Precios', 'Adenda'],
    })
  })
})

describe('cómo se arman los campos', () => {
  it('el cliente pide el proveedor como texto libre: el selector de proveedores solo queda en tipos ocultos', () => {
    for (const tipo of catalogo.tipos) {
      const proveedor = tipo.campos.find((c) => c.etiqueta === 'Proveedor')
      if (!proveedor) continue
      if (tipo.visibleEnSelector === false) {
        if (proveedor.control === 'proveedor') expect(proveedor, tipo.nombre).toMatchObject({ base: 'proveedorId' })
      } else {
        expect(proveedor.control, tipo.nombre).not.toBe('proveedor')
      }
    }
  })

  it('Número, Fecha y Texto salen del tipo de campo del archivo', () => {
    const de = (id: string, etiqueta: string) => tipoPor(id).campos.find((c) => c.etiqueta === etiqueta)
    expect(de('td-anexos-procesos', 'Addenda No.')).toMatchObject({ control: 'numero' })
    expect(de('td-administracion-tributaria', 'Gestor (Nombres y Apellidos)')).toMatchObject({ control: 'texto' })
    expect(de('td-administracion-tributaria', 'Gestión')).toMatchObject({ control: 'numero' })
    expect(de('td-asiento-contable', 'Fecha de Contabilización')).toMatchObject({ control: 'fecha' })
  })

  it('las listas que ya tenían sus opciones las conservan', () => {
    const nivel = datos.campos.find((c) => c.id === idDeCampo('Nivel PTD'))!
    expect(nivel.opciones).toEqual(['Nivel 1 — Público Interno', 'Nivel 2 — Restringido', 'Nivel 3 — Confidencial'])
    const proceso = datos.campos.find((c) => c.id === idDeCampo('Tipo de Proceso'))!
    expect(proceso.opciones).toEqual(['Licitación Pública', 'Contratación Directa', 'Concurso de Precios', 'Adenda'])
  })

  it('los campos de tipo lista siempre traen opciones; Bloque, Moneda y Estado de Poder ya tienen las suyas', () => {
    for (const campo of datos.campos) expect(campo.tipoDato === 'L', campo.nombre).toBe(Boolean(campo.opciones?.length))
    for (const nombre of ['Bloque', 'Moneda', 'Estado de Poder']) {
      const campo = datos.campos.find((c) => c.id === idDeCampo(nombre))
      if (campo) expect(campo.tipoDato, nombre).toBe('L')
    }
    const libro = datos.campos.find((c) => c.id === idDeCampo('Libro Contable'))!
    expect(libro).toMatchObject({
      tipoDato: 'L',
      opciones: ['Libro Diario', 'Libro Mayor', 'Libro de Compras IVA', 'Libro de Ventas IVA'],
    })
  })

  it('Solicitud de Pedido y Contrato Marco/Pedido son obligatorios en Anexos Procesos y Contrato SAP', () => {
    for (const id of ['td-anexos-procesos', 'td-contrato-sap']) {
      const tipo = datos.tiposDocumentales.find((t) => t.id === id)!
      expect(tipo.camposBase.find((c) => c.campo === 'numeroPedido')?.obligatorio, id).toBe(true)
      expect(tipo.camposBase.find((c) => c.campo === 'contratoMarco')?.obligatorio, id).toBe(true)
    }
  })

  it('Administración Tributaria: son obligatorios todos sus campos', () => {
    const tipo = tipoPor('td-administracion-tributaria')
    expect(tipo.campos.filter((c) => c.obligatorio).map((c) => c.etiqueta)).toEqual([
      'Bloque',
      'Objeto',
      'Período - Mes',
      'Gestión',
      'Gestor (Nombres y Apellidos)',
      'Sociedad',
    ])
  })

  it('cuatro tipos se leen con una plantilla del servicio de OCR', () => {
    const conPlantilla = catalogo.tipos.filter((t) => t.plantillaOcr).map((t) => [t.id, t.plantillaOcr])
    expect(conPlantilla).toEqual([
      ['td-contrato-sap', 'td-contrato'],
      ['td-fiscalizacion-de-contrato', 'td-bm'],
      ['td-anexos-procesos', 'td-pedido'],
      ['td-pago-a-proveedores-contratacion-directa', 'td-factura'],
    ])
  })
})

describe('el formato del catálogo', () => {
  it('rechaza un tipo con el id repetido', () => {
    const repetido: CatalogoSga = { ...catalogo, tipos: [catalogo.tipos[0]!, catalogo.tipos[0]!] }
    expect(() => construirCatalogo(repetido)).toThrow(/repite el id/)
  })

  it('rechaza una lista sin opciones', () => {
    const sinOpciones: CatalogoSga = { ...catalogo, tipos: [{ id: 'td-x', nombre: 'X', campos: [{ etiqueta: 'Algo', control: 'lista' }] }] }
    expect(() => construirCatalogo(sinOpciones)).toThrow(/lista sin opciones/)
  })
})

describe('datos de ejemplo con el catálogo nuevo', () => {
  it('cada documento es de un tipo real y solo tiene campos propios de su tipo', () => {
    for (const doc of datos.documentos) {
      const tipo = datos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)
      expect(tipo, doc.id).toBeDefined()
      const propios = new Set(tipo!.campos.map((c) => c.campoId))
      for (const campoId of Object.keys(doc.valoresCampos)) expect(propios.has(campoId), `${doc.id}: ${campoId}`).toBe(true)
    }
  })

  it('cada solicitud pide solo tipos que existen', () => {
    const ids = new Set(datos.tiposDocumentales.map((t) => t.id))
    for (const s of datos.solicitudes) for (const id of s.tipoDocumentalIds) expect(ids.has(id), `${s.codigoGenerico}: ${id}`).toBe(true)
  })

  it('cada tipo tiene sus tiempos de retención', () => {
    for (const tipo of datos.tiposDocumentales) expect(datos.retencion.some((r) => r.tipoDocumentalId === tipo.id), tipo.nombre).toBe(true)
  })
})
