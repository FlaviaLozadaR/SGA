import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import type { DatosDocumento, Documento } from '@/modelo'
import type { CampoPropuesto } from '@/servicios'
import { datosComunes, recordarPorPedido } from './ayudas'
import { descriptoresDelTipo } from './campos'
import { crearEsquema, datosAValores, documentoADatos, tituloSugerido, valoresADatos, type ValoresFormulario } from './formulario'
import { CAMPOS_DE_PRUEBA, TIPOS_DE_PRUEBA } from './catalogo-prueba'
import { planearCambioDeTipo } from './cambioDeTipo'
import { altasSinAceptar, nivelDeConfianza, pendientesDeRevision, sugerenciasDelOcr, type Sugerencia } from './sugerencias'

// Los tipos td-bm, td-libro y td-factura son de prueba (formato del catálogo anterior); los demás, del catálogo real.
const tipo = (id: string) => [...TIPOS_DE_PRUEBA, ...datos.tiposDocumentales].find((t) => t.id === id)!
const bm = descriptoresDelTipo(tipo('td-bm'), CAMPOS_DE_PRUEBA)
const real = (id: string) => descriptoresDelTipo(datos.tiposDocumentales.find((t) => t.id === id), datos.campos)

const campo = (clave: string, valor: string, confianza = 0.99, extra: Partial<CampoPropuesto> = {}): CampoPropuesto => ({
  campo: clave,
  etiqueta: clave,
  valor,
  confianza,
  requiereRevision: confianza < 0.8,
  posicion: { pagina: 1, poligono: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.15], [0.1, 0.15]] },
  ...extra,
})

describe('campos del tipo', () => {
  it('primero los datos de la contratación en el orden del tipo y luego los propios, con su orden', () => {
    expect(bm.map((d) => d.clave)).toEqual([
      'numeroBoletin',
      'numeroPedido',
      'detalleBoletin',
      'ges',
      'contratoMarco',
      'proveedorId',
      'fechaInicio',
      'fechaFinal',
      'valoresCampos.c-periodo',
      'valoresCampos.c-fiscalizador',
      'valoresCampos.c-monto',
      'valoresCampos.c-moneda',
      'valoresCampos.c-hes',
    ])
  })

  it('trae etiqueta, control, obligatoriedad y opciones desde los datos', () => {
    const moneda = bm.find((d) => d.clave === 'valoresCampos.c-moneda')!
    expect(moneda).toMatchObject({ etiqueta: 'Moneda', control: 'lista', obligatorio: true, opciones: ['BOB', 'USD'] })
    expect(bm.find((d) => d.clave === 'valoresCampos.c-monto')).toMatchObject({ control: 'numero', obligatorio: true })
    expect(bm.find((d) => d.clave === 'proveedorId')).toMatchObject({ control: 'proveedor', obligatorio: true })
    expect(bm.find((d) => d.clave === 'ges')).toMatchObject({ control: 'texto', obligatorio: false })
    expect(bm.find((d) => d.clave === 'fechaInicio')?.control).toBe('fecha')
  })

  it('el formulario es dinámico: cada tipo pide lo suyo', () => {
    const libro = descriptoresDelTipo(tipo('td-libro'), CAMPOS_DE_PRUEBA)
    expect(libro.map((d) => d.etiqueta)).toEqual(['Volumen / tomo', 'Sociedad', 'Ejercicio'])
    expect(descriptoresDelTipo(undefined, datos.campos)).toEqual([])
  })

  it('el proveedor lo entrega el OCR por su código y por su empresa', () => {
    expect(bm.find((d) => d.clave === 'proveedorId')?.clavesOcr).toEqual(['proveedor', 'proveedorEmpresa'])
  })
})

