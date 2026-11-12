import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { tipoAplicaAGerencia } from '@/lib/gerencias'
import { construirCatalogo, idDeCampo, slug, type CatalogoSga } from './catalogo'
import catalogoSga from './catalogo-sga.json'

const catalogo = catalogoSga as unknown as CatalogoSga

const NOMBRES_REALES = [
  'Actas de Apertura',
  'Anexos Procesos',
  'Cartas',
  'Clasificador de Documentos del Proveedor',
  'Comprobante RT y EPP',
  'Contrato SAP',
  'CORRESPONDENCIA',
  'Datos del Personal PEB',
  'Documentacion oficina La Paz',
  'Documentacion oficina Sucre',
  'Documentos técnicos',
  'Estados Financieros',
  'FILE DEL PERSONAL',
  'Fiscalización de Contratos Administrativos',
  'GESTION DE PAGO DE SUELDO',
  'Información Administrativa',
  'INFORMACION CONFIDENCIAL',
  'Información Financiera',
  'Información Técnica',
  'Migración ADM',
  'Migración Boletín de Medición',
  'MIGRACION CAJAS_CUSTODIA EXTERNA',
  'PAGO A PROVEEDORES - CONTRATACION DIRECTA',
  'PAGO A PROVEEDORES - CONTRATO MARCO',
  'Proceso de Contratación',
  'Respaldos Adenda',
  'Resumen Ejecutivo',
]

/** Las etiquetas de un tipo, en el orden del catálogo. */
const etiquetasDe = (nombre: string) => catalogo.tipos.find((t) => t.nombre === nombre)!.campos.map((c) => c.etiqueta)
const campoDe = (nombre: string, etiqueta: string) => catalogo.tipos.find((t) => t.nombre === nombre)!.campos.find((c) => c.etiqueta === etiqueta)!