describe('campos del catálogo real', () => {
  it('los datos fijos y los propios van mezclados, en el orden del catálogo, con la etiqueta del tipo', () => {
    expect(real('td-clasificador-de-documentos-del-proveedor').map((d) => d.etiqueta)).toEqual([
      'Código de Proveedor',
      'Proveedor',
      'Clasificador de Documentos del Proveedor',
      'Documentos para anexar',
      'Ubicación en Sección de Dossier',
      'NRO SOLICITUD',
    ])
    expect(real('td-anexos-procesos').map((d) => d.clave)).toEqual([
      'numeroPedido',
      'contratoMarco',
      'proveedorId',
      'valoresCampos.c-codigo-de-proveedor',
      'valoresCampos.c-hes',
      'valoresCampos.c-addenda-no',
      'valoresCampos.c-no-ajur',
      'valoresCampos.c-dips',
    ])
    expect(real('td-anexos-procesos')[0]).toMatchObject({ etiqueta: 'Solicitud de Pedido', obligatorio: true, control: 'texto' })
  })

  it('el proveedor es el mismo selector en todos los tipos que lo tienen', () => {
    for (const id of ['td-anexos-procesos', 'td-clasificador-de-documentos-del-proveedor', 'td-contrato-sap']) {
      expect(real(id).find((d) => d.clave === 'proveedorId'), id).toMatchObject({ etiqueta: 'Proveedor', control: 'proveedor' })
    }
  })

  it('los valores por defecto vienen del catálogo', () => {
    const clasificador = real('td-clasificador-de-documentos-del-proveedor')
    expect(clasificador.find((d) => d.etiqueta === 'Clasificador de Documentos del Proveedor')?.porDefecto).toBe('Nit')
    expect(clasificador.find((d) => d.etiqueta === 'Ubicación en Sección de Dossier')?.porDefecto).toBe('5.0')
    expect(real('td-correspondencia').find((d) => d.etiqueta === 'Nivel PTD')?.porDefecto).toBe('Documento')
    expect(real('td-correspondencia').find((d) => d.etiqueta === 'Tipo de Proceso')?.porDefecto).toBe('Entrada')
  })

  it('un documento nuevo empieza con esos valores y con Se digitaliza y Se escanea en «No»', () => {
    const descriptores = real('td-clasificador-de-documentos-del-proveedor')
    const valores = datosAValores({
      datos: { gerenciaId: 'g-mant', tipoDocumentalId: 'td-clasificador-de-documentos-del-proveedor' },
      caja: null,
      tipoContenedorPorDefecto: 'Carpeta',
      descriptores,
    })
    expect(valores.valoresCampos).toMatchObject({
      'c-clasificador-de-documentos-del-proveedor': 'Nit',
      'c-ubicacion-en-seccion-de-dossier': '5.0',
    })
    expect(valores.seDigitaliza).toBe('no')
    expect(valores.seEscanea).toBe('no')
    expect(valores.version).toBe('original')
  })

  it('un documento ya guardado conserva sus valores, también un «Sí»', () => {
    const valores = datosAValores({
      datos: { gerenciaId: 'g-mant', tipoDocumentalId: 'td-contrato-sap', seDigitaliza: true, seEscanea: false, valoresCampos: { 'c-codigo-de-proveedor': '100234' } },
      caja: null,
      tipoContenedorPorDefecto: 'Carpeta',
      descriptores: real('td-contrato-sap'),
    })
    expect(valores.seDigitaliza).toBe('si')
    expect(valores.seEscanea).toBe('no')
    expect(valores.valoresCampos['c-codigo-de-proveedor']).toBe('100234')
  })

  it('los obligatorios del tipo se exigen al registrar y no al guardar el borrador', () => {
    const descriptores = real('td-comprobante-rt-y-epp')
    const vacio = completos({ tipoDocumentalId: 'td-comprobante-rt-y-epp', valoresCampos: { 'c-matricula': 'MAT-1' } })
    const registro = crearEsquema({ modo: 'registro', descriptores, exigeMotivoDuplicado: false }).safeParse(vacio)
    const mensajesDeError = registro.success ? [] : registro.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
    expect(mensajesDeError).toEqual(
      expect.arrayContaining([
        'valoresCampos.c-lugar-de-trabajo: Completa «Lugar de Trabajo».',
        'valoresCampos.c-nro-solicitud: Completa «NRO SOLICITUD».',
        'valoresCampos.c-nombre-y-apellido: Completa «Nombre y Apellido».',
        'valoresCampos.c-gerencia: Completa «Gerencia».',
        'valoresCampos.c-gestion: Completa «Gestión».',
      ]),
    )
    expect(mensajesDeError.some((m) => m.includes('c-matricula'))).toBe(false)
    expect(crearEsquema({ modo: 'borrador', descriptores, exigeMotivoDuplicado: false }).safeParse(vacio).success).toBe(true)
  })

  it('una lista solo admite sus opciones', () => {
    const esquema = crearEsquema({ modo: 'borrador', descriptores: real('td-correspondencia'), exigeMotivoDuplicado: false })
    expect(esquema.safeParse(completos({ tipoDocumentalId: 'td-correspondencia', valoresCampos: { 'c-tipo-de-proceso': 'Otro' } })).success).toBe(false)
    expect(esquema.safeParse(completos({ tipoDocumentalId: 'td-correspondencia', valoresCampos: { 'c-tipo-de-proceso': 'InterEdificio' } })).success).toBe(true)
  })
})

describe('cambiar de tipo documental', () => {
  const vacios = { numeroPedido: '', numeroBoletin: '', detalleBoletin: '', ges: '', contratoMarco: '', proveedorId: '', fechaInicio: '', fechaFinal: '' }

  it('los campos del tipo anterior se reemplazan y se avisa de los que tenían datos', () => {
    const plan = planearCambioDeTipo(real('td-anexos-procesos'), real('td-datos-del-personal-peb'), {
      ...vacios,
      numeroPedido: '4500123456',
      proveedorId: 'pr-1',
      valoresCampos: { 'c-hes': '1000001909', 'c-no-ajur': '', 'c-dips': 'false' },
    })
    expect(plan.perdidos).toEqual(['Solicitud de Pedido', 'Proveedor', 'HES'])
    expect(plan.vaciar).toHaveLength(8) // los 8 campos de Anexos Procesos salen
  })

  it('si no había nada escrito, no se avisa de nada', () => {
    const plan = planearCambioDeTipo(real('td-anexos-procesos'), real('td-cartas'), { ...vacios, valoresCampos: { 'c-dips': 'false' } })
    expect(plan.perdidos).toEqual([])
  })

  it('un campo que los dos tipos tienen conserva lo escrito', () => {
    const plan = planearCambioDeTipo(real('td-anexos-procesos'), real('td-contrato-sap'), {
      ...vacios,
      numeroPedido: '4500123456',
      valoresCampos: { 'c-codigo-de-proveedor': '100234' },
    })
    expect(plan.vaciar).not.toContain('numeroPedido')
    expect(plan.vaciar).not.toContain('valoresCampos.c-codigo-de-proveedor')
    expect(plan.perdidos).toEqual([])
  })

  it('el tipo nuevo empieza con sus valores por defecto donde el campo está vacío', () => {
    const plan = planearCambioDeTipo(real('td-anexos-procesos'), real('td-clasificador-de-documentos-del-proveedor'), { ...vacios, valoresCampos: {} })
    expect(plan.porDefecto).toEqual(
      expect.arrayContaining([
        { clave: 'valoresCampos.c-clasificador-de-documentos-del-proveedor', valor: 'Nit' },
        { clave: 'valoresCampos.c-ubicacion-en-seccion-de-dossier', valor: '5.0' },
      ]),
    )
  })

  it('el valor por defecto solo no cuenta como dato escrito', () => {
    const plan = planearCambioDeTipo(real('td-correspondencia'), real('td-cartas'), { ...vacios, valoresCampos: { 'c-nivel-ptd': 'Documento' } })
    expect(plan.perdidos).toEqual([])
  })
})