describe('catálogo real del SGA', () => {
  it('es un solo archivo, con su comentario', () => {
    expect(catalogo.comentario).toBe('catálogo real del SGA, se irá completando')
    expect(Object.keys(datos).includes('campos')).toBe(true)
  })

  it('tiene los 27 tipos documentales, con los nombres exactos y en orden', () => {
    expect(datos.tiposDocumentales.map((t) => t.nombre)).toEqual(NOMBRES_REALES)
    expect(datos.tiposDocumentales).toHaveLength(27)
    expect(new Set(datos.tiposDocumentales.map((t) => t.id)).size).toBe(27)
  })

  it('todos los tipos tienen campos', () => {
    for (const tipo of datos.tiposDocumentales) {
      expect(tipo.camposBase.length + tipo.campos.length, tipo.nombre).toBeGreaterThan(0)
    }
  })

  const ID_CON_CAMPOS_DEL_CLIENTE = 'td-pago-a-proveedores-contratacion-directa'

  it('los tipos que siguen pendientes llevan los 4 provisionales y el comentario PENDIENTE', () => {
    const conocidos = ['Anexos Procesos', 'Cartas', 'Clasificador de Documentos del Proveedor', 'Comprobante RT y EPP', 'Contrato SAP', 'CORRESPONDENCIA', 'Datos del Personal PEB', 'Documentacion oficina La Paz', 'Documentacion oficina Sucre', 'Documentos técnicos', 'Estados Financieros', 'FILE DEL PERSONAL', 'Fiscalización de Contratos Administrativos', 'GESTION DE PAGO DE SUELDO', 'Información Administrativa', 'INFORMACION CONFIDENCIAL', 'Información Financiera']
    const pendientes = catalogo.tipos.filter((t) => !conocidos.includes(t.nombre))
    expect(pendientes).toHaveLength(10)
    for (const tipo of pendientes) {
      expect(tipo.comentario, tipo.nombre).toBe('PENDIENTE: campos reales de este tipo')
      const campos = tipo.campos.map((c) => [c.etiqueta, c.control])
      // «Pago a proveedores - contratación directa» ya tiene más campos (los del dibujo del cliente): los 4 provisionales siguen primero.
      expect(tipo.id === ID_CON_CAMPOS_DEL_CLIENTE ? campos.slice(0, 4) : campos, tipo.nombre).toEqual([
        ['Nivel PTD', 'lista'],
        ['Fecha de Inicio', 'fecha'],
        ['Fecha Fin', 'fecha'],
        ['RefGestión', 'texto'],
      ])
    }
    for (const tipo of catalogo.tipos.filter((t) => conocidos.includes(t.nombre))) expect(tipo.comentario, tipo.nombre).toBeUndefined()
  })

  describe('campos de cada tipo con campos confirmados, en el orden indicado', () => {
    it('tipos 11 a 18', () => {
      expect(etiquetasDe('Documentos técnicos')).toEqual([
        'RefNotasAclaratorias', 'RefGerencia', 'RefEmpresa', 'Objeto', 'No.AJUR', 'Codigo plano PEP',
        'TAG de Equipo', 'Codigo Externo', 'No. de Obra', 'Obra', 'RefGestión', 'Proveedor',
        'Tipo de Documento Técnico', 'NRO SOLICITUD',
      ])
      expect(etiquetasDe('Estados Financieros')).toEqual(['Sociedad', 'Nivel PTD', 'RefGerencia', 'Proveedor', 'RefGestión', 'Objeto', 'NRO SOLICITUD'])
      expect(etiquetasDe('FILE DEL PERSONAL')).toEqual(['Carnet de Identidad', 'Matrícula', 'Nombres y Apellidos 2', 'Responsable/Gestor (Nombres y Apellidos)', 'Llave'])
      expect(etiquetasDe('Fiscalización de Contratos Administrativos')).toEqual([
        'Proveedor', 'Código de Proveedor', 'Orden de Servicio', 'Contrato Marco/Pedido', 'HES', 'No.AJUR',
        'Boletin de Medición', 'Objeto', 'Fecha Fin', 'Fecha de Inicio', 'RefGestión', 'Periodo de Medición',
        'Orden de Servicio (OT)', 'Prefactura', "Análisis Preliminar de Riesgo (APR'S)", "Permisos de Trabajo (PT's)",
        'Otros', 'Proforma - Cotización', 'Respaldos Adjuntos',
      ])
      expect(etiquetasDe('GESTION DE PAGO DE SUELDO')).toEqual(['Descripción', 'ENTIDAD', 'Fecha de Inicio', 'Fecha Fin', 'Período - Mes', 'Ejercicio', 'Empresa'])
      expect(etiquetasDe('Información Administrativa')).toEqual([
        'Contrato Marco/Pedido', 'Tipo de Documento', 'Tipo de Servicio', 'Lugar-Ubicación', 'Descripción',
        'Volumen/Tomo', 'Desde', 'Hasta', 'Fecha de Inicio', 'Fecha Fin', 'RefGestión', 'Proveedor', 'NRO SOLICITUD',
      ])
      expect(etiquetasDe('INFORMACION CONFIDENCIAL')).toEqual(['Solicitud', 'No. de Caja', 'Precinto 1', 'Precinto 2', 'Referencia'])
      expect(etiquetasDe('Información Financiera')).toEqual(['Código de Proveedor', 'Proveedor', 'NIT', 'RefGestión', 'Descripción'])
    })

    it('las listas propias tienen todas las opciones y valores por defecto', () => {
      expect(campoDe('Documentos técnicos', 'Tipo de Documento Técnico')).toMatchObject({
        control: 'lista',
        porDefecto: 'Control de calidad',
        opciones: [
          'Control de calidad', 'Cuadernillo soportes', 'Diagrama de conexionado', 'Diagrama de lazos',
          'Especificacón Técnica', 'Estructuras metalicas', 'Garantia de calidad', 'Hoja de datos',
          'Lista de cables', 'Lista de filtros', 'Lista de documentos', 'Lista equipos', 'Lista materiales',
          'Lista valvulas', 'Manual de operaciones y mantenimiento', 'Memoria de calculo', 'Performance Test',
          'Planilla de hierros', 'Plano de arquitectura', 'Plano de canalizaciones electricas',
          'Plano clasificación área', 'Plano construcción', 'Plano diagrama conexionado', 'Plano diagrama funcional',
          'Plano fundaciones', 'Plano isometricos', 'Plano Layout', 'Plano Skid', 'Plano típico montaje',
          'Plano unifilar', 'Databook (hojas de datos, manuales de operaciones y mantenimiento,PID, listado de partes)',
          'PID/PFD', 'Sin Definir', 'Catalogo', 'As Built',
        ],
      })
      expect(campoDe('Información Administrativa', 'Tipo de Documento')).toMatchObject({
        porDefecto: 'Control de Caja Chica',
        opciones: [
          'Control de Caja Chica', 'Ubicación del Personal en Alojamiento', 'Orden de Vuelos',
          'Formato de Solicitud de Apoyo Logístico', 'Informes Mensuales de Descarga de Sustancias Controladas',
          'Documentos Personal de la Empresa', 'Evaluación operativa por Visitante Personal',
          'Planilla de resumen para pago de alojamiento y alimentacion', 'Respaldos de Archivo',
          'Respaldos de Contrato', 'Otros',
        ],
      })
    })

    it('Anexos Procesos', () => {
      expect(etiquetasDe('Anexos Procesos')).toEqual(['Solicitud de Pedido', 'Contrato Marco/Pedido', 'Proveedor', 'Código de Proveedor', 'HES', 'Addenda No.', 'No. AJUR', 'DIPs'])
      expect(campoDe('Anexos Procesos', 'DIPs').control).toBe('casilla')
    })

    it('Cartas', () => {
      expect(etiquetasDe('Cartas')).toEqual([
        'Solicitud de Pedido',
        'Contrato Marco/Pedido',
        'RefGestor',
        'Recepción: Código, CITE; COMEP; Guía de Remesas;',
        'Objeto',
        'Fecha',
        'Tipo de Proceso',
        'Emisor',
        'Destino',
        'RefGestión',
      ])
      expect(campoDe('Cartas', 'Fecha').control).toBe('fecha')
      expect(campoDe('Cartas', 'Tipo de Proceso').comentario).toMatch(/PENDIENTE/)
    })

    it('Clasificador de Documentos del Proveedor', () => {
      expect(etiquetasDe('Clasificador de Documentos del Proveedor')).toEqual([
        'Código de Proveedor',
        'Proveedor',
        'Clasificador de Documentos del Proveedor',
        'Documentos para anexar',
        'Ubicación en Sección de Dossier',
        'NRO SOLICITUD',
      ])
    })

    it('Comprobante RT y EPP: todos obligatorios y de texto, con una Gerencia propia', () => {
      const campos = catalogo.tipos.find((t) => t.nombre === 'Comprobante RT y EPP')!.campos
      expect(campos.map((c) => c.etiqueta)).toEqual(['Lugar de Trabajo', 'NRO SOLICITUD', 'Nombre y Apellido', 'Matrícula', 'Gerencia', 'Gestión'])
      expect(campos.every((c) => c.obligatorio && c.control === 'texto')).toBe(true)
    })

    it('Contrato SAP', () => {
      expect(etiquetasDe('Contrato SAP')).toEqual(['Solicitud de Pedido', 'Contrato Marco/Pedido', 'Proveedor', 'Código de Proveedor'])
    })

    it('CORRESPONDENCIA', () => {
      expect(etiquetasDe('CORRESPONDENCIA')).toEqual([
        'RefGestor',
        'Objeto',
        'Nivel PTD',
        'Tipo de Proceso',
        'Emisor',
        'Destino',
        'RefGestión',
        'Recepción: Código, CITE; COMEP; Guía de Remesas;',
        'Volumen/Tomo',
        'NRO SOLICITUD',
      ])
    })

    it('Datos del Personal PEB: solo la matrícula, obligatoria', () => {
      const campos = catalogo.tipos.find((t) => t.nombre === 'Datos del Personal PEB')!.campos
      expect(campos).toEqual([{ etiqueta: 'Matrícula', control: 'texto', obligatorio: true }])
    })

    it('las dos oficinas', () => {
      expect(etiquetasDe('Documentacion oficina La Paz')).toEqual(['RefGestor', 'RefGestión', 'RefNotasAclaratorias', 'RefGerencia', 'RefEmpresa', 'Fecha'])
      expect(campoDe('Documentacion oficina La Paz', 'Fecha').control).toBe('fecha')
      expect(etiquetasDe('Documentacion oficina Sucre')).toEqual(['RefEmpresa', 'RefGerencia', 'RefNotasAclaratorias', 'RefGestión', 'RefGestor'])
    })
  })

  describe('obligatorios', () => {
    const obligatoriosDe = (nombre: string) => catalogo.tipos.find((t) => t.nombre === nombre)!.campos.filter((c) => c.obligatorio).map((c) => c.etiqueta)

    it('los marcados con * en el SGA', () => {
      expect(obligatoriosDe('Anexos Procesos')).toEqual(['Solicitud de Pedido', 'Contrato Marco/Pedido'])
      expect(obligatoriosDe('Cartas')).toEqual(['Solicitud de Pedido', 'Contrato Marco/Pedido'])
      expect(obligatoriosDe('Clasificador de Documentos del Proveedor')).toEqual(['Código de Proveedor', 'Proveedor'])
      expect(obligatoriosDe('Contrato SAP')).toEqual(['Solicitud de Pedido', 'Contrato Marco/Pedido'])
      expect(obligatoriosDe('CORRESPONDENCIA')).toEqual(['NRO SOLICITUD'])
      expect(obligatoriosDe('Datos del Personal PEB')).toEqual(['Matrícula'])
      expect(obligatoriosDe('Documentos técnicos')).toEqual(['NRO SOLICITUD'])
      expect(obligatoriosDe('Estados Financieros')).toEqual(['NRO SOLICITUD'])
      expect(obligatoriosDe('FILE DEL PERSONAL')).toEqual(['Carnet de Identidad', 'Matrícula', 'Nombres y Apellidos 2', 'Responsable/Gestor (Nombres y Apellidos)'])
      expect(obligatoriosDe('Fiscalización de Contratos Administrativos')).toEqual(['Proveedor', 'Código de Proveedor', 'Orden de Servicio', 'Contrato Marco/Pedido', 'HES'])
      expect(obligatoriosDe('GESTION DE PAGO DE SUELDO')).toEqual(['Descripción', 'ENTIDAD', 'Fecha de Inicio', 'Fecha Fin', 'Ejercicio'])
      expect(obligatoriosDe('Información Administrativa')).toEqual(['Contrato Marco/Pedido', 'NRO SOLICITUD'])
      expect(obligatoriosDe('INFORMACION CONFIDENCIAL')).toEqual(['No. de Caja', 'Precinto 1', 'Precinto 2', 'Referencia'])
      expect(obligatoriosDe('Información Financiera')).toEqual(['Código de Proveedor', 'Proveedor'])
    })

    it('se llevan al tipo documental del sistema (base y propios)', () => {
      const anexos = datos.tiposDocumentales.find((t) => t.nombre === 'Anexos Procesos')!
      expect(anexos.camposBase.filter((c) => c.obligatorio).map((c) => c.campo)).toEqual(['numeroPedido', 'contratoMarco'])
      const personal = datos.tiposDocumentales.find((t) => t.nombre === 'Datos del Personal PEB')!
      expect(personal.campos.filter((c) => c.obligatorio).map((c) => c.campoId)).toEqual(['c-matricula'])
    })
  })

  describe('listas', () => {
    it('Nivel PTD: Documento (por defecto) y Serie', () => {
      expect(catalogo.listas['Nivel PTD']).toEqual({ opciones: ['Documento', 'Serie'], porDefecto: 'Documento' })
    })

    it('Tipo de Proceso: Entrada (por defecto), Salida, Entrada y Salida, Interno, InterEdificio', () => {
      expect(catalogo.listas['Tipo de Proceso']).toEqual({ opciones: ['Entrada', 'Salida', 'Entrada y Salida', 'Interno', 'InterEdificio'], porDefecto: 'Entrada' })
    })

    it('las usan los campos que las piden, con sus opciones y su valor por defecto', () => {
      for (const id of ['c-nivel-ptd', 'c-tipo-de-proceso']) {
        const campo = datos.campos.find((c) => c.id === id)!
        expect(campo.tipoDato).toBe('L')
        expect(campo.opciones).toEqual(catalogo.listas[campo.nombre]!.opciones)
        expect(campo.porDefecto).toBe(catalogo.listas[campo.nombre]!.porDefecto)
      }
    })

    it('el clasificador del proveedor trae sus 20 opciones y «Nit» por defecto, marcado PENDIENTE', () => {
      const campo = campoDe('Clasificador de Documentos del Proveedor', 'Clasificador de Documentos del Proveedor')
      expect(campo.opciones).toHaveLength(20)
      expect(campo.opciones?.slice(0, 3)).toEqual(['Nit', 'Razón Social', 'Certificación de Calidad'])
      expect(campo.opciones).toContain('Certificados de Tradición Comercial de los Poderes y sus Modificaciones')
      expect(campo.porDefecto).toBe('Nit')
      expect(campo.comentario).toMatch(/PENDIENTE/)
    })

    it('la ubicación en el dossier copia la lista tal cual (sin la 5.B.11) y «5.0» por defecto, marcada PENDIENTE', () => {
      const campo = campoDe('Clasificador de Documentos del Proveedor', 'Ubicación en Sección de Dossier')
      expect(campo.opciones).toHaveLength(20)
      expect(campo.opciones).toContain('5.B.10')
      expect(campo.opciones).toContain('5.B.12')
      expect(campo.opciones).not.toContain('5.B.11')
      expect(campo.porDefecto).toBe('5.0')
      expect(campo.comentario).toMatch(/PENDIENTE/)
    })
  })

  describe('campos comunes', () => {
    it('quedan documentados, con sus valores por defecto', () => {
      const comunes = (catalogo as unknown as { camposComunes: { etiqueta: string; porDefecto?: string }[] }).camposComunes
      expect(comunes.map((c) => c.etiqueta)).toEqual([
        'Código del Documento',
        'Título del Documento',
        'Se digitaliza',
        'Se escanea',
        'Versión',
        'Fecha del documento',
        'Folio',
        'Observaciones',
        'Gerencia',
        'Tipo Documental',
      ])
      expect(Object.fromEntries(comunes.filter((c) => c.porDefecto).map((c) => [c.etiqueta, c.porDefecto]))).toEqual({
        'Se digitaliza': 'No',
        'Se escanea': 'No',
        Versión: 'Original',
      })
    })

    it('la gerencia incluye PEB / CORP / CAS', () => {
      const cas = datos.gerencias.find((g) => g.codigo === 'CAS')!
      expect(datos.gerencias.find((g) => g.id === cas.padreId)?.codigo).toBe('CORP')
      expect(datos.gerencias.find((g) => g.codigo === 'PEB')).toBeDefined()
    })
  })

  it('todos los tipos aplican a todas las gerencias', () => {
    for (const tipo of datos.tiposDocumentales) {
      for (const gerencia of datos.gerencias) expect(tipoAplicaAGerencia(tipo.gerenciaIds, gerencia.id, datos.gerencias), `${tipo.nombre} / ${gerencia.codigo}`).toBe(true)
    }
  })

  it('el selector de proveedor es el mismo en todos los tipos que tienen «Proveedor»', () => {
    const conProveedor = datos.tiposDocumentales.filter((t) => t.camposBase.some((c) => c.campo === 'proveedorId'))
    expect(conProveedor.map((t) => t.nombre)).toEqual([
      'Anexos Procesos', 'Clasificador de Documentos del Proveedor', 'Contrato SAP', 'Documentos técnicos',
      'Estados Financieros', 'Fiscalización de Contratos Administrativos', 'Información Administrativa', 'Información Financiera',
    ])
    for (const tipo of conProveedor) expect(tipo.camposBase.find((c) => c.campo === 'proveedorId')?.etiqueta, tipo.nombre).toBe('Proveedor')
  })

  it('«Código de Proveedor» es un campo de texto aparte', () => {
    const campo = datos.campos.find((c) => c.id === 'c-codigo-de-proveedor')!
    expect(campo).toMatchObject({ nombre: 'Código de Proveedor', tipoDato: 'T', clavesOcr: ['proveedor'] })
  })

  it('cuatro tipos se leen con una plantilla del servicio de OCR', () => {
    const conPlantilla = Object.fromEntries(datos.tiposDocumentales.filter((t) => t.plantillaOcr).map((t) => [t.nombre, t.plantillaOcr]))
    expect(conPlantilla).toEqual({
      'Anexos Procesos': 'td-pedido',
      'Contrato SAP': 'td-contrato',
      'Migración Boletín de Medición': 'td-bm',
      'PAGO A PROVEEDORES - CONTRATACION DIRECTA': 'td-factura',
    })
  })
})