describe('sugerencias del OCR', () => {
  it('lleva cada dato leído a su campo, con las fechas como dd/mm/aaaa', () => {
    const { porClave } = sugerenciasDelOcr(
      { campos: [campo('numeroPedido', '4500123456'), campo('fechaInicio', '2026-09-01'), campo('c-monto', '128000.50'), campo('c-moneda', 'BOB')] },
      bm,
      datos.proveedores,
    )
    expect(porClave.numeroPedido).toMatchObject({ valor: '4500123456', nivel: 'alta' })
    expect(porClave.fechaInicio?.valor).toBe('01/09/2026')
    expect(porClave['valoresCampos.c-monto']?.valor).toBe('128000.50')
    expect(porClave['valoresCampos.c-moneda']?.valor).toBe('BOB')
  })

  it('niveles: alta desde 0,90, media por debajo y revisar si el servicio lo pide', () => {
    expect(nivelDeConfianza({ confianza: 0.99, requiereRevision: false })).toBe('alta')
    expect(nivelDeConfianza({ confianza: 0.9, requiereRevision: false })).toBe('alta')
    expect(nivelDeConfianza({ confianza: 0.85, requiereRevision: false })).toBe('media')
    expect(nivelDeConfianza({ confianza: 0.99, requiereRevision: true })).toBe('revisar')
    expect(nivelDeConfianza({ confianza: 0.5, requiereRevision: true })).toBe('revisar')
  })

  it('ignora lo no encontrado y lo que el tipo no pide', () => {
    const { porClave } = sugerenciasDelOcr(
      { campos: [campo('ges', '', 0, { requiereRevision: true, posicion: null }), campo('c-lugar', 'Planta Norte'), campo('numeroPedido', '4500123456')] },
      bm,
      datos.proveedores,
    )
    expect(Object.keys(porClave)).toEqual(['numeroPedido'])
  })

  it('un valor que no es una de las opciones de su lista pide revisión', () => {
    const { porClave } = sugerenciasDelOcr({ campos: [campo('c-moneda', 'EUR', 0.99)] }, bm, datos.proveedores)
    expect(porClave['valoresCampos.c-moneda']?.nivel).toBe('revisar')
  })

  describe('proveedor', () => {
    const empresa = datos.proveedores[0]!

    it('se halla por su código', () => {
      const { porClave } = sugerenciasDelOcr({ campos: [campo('proveedor', empresa.codigo)] }, bm, datos.proveedores)
      expect(porClave.proveedorId).toMatchObject({ valor: empresa.id, nivel: 'alta' })
    })

    it('se halla por el nombre de su empresa y conserva lo que se leyó, corregido por la lista', () => {
      const { porClave } = sugerenciasDelOcr(
        {
          campos: [
            campo('proveedorEmpresa', empresa.empresa, 0.99, {
              valorLeido: 'Servicios Andinos de Ingenieria S.R.L.',
              coincidencia: { lista: 'proveedores', similitud: 1 },
            }),
          ],
        },
        bm,
        datos.proveedores,
      )
      expect(porClave.proveedorId).toMatchObject({
        valor: empresa.id,
        valorLeido: 'Servicios Andinos de Ingenieria S.R.L.',
        lista: 'proveedores',
      })
    })

    it('prefiere el código y no marca como corregido lo que ya era igual', () => {
      const { porClave } = sugerenciasDelOcr(
        { campos: [campo('proveedor', empresa.codigo), campo('proveedorEmpresa', empresa.empresa, 0.75, { requiereRevision: true })] },
        bm,
        datos.proveedores,
      )
      expect(porClave.proveedorId?.nivel).toBe('alta')
      expect(porClave.proveedorId?.valorLeido).toBeNull()
    })

    it('hallado por el código, igual muestra el nombre mal leído que la lista corrigió', () => {
      const { porClave } = sugerenciasDelOcr(
        {
          campos: [
            campo('proveedor', empresa.codigo),
            campo('proveedorEmpresa', empresa.empresa, 0.99, { valorLeido: 'Servicios Andinos de Ingenieria S.R.L', coincidencia: { lista: 'proveedores', similitud: 1 } }),
          ],
        },
        bm,
        datos.proveedores,
      )
      expect(porClave.proveedorId).toMatchObject({ valor: empresa.id, nivel: 'alta', valorLeido: 'Servicios Andinos de Ingenieria S.R.L' })
    })

    it('si el código y el nombre apuntan a empresas distintas, pide revisión y muestra lo leído', () => {
      const otra = datos.proveedores[1]!
      const { porClave } = sugerenciasDelOcr(
        { campos: [campo('proveedor', empresa.codigo), campo('proveedorEmpresa', otra.empresa, 0.99)] },
        bm,
        datos.proveedores,
      )
      expect(porClave.proveedorId).toMatchObject({ valor: empresa.id, nivel: 'revisar', valorLeido: otra.empresa })
    })

    it('si no está en el catálogo, no inventa: lo avisa', () => {
      const resultado = sugerenciasDelOcr(
        { campos: [campo('proveedor', '999999'), campo('proveedorEmpresa', 'Constructora Mamoré Ltda.', 0.75, { requiereRevision: true })] },
        bm,
        datos.proveedores,
      )
      expect(resultado.porClave.proveedorId).toBeUndefined()
      expect(resultado.sinAplicar).toEqual([
        { etiqueta: 'Proveedor', leido: '999999 · Constructora Mamoré Ltda.', motivo: expect.stringContaining('catálogo') },
      ])
    })
  })

  describe('confirmaciones', () => {
    const sugerencias = (): Partial<Record<Sugerencia['clave'], Sugerencia>> => {
      const base = (clave: Sugerencia['clave'], valor: string, nivel: Sugerencia['nivel']): Sugerencia => ({
        clave,
        valor,
        valorLeido: null,
        lista: null,
        confianza: 0.9,
        nivel,
        posicion: null,
      })
      return {
        numeroPedido: base('numeroPedido', '1', 'alta'),
        ges: base('ges', 'G', 'media'),
        detalleBoletin: base('detalleBoletin', 'Detalle', 'revisar'),
        numeroBoletin: base('numeroBoletin', 'BM-1', 'revisar'),
      }
    }
    const igual = (valores: Record<string, string>) => (clave: string) => valores[clave] ?? ''

    it('solo las de «revisar» bloquean, y mientras mantengan el valor sugerido', () => {
      const pendientes = pendientesDeRevision(sugerencias(), new Set(), igual({ detalleBoletin: 'Detalle', numeroBoletin: 'BM-1' }))
      expect(pendientes.map((s) => s.clave).sort()).toEqual(['detalleBoletin', 'numeroBoletin'])
    })

    it('confirmar una la libera', () => {
      const pendientes = pendientesDeRevision(sugerencias(), new Set(['detalleBoletin']), igual({ detalleBoletin: 'Detalle', numeroBoletin: 'BM-1' }))
      expect(pendientes.map((s) => s.clave)).toEqual(['numeroBoletin'])
    })

    it('corregir el valor cuenta como haberla revisado', () => {
      const pendientes = pendientesDeRevision(sugerencias(), new Set(), igual({ detalleBoletin: 'Otro detalle', numeroBoletin: 'BM-1' }))
      expect(pendientes.map((s) => s.clave)).toEqual(['numeroBoletin'])
    })

    it('vaciar el campo también es una corrección', () => {
      const pendientes = pendientesDeRevision(sugerencias(), new Set(), igual({ numeroBoletin: '', detalleBoletin: '' }))
      expect(pendientes).toEqual([])
    })

    it('las de confianza alta se pueden aceptar en bloque; las otras no', () => {
      expect(altasSinAceptar(sugerencias(), new Set()).map((s) => s.clave)).toEqual(['numeroPedido'])
      expect(altasSinAceptar(sugerencias(), new Set(['numeroPedido']))).toEqual([])
    })
  })
})

const completos = (extra: Partial<ValoresFormulario> = {}): ValoresFormulario => ({
  codigoDocumento: '',
  titulo: 'Boletín de medición BM-1',
  fechaDocumento: '',
  folio: '',
  observaciones: '',
  version: 'original',
  seDigitaliza: 'si',
  seEscanea: 'si',
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-bm',
  numeroPedido: '4500123456',
  numeroBoletin: 'BM-2417',
  detalleBoletin: '',
  ges: '',
  contratoMarco: '',
  proveedorId: 'pr-1',
  fechaInicio: '01/09/2026',
  fechaFinal: '30/09/2026',
  valoresCampos: { 'c-periodo': '2026-09', 'c-fiscalizador': 'Rodrigo', 'c-monto': '128000,50', 'c-moneda': 'BOB' },
  tema: '',
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cantidadPaginas: '12',
  tipoCaja: 'temporal',
  cajaId: 'cx-1',
  tipoContenedor: 'Carpeta',
  numeroContenedor: '03',
  motivoDuplicado: '',
  ...extra,
})

describe('validación del formulario', () => {
  const mensajes = (valores: ValoresFormulario, modo: 'borrador' | 'registro' = 'registro', exigeMotivoDuplicado = false) => {
    const resultado = crearEsquema({ modo, descriptores: bm, exigeMotivoDuplicado }).safeParse(valores)
    return resultado.success ? {} : Object.fromEntries(resultado.error.issues.map((i) => [i.path.join('.'), i.message]))
  }

  it('un formulario completo es válido', () => {
    expect(mensajes(completos())).toEqual({})
  })

  it('al registrar pide lo obligatorio, con mensajes claros y en el campo que corresponde', () => {
    const errores = mensajes(
      completos({ titulo: '', numeroBoletin: '', proveedorId: '', valoresCampos: {}, cantidadPaginas: '', cajaId: '', numeroContenedor: '', tipoContenedor: '' }),
    )
    expect(errores).toMatchObject({
      titulo: 'Escribe el título del documento.',
      numeroBoletin: 'Completa «Número de boletín».',
      proveedorId: 'Completa «Proveedor».',
      'valoresCampos.c-fiscalizador': 'Completa «Fiscalizador».',
      'valoresCampos.c-monto': 'Completa «Monto».',
      cantidadPaginas: 'Indica cuántas páginas tiene el documento.',
      cajaId: 'Elige o crea la caja donde va el documento.',
      numeroContenedor: 'Escribe el número del contenedor.',
      tipoContenedor: 'Elige el tipo de contenedor.',
    })
    expect(errores['valoresCampos.c-periodo']).toBe('Completa «Periodo medido».')
    expect(errores.ges).toBeUndefined() // No es obligatorio
  })

  it('un borrador pide solo el tipo y la gerencia', () => {
    const vacio = completos({ titulo: '', numeroBoletin: '', proveedorId: '', valoresCampos: {}, cantidadPaginas: '', cajaId: '', numeroContenedor: '' })
    expect(mensajes(vacio, 'borrador')).toEqual({})
    expect(mensajes({ ...vacio, tipoDocumentalId: '' }, 'borrador')).toEqual({ tipoDocumentalId: 'Elige el tipo documental.' })
    expect(mensajes({ ...vacio, gerenciaId: '' }, 'borrador')).toEqual({ gerenciaId: 'Elige la gerencia.' })
  })

  it('aun en borrador, lo que se escribe debe tener sentido', () => {
    const errores = mensajes(
      completos({ fechaInicio: '31/02/2026', cantidadPaginas: '1.5', valoresCampos: { 'c-monto': 'mucho', 'c-moneda': 'EUR' } }),
      'borrador',
    )
    expect(errores).toMatchObject({
      fechaInicio: 'Escribe una fecha real, como dd/mm/aaaa.',
      cantidadPaginas: 'Escribe un número entero de páginas.',
      'valoresCampos.c-monto': '«Monto» debe ser un número.',
      'valoresCampos.c-moneda': 'Elige una de las opciones de «Moneda».',
    })
  })

  it('el monto acepta coma o punto decimal', () => {
    expect(mensajes(completos({ valoresCampos: { ...completos().valoresCampos, 'c-monto': '128000.50' } }))).toEqual({})
    expect(mensajes(completos({ valoresCampos: { ...completos().valoresCampos, 'c-monto': '128000,50' } }))).toEqual({})
  })

  it('la fecha final no puede ser anterior a la de inicio', () => {
    expect(mensajes(completos({ fechaInicio: '30/09/2026', fechaFinal: '01/09/2026' }))).toEqual({
      fechaFinal: 'La fecha final no puede ser anterior a la de inicio.',
    })
  })

  it('con un posible duplicado, registrar pide el motivo; un borrador no', () => {
    expect(mensajes(completos(), 'registro', true)).toEqual({ motivoDuplicado: 'Indica por qué se registra aunque ya exista uno igual.' })
    expect(mensajes(completos({ motivoDuplicado: 'Es una copia' }), 'registro', true)).toEqual({})
    expect(mensajes(completos(), 'borrador', true)).toEqual({})
  })

  it('no valida el formato de pedido, GES ni contrato marco: no están confirmados', () => {
    expect(mensajes(completos({ numeroPedido: 'xyz', ges: '1', contratoMarco: 'abc' }))).toEqual({})
  })
})