describe('datos de ejemplo con el catálogo real', () => {
  it('los 107 documentos son de un tipo real y solo tienen campos propios de su tipo', () => {
    expect(datos.documentos).toHaveLength(107)
    for (const doc of datos.documentos) {
      const tipo = datos.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)
      expect(tipo, doc.id).toBeDefined()
      const propios = new Set(tipo!.campos.map((c) => c.campoId))
      for (const id of Object.keys(doc.valoresCampos)) expect(propios.has(id), `${doc.id}: ${id}`).toBe(true)
      expect(doc.clase, doc.id).toBe(tipo!.clase)
    }
  })

  it('las listas de los documentos tienen una opción válida', () => {
    for (const doc of datos.documentos) {
      for (const [id, valor] of Object.entries(doc.valoresCampos)) {
        const campo = datos.campos.find((c) => c.id === id)!
        if (campo.tipoDato === 'L') expect(campo.opciones, `${doc.id}: ${id}`).toContain(valor)
      }
    }
  })

  it('cada tipo con campos propios tiene al menos un documento de ejemplo', () => {
    const usados = new Set(datos.documentos.map((d) => d.tipoDocumentalId))
    for (const nombre of ['Anexos Procesos', 'Cartas', 'Clasificador de Documentos del Proveedor', 'Comprobante RT y EPP', 'Contrato SAP', 'CORRESPONDENCIA', 'Datos del Personal PEB']) {
      expect(usados.has(datos.tiposDocumentales.find((t) => t.nombre === nombre)!.id), nombre).toBe(true)
    }
  })

  it('las solicitudes piden tipos reales, y sus documentos son de esos tipos', () => {
    const ids = new Set(datos.tiposDocumentales.map((t) => t.id))
    for (const solicitud of datos.solicitudes) {
      for (const id of solicitud.tipoDocumentalIds) expect(ids.has(id), solicitud.id).toBe(true)
      for (const doc of datos.documentos.filter((d) => d.solicitudId === solicitud.id)) {
        expect(solicitud.tipoDocumentalIds, `${solicitud.id} / ${doc.id}`).toContain(doc.tipoDocumentalId)
      }
    }
  })

  it('la retención tiene una fila por cada tipo', () => {
    expect(datos.retencion.map((r) => r.tipoDocumentalId)).toEqual(datos.tiposDocumentales.map((t) => t.id))
  })

  it('los ejemplos del OCR simulado son de tipos reales', () => {
    const ids = new Set(datos.tiposDocumentales.map((t) => t.id))
    for (const ejemplo of datos.ejemplosOcr) expect(ids.has(ejemplo.tipoDocumentalId), ejemplo.id).toBe(true)
  })
})