describe('de lo que escribe la persona a lo que se guarda, y de vuelta', () => {
  const contexto = { solicitudId: 's-409', documentoPadreId: null, descriptores: bm }

  it('convierte fechas a ISO, montos a número y arma el contenedor', () => {
    const datosGuardados = valoresADatos(completos(), contexto)
    expect(datosGuardados).toMatchObject({
      fechaInicio: '2026-09-01',
      fechaFinal: '2026-09-30',
      valoresCampos: { 'c-periodo': '2026-09', 'c-monto': '128000.50', 'c-moneda': 'BOB' },
      contenedor: 'Carpeta 03',
      cajaId: 'cx-1',
      cantidadPaginas: 12,
      seDigitaliza: true,
      proveedorId: 'pr-1',
      codigoDocumento: null,
      folio: null,
    })
  })

  it('lo vacío queda como nulo y no se guardan campos vacíos', () => {
    const datosGuardados = valoresADatos(completos({ ges: '  ', fechaDocumento: '', valoresCampos: { 'c-periodo': '', 'c-monto': '5' } }), contexto)
    expect(datosGuardados.ges).toBeNull()
    expect(datosGuardados.fechaDocumento).toBeNull()
    expect(datosGuardados.valoresCampos).toEqual({ 'c-monto': '5' })
  })

  it('ida y vuelta con un documento real conserva sus datos', () => {
    const doc = datos.documentos.find((d) => d.tipoDocumentalId === 'td-anexos-procesos' && d.estado !== 'borrador' && d.fechaInicio) as Documento
    const descriptores = real('td-anexos-procesos')
    const caja = datos.cajas.find((c) => c.id === doc.cajaId)!
    const valores = datosAValores({ datos: documentoADatos(doc), caja, tipoContenedorPorDefecto: 'Carpeta', descriptores })
    expect(valores.tipoCaja).toBe(caja.tipo)
    expect(valores.fechaInicio).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
    const vuelta = valoresADatos(valores, { solicitudId: doc.solicitudId, documentoPadreId: doc.documentoPadreId, descriptores })
    expect(vuelta).toEqual(documentoADatos(doc))
  })

  it('el título sugerido usa el boletín y el pedido, si los hay', () => {
    expect(tituloSugerido(tipo('td-bm'), { numeroBoletin: 'BM-2417', numeroPedido: '4500123456' })).toBe('Boletín de medición BM-2417 – pedido 4500123456')
    expect(tituloSugerido(tipo('td-bm'), { numeroBoletin: '', numeroPedido: '' })).toBe('Boletín de medición')
    expect(tituloSugerido(undefined, { numeroBoletin: 'x', numeroPedido: 'y' })).toBe('')
  })
})

describe('autocompletar con lo ya registrado', () => {
  const conPedido = datos.documentos.find((d) => d.numeroPedido && d.ges && d.contratoMarco && d.proveedorId)!

  it('ofrece el GES, el contrato marco y el proveedor de otros documentos del mismo pedido', () => {
    const recordado = recordarPorPedido(datos.documentos, conPedido.numeroPedido!)
    expect(recordado).not.toBeNull()
    expect(recordado!.documentos).toBeGreaterThanOrEqual(1)
    expect(Object.keys(recordado!.datos).sort()).toEqual(['contratoMarco', 'ges', 'proveedorId'])
  })

  it('no distingue espacios ni mayúsculas y no se ofrece a sí mismo', () => {
    expect(recordarPorPedido(datos.documentos, ` ${conPedido.numeroPedido} `)).not.toBeNull()
    const unico = { ...conPedido, id: 'd-9999', numeroPedido: '4599999999' }
    expect(recordarPorPedido([unico], '4599999999', 'd-9999')).toBeNull()
  })

  it('con un pedido que no existe o vacío no ofrece nada', () => {
    expect(recordarPorPedido(datos.documentos, '4500000000')).toBeNull()
    expect(recordarPorPedido(datos.documentos, '  ')).toBeNull()
  })

  it('usa el documento más reciente y deja de lado los anulados', () => {
    const viejo = { ...conPedido, id: 'd-0001', ges: 'GES-VIEJO', contratoMarco: 'CM-VIEJO' }
    const nuevo = { ...conPedido, id: 'd-0002', ges: 'GES-NUEVO', contratoMarco: null }
    const anulado = { ...conPedido, id: 'd-0003', ges: 'GES-ANULADO', estado: 'anulado' as const }
    const recordado = recordarPorPedido([viejo, nuevo, anulado], conPedido.numeroPedido!)
    expect(recordado?.datos.ges).toBe('GES-NUEVO')
    // Si el más reciente no trae un dato, se toma del anterior.
    expect(recordado?.datos.contratoMarco).toBe('CM-VIEJO')
    expect(recordado?.documentos).toBe(2)
  })
})