describe('construirCatalogo', () => {
  const base = (): CatalogoSga => ({
    comentario: 'x',
    gerenciaIds: ['g-peb'],
    listas: { L: { opciones: ['a', 'b'], porDefecto: 'a' } },
    tipos: [{ id: 'td-uno', nombre: 'Uno', campos: [{ etiqueta: 'Un campo', control: 'texto' }] }],
  })

  it('el id de un campo sale de su etiqueta, sin tildes ni signos', () => {
    expect(slug('Recepción: Código, CITE; COMEP; Guía de Remesas;')).toBe('recepcion-codigo-cite-comep-guia-de-remesas')
    expect(idDeCampo('No. AJUR')).toBe('c-no-ajur')
    expect(idDeCampo('HES')).toBe('c-hes')
  })

  it('un campo con el mismo nombre en dos tipos es el mismo campo', () => {
    const c = base()
    c.tipos.push({ id: 'td-dos', nombre: 'Dos', campos: [{ etiqueta: 'Un campo', control: 'texto', obligatorio: true }] })
    const { campos, tiposDocumentales } = construirCatalogo(c)
    expect(campos).toHaveLength(1)
    expect(tiposDocumentales[1]!.campos[0]!.obligatorio).toBe(true)
    expect(tiposDocumentales[0]!.campos[0]!.obligatorio).toBe(false)
  })

  it('rechaza lo que no tiene sentido, con un mensaje claro', () => {
    const repetido = base()
    repetido.tipos.push({ ...repetido.tipos[0]! })
    expect(() => construirCatalogo(repetido)).toThrow(/repite el id/)

    const sinLista = base()
    sinLista.tipos[0]!.campos = [{ etiqueta: 'X', control: 'lista', lista: 'no existe' }]
    expect(() => construirCatalogo(sinLista)).toThrow(/lista que no existe/)

    const listaVacia = base()
    listaVacia.tipos[0]!.campos = [{ etiqueta: 'X', control: 'lista' }]
    expect(() => construirCatalogo(listaVacia)).toThrow(/sin opciones/)

    const distinto = base()
    distinto.tipos.push({ id: 'td-dos', nombre: 'Dos', campos: [{ etiqueta: 'Un campo', control: 'fecha' }] })
    expect(() => construirCatalogo(distinto)).toThrow(/distinto en dos tipos/)

    const baseMala = base()
    baseMala.tipos[0]!.campos = [{ etiqueta: 'X', control: 'texto', base: 'inventado' as never }]
    expect(() => construirCatalogo(baseMala)).toThrow(/campo base desconocido/)

    const baseRepetida = base()
    baseRepetida.tipos[0]!.campos = [
      { etiqueta: 'A', control: 'texto', base: 'numeroPedido' },
      { etiqueta: 'B', control: 'texto', base: 'numeroPedido' },
    ]
    expect(() => construirCatalogo(baseRepetida)).toThrow(/repite el campo base/)
  })

  it('un tipo nuevo se agrega copiando el formato: aparece con sus campos y sin tocar código', () => {
    const c = base()
    c.tipos.push({
      id: 'td-nuevo',
      nombre: 'Nuevo',
      campos: [
        { etiqueta: 'Solicitud de Pedido', control: 'texto', base: 'numeroPedido', obligatorio: true },
        { etiqueta: 'Nivel', control: 'lista', lista: 'L' },
      ],
    })
    const nuevo = construirCatalogo(c).tiposDocumentales[1]!
    expect(nuevo.camposBase).toEqual([{ campo: 'numeroPedido', obligatorio: true, identificador: false, etiqueta: 'Solicitud de Pedido', orden: 1 }])
    expect(nuevo.campos).toMatchObject([{ campoId: 'c-nivel', orden: 2 }])
  })
})