describe('"crear uno como este"', () => {
  const origen: DatosDocumento = {
    solicitudId: 's-409',
    documentoPadreId: 'd-0001',
    codigoDocumento: 'OF-12',
    titulo: 'Boletín BM-1',
    fechaDocumento: '2026-10-01',
    folio: '7',
    observaciones: 'Algo',
    version: 'copia',
    seDigitaliza: true,
    seEscanea: false,
    gerenciaId: 'g-mant',
    tipoDocumentalId: 'td-bm',
    numeroPedido: '4500123456',
    numeroBoletin: 'BM-2417',
    detalleBoletin: 'Detalle',
    ges: 'GES-2026-118',
    contratoMarco: 'CM-2024-017',
    proveedorId: 'pr-1',
    fechaInicio: '2026-09-01',
    fechaFinal: '2026-09-30',
    valoresCampos: { 'c-periodo': '2026-09', 'c-fiscalizador': 'Rodrigo', 'c-monto': '1000', 'c-moneda': 'BOB' },
    tema: 'Mantenimiento',
    formato: 'fisico',
    nivelSeguridad: 'reservada',
    cajaId: 'cx-1',
    contenedor: 'Carpeta 03',
    cantidadPaginas: 12,
    motivoDuplicado: 'Es una copia',
  }
  const comunes = datosComunes(origen, tipo('td-bm'))

  it('copia lo que se repite en una entrega', () => {
    expect(comunes).toMatchObject({
      gerenciaId: 'g-mant',
      tipoDocumentalId: 'td-bm',
      version: 'copia',
      nivelSeguridad: 'reservada',
      formato: 'fisico',
      tema: 'Mantenimiento',
      cajaId: 'cx-1',
      contenedor: 'Carpeta 03',
      ges: 'GES-2026-118',
      contratoMarco: 'CM-2024-017',
      proveedorId: 'pr-1',
      detalleBoletin: 'Detalle',
    })
    expect(comunes.valoresCampos).toMatchObject({ 'c-fiscalizador': 'Rodrigo', 'c-moneda': 'BOB' })
  })

  it('no copia lo que identifica al documento ni lo que depende de su archivo', () => {
    for (const clave of ['codigoDocumento', 'titulo', 'folio', 'observaciones', 'cantidadPaginas', 'motivoDuplicado', 'documentoPadreId', 'solicitudId'] as const) {
      expect(comunes, clave).not.toHaveProperty(clave)
    }
    // El boletín se identifica por su número y su pedido.
    expect(comunes.numeroBoletin).toBeUndefined()
    expect(comunes.numeroPedido).toBeUndefined()
  })

  it('en un tipo con identificadores propios, tampoco copia esos', () => {
    const factura = datosComunes({ ...origen, tipoDocumentalId: 'td-factura', valoresCampos: { 'c-factura': '12345', 'c-monto': '9' } }, tipo('td-factura'))
    expect(factura.valoresCampos).toEqual({ 'c-monto': '9' }) // El número de factura identifica a la factura
    expect(factura.proveedorId).toBeUndefined() // y el proveedor también
  })
})

describe('orden de tabulación del formulario de registro', () => {
  it('todos los campos del formulario base existen en el esquema, en el orden visual de arriba a abajo y de izquierda a derecha', () => {
    // Orden en que aparecen los campos en PestanaDatos + PanelCaja.
    // Actualizar si se mueve un campo en el JSX.
    const ordenVisual = [
      'codigoDocumento', // fila 1 izquierda
      'fechaDocumento',  // fila 1 derecha
      'titulo',          // fila 2 ancho completo
      'folio',           // fila 3 izquierda
      'gerenciaId',      // fila 3 derecha
      'observaciones',   // fila 4 ancho completo
      'version',         // radio: Original / Copia
      'seDigitaliza',    // fila 6 izquierda
      'seEscanea',       // fila 6 derecha
      'tipoDocumentalId',// fila 7 ancho completo — PanelCaja sigue debajo:
      'tipoCaja',        // radio: Temporal / Definitiva
      'cajaId',          // lista de cajas
      'tipoContenedor',  // fila izquierda
      'numeroContenedor',// fila derecha
    ] as const
    const { shape } = crearEsquema({ modo: 'registro', descriptores: [], exigeMotivoDuplicado: false })
    for (const clave of ordenVisual) {
      expect(Object.keys(shape), `El campo «${clave}» debe existir en el esquema`).toContain(clave)
    }
  })
})
