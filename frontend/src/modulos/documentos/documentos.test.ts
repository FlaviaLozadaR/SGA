import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import {
  encontrarDuplicados,
  estadoTrasRegistrar,
  formatearContenedor,
  leerContenedor,
  motivoNoPermitidoDocumento,
  problemasDeCaja,
  problemasParaGuardar,
  problemasParaRegistrar,
  puedeCambiarEstado,
  siguienteCodigoBarras,
  siguienteNumeroCaja,
  transicionDeRegistroValida,
  ESTADOS_DOCUMENTO,
  ESTADOS_EDITABLES,
  FORMATO_CODIGO_BARRAS,
  type Actor,
  type DatosCaja,
  type DatosDocumento,
  type Documento,
} from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { CLAVE_ALMACEN_DATOS } from '@/servicios/mock/almacen'
import { memoria, datosSinTope, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { calcularAvance } from '../solicitudes/avance'
import { documentoADatos } from './formulario'

const DANIELA: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' } // Responsable de s-409 (asignada), s-401 y s-390
const MARCO: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' } // Responsable de s-405 y s-396
const ARCHIVO: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const CAJA_MANT: DatosCaja = {
  tipo: 'temporal',
  gerenciaId: 'g-mant',
  ubicacion: 'Vagón 3',
  codigoAnterior: null,
  precinto1: null,
  precinto2: null,
  descripcion: 'Mantenimiento, prueba',
  fechaRecepcion: '2026-11-05',
}

let datos: DatosEjemplo

beforeEach(() => {
  datos = structuredClone(originales)
})

const rechazo = (promesa: Promise<unknown>) => promesa.then(() => null, (error: unknown) => error as ErrorServicio)

/** Un contrato SAP válido de mantenimiento, para la solicitud s-409 de Daniela, listo para registrar. */
function contrato(cajaId: string, extra: Partial<DatosDocumento> = {}): DatosDocumento {
  return {
    solicitudId: 's-409',
    documentoPadreId: null,
    codigoDocumento: null,
    titulo: 'Contrato SAP CM-2026-900 – pedido 4599990001',
    fechaDocumento: null,
    folio: null,
    observaciones: null,
    version: 'original',
    seDigitaliza: true,
    seEscanea: true,
    gerenciaId: 'g-mant',
    tipoDocumentalId: 'td-contrato-sap',
    numeroPedido: '4599990001',
    numeroBoletin: null,
    detalleBoletin: null,
    ges: null,
    contratoMarco: 'CM-2026-900',
    proveedorId: 'pr-1',
    fechaInicio: null,
    fechaFinal: null,
    valoresCampos: { 'c-codigo-de-proveedor': '100234', 'c-proveedor': 'Proveedor de prueba' },
    tema: null,
    formato: 'fisico',
    nivelSeguridad: 'corporativa',
    cajaId,
    contenedor: 'Carpeta 01',
    cantidadPaginas: 12,
    motivoDuplicado: null,
    ...extra,
  }
}

async function conCaja() {
  const servicios = serviciosDePrueba(datos)
  const caja = await servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
  return { servicios, caja }
}

describe('reglas de estado del registro', () => {
  it('registrar lleva un borrador a por digitalizar y uno devuelto por datos, a calidad', () => {
    expect(estadoTrasRegistrar('borrador')).toBe('por_digitalizar')
    expect(estadoTrasRegistrar('observado_datos')).toBe('en_calidad')
  })

  it('el resto de los estados no se pueden registrar', () => {
    for (const estado of ESTADOS_DOCUMENTO) {
      if (estado === 'borrador' || estado === 'observado_datos') continue
      expect(estadoTrasRegistrar(estado), estado).toBeNull()
      expect(transicionDeRegistroValida(estado), estado).toBe(false)
    }
  })

  it('cada cambio de estado del registro está permitido por el flujo', () => {
    for (const estado of ['borrador', 'observado_datos'] as const) {
      expect(transicionDeRegistroValida(estado)).toBe(true)
      expect(puedeCambiarEstado(estado, estadoTrasRegistrar(estado)!)).toBe(true)
    }
  })
})

describe('permisos', () => {
  const solicitud = (parche: Partial<Parameters<typeof motivoNoPermitidoDocumento>[1]>) => ({
    ...originales.solicitudes.find((s) => s.id === 's-409')!,
    ...parche,
  })
  const borrador = originales.documentos.find((d) => d.estado === 'borrador')!

  it('cualquier Supervisor, Auxiliar o el administrador crea documentos, en una solicitud asignada o en proceso; el Usuario no', () => {
    expect(motivoNoPermitidoDocumento(null, solicitud({}), DANIELA)).toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud({ estado: 'en_proceso' }), DANIELA)).toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud({}), MARCO)).toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud({}), ARCHIVO)).toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud({}), { usuarioId: 'u-paola', rol: 'administrador' })).toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud({}), { usuarioId: 'u-oscar', rol: 'usuario' })).toMatch(/Supervisor/)
  })

  it.each(['enviada', 'cancelada', 'completada'] as const)('una solicitud %s no admite documentos', (estado) => {
    expect(motivoNoPermitidoDocumento(null, solicitud({ estado }), DANIELA)).toMatch(/ya no admite/)
  })

  it('se edita hasta que llega a Calidad: borradores, registrados sin llegar a Calidad y devueltos por datos', () => {
    const s = solicitud({ id: borrador.solicitudId, responsableId: borrador.gestorId, estado: 'en_proceso' })
    const actor: Actor = { usuarioId: borrador.gestorId, rol: 'colaborador' }
    expect(motivoNoPermitidoDocumento(borrador, s, actor)).toBeNull()
    expect(motivoNoPermitidoDocumento({ ...borrador, estado: 'observado_datos' }, s, actor)).toBeNull()
    for (const estado of ['por_digitalizar', 'en_digitalizacion'] as const) {
      expect(motivoNoPermitidoDocumento({ ...borrador, estado }, s, actor), estado).toBeNull()
    }
    for (const estado of ESTADOS_DOCUMENTO) {
      if (ESTADOS_EDITABLES.includes(estado) || estado === 'en_calidad') continue
      expect(motivoNoPermitidoDocumento({ ...borrador, estado }, s, actor), estado).toMatch(/ya no se puede editar/)
    }
  })

  it('en Control de Calidad corrige el Supervisor, aunque la solicitud figure en otra etapa; el Auxiliar no', () => {
    const s = solicitud({ id: borrador.solicitudId, responsableId: borrador.gestorId, estado: 'en_proceso' })
    const enCalidad = { ...borrador, estado: 'en_calidad' as const }
    expect(motivoNoPermitidoDocumento(enCalidad, s, { usuarioId: borrador.gestorId, rol: 'colaborador' })).toBeNull()
    expect(motivoNoPermitidoDocumento(enCalidad, s, { usuarioId: borrador.gestorId, rol: 'auxiliar' })).toMatch(/ya no se puede editar/)
  })
})

describe('código de barras', () => {
  it('es siempre de 9 dígitos y mayor que todos los existentes', () => {
    expect(siguienteCodigoBarras(['014230101', '014230999', '000000005'])).toBe('014231000')
    expect(siguienteCodigoBarras([])).toBe('000000001')
  })

  it('ignora lo que no tiene el formato', () => {
    expect(siguienteCodigoBarras(['abc', '123', '014230101'])).toBe('014230102')
  })

  it('avisa cuando se agotan', () => {
    expect(() => siguienteCodigoBarras(['999999999'])).toThrow(/agotaron/)
  })
})

describe('contenedor', () => {
  it('es una referencia dentro de la caja: tipo y número', () => {
    expect(formatearContenedor('Carpeta', '05')).toBe('Carpeta 05')
    expect(leerContenedor('Carpeta 05')).toEqual({ tipo: 'Carpeta', numero: '05' })
    expect(leerContenedor('Sobre grande 2')).toEqual({ tipo: 'Sobre grande', numero: '2' })
    expect(leerContenedor(null)).toEqual({ tipo: '', numero: '' })
  })
})

describe('numeración de cajas', () => {
  it('genera 9 dígitos, sigue la numeración del tipo y no reutiliza uno existente', () => {
    const temporal = siguienteNumeroCaja(originales.cajas, 'temporal')
    const definitiva = siguienteNumeroCaja(originales.cajas, 'definitiva')
    expect(temporal).toMatch(/^0130\d{5}$/)
    expect(definitiva).toMatch(/^02\d{7}$/)
    expect(originales.cajas.map((c) => c.numero)).not.toContain(temporal)
    expect(originales.cajas.map((c) => c.numero)).not.toContain(definitiva)
    const mayorTemporal = Math.max(...originales.cajas.map((c) => c.numero).filter((n) => n.startsWith('0130')).map(Number))
    expect(Number(temporal)).toBe(mayorTemporal + 1)
  })

  it('con una lista vacía empieza el primero de cada tipo', () => {
    expect(siguienteNumeroCaja([], 'temporal')).toBe('013000001')
    expect(siguienteNumeroCaja([], 'definitiva')).toBe('020000001')
  })

  it('valida lo que escribe la persona', () => {
    expect(problemasDeCaja(CAJA_MANT)).toEqual([])
    expect(problemasDeCaja({ ...CAJA_MANT, ubicacion: ' ' })).toEqual([])
    expect(problemasDeCaja({ ...CAJA_MANT, codigoAnterior: 'P06109' })).toEqual([])
    expect(problemasDeCaja({ ...CAJA_MANT, precinto1: 'P-1', precinto2: 'P-1' })).toEqual(['Los dos precintos no pueden ser iguales.'])
  })
})

describe('validación de los datos del documento', () => {
  const tipo = originales.tiposDocumentales.find((t) => t.id === 'td-contrato-sap')!
  const completo = contrato('cx-x')

  it('un documento completo no tiene problemas', () => {
    expect(problemasParaRegistrar(completo, tipo)).toEqual([])
  })

  it('para un borrador solo pide el tipo y la gerencia', () => {
    const casiVacio = { ...completo, titulo: '', numeroPedido: null, cajaId: null, contenedor: null, cantidadPaginas: 0, valoresCampos: {} }
    expect(problemasParaGuardar(casiVacio, tipo)).toEqual([])
    expect(problemasParaGuardar({ ...casiVacio, gerenciaId: '' }, tipo)).toEqual(['Elige la gerencia.'])
    expect(problemasParaGuardar(completo, undefined)).toContain('Elige el tipo documental.')
  })

  it('para registrar pide lo obligatorio del tipo, con el nombre del campo, y la caja', () => {
    const problemas = problemasParaRegistrar(
      { ...completo, titulo: '', numeroPedido: null, contratoMarco: null, cajaId: null, contenedor: null, cantidadPaginas: 0 },
      tipo,
      (id) => originales.campos.find((c) => c.id === id)?.nombre ?? id,
    )
    expect(problemas).toEqual(
      expect.arrayContaining([
        'Escribe el título del documento.',
        'Completa «Solicitud de Pedido».',
        'Completa «Contrato Marco/Pedido».',
        'Elige o crea la caja donde va el documento.',
        'Indica el contenedor dentro de la caja.',
        'Indica cuántas páginas tiene el documento.',
      ]),
    )
    expect(problemas.some((p) => p.includes('Proveedor'))).toBe(false)
  })

  it('los campos propios obligatorios del tipo se piden con su nombre (Comprobante RT y EPP)', () => {
    const comprobante = originales.tiposDocumentales.find((t) => t.id === 'td-comprobante-rt-y-epp')!
    const problemas = problemasParaRegistrar(
      { ...completo, tipoDocumentalId: comprobante.id, valoresCampos: { 'c-gestion': '2026' } },
      comprobante,
      (id) => originales.campos.find((c) => c.id === id)?.nombre ?? id,
    )
    expect(problemas).toEqual(
      expect.arrayContaining(['Completa «Nro. Solicitud».', 'Completa «Nombre y Apellido».', 'Completa «Gerencia».']),
    )
    expect(problemas.some((p) => p.includes('Gestión'))).toBe(false)
    // «Lugar de Trabajo» y «Matrícula» ya no son campos de este tipo.
    expect(problemas.some((p) => p.includes('Lugar de Trabajo') || p.includes('Matrícula'))).toBe(false)
  })

  it('no valida el formato de pedido, GES ni contrato marco: no están confirmados', () => {
    expect(problemasParaRegistrar({ ...completo, numeroPedido: 'cualquier cosa', ges: 'x', contratoMarco: '1' }, tipo)).toEqual([])
  })

  it('la fecha de inicio no puede ser posterior a la final', () => {
    expect(problemasParaGuardar({ ...completo, fechaInicio: '2026-11-01', fechaFinal: '2026-10-01' }, tipo)).toEqual([
      'La fecha de inicio no puede ser posterior a la fecha final.',
    ])
  })
})

describe('guardar un borrador', () => {
  it('crea el documento con código de barras de 9 dígitos puesto por el sistema', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    expect(creado.codigoBarras).toMatch(FORMATO_CODIGO_BARRAS)
    expect(creado.estado).toBe('borrador')
    expect(creado.gestorId).toBe('u-daniela')
    expect(creado.fechaRegistro).toBe('2026-11-05')
    expect(creado.clase).toBe('contrato')
    expect(creado.id).toMatch(/^d-\d{4}$/)
    expect(datos.documentos.map((d) => d.id)).not.toContain(creado.id) // No toca los datos de ejemplo
  })

  it('no obedece a un código de barras, gestor o estado que venga de afuera', async () => {
    const { servicios, caja } = await conCaja()
    const intento = { ...contrato(caja.id), codigoBarras: '000000001', gestorId: 'u-marco', estado: 'publicado' } as DatosDocumento
    const creado = await servicios.documentos.guardar(intento, DANIELA)
    expect(creado.codigoBarras).not.toBe('000000001')
    expect(creado.gestorId).toBe('u-daniela')
    expect(creado.estado).toBe('borrador')
  })

  it('actualiza el mismo documento sin cambiar su código de barras', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const cambiado = await servicios.documentos.guardar(contrato(caja.id, { folio: '15', titulo: 'Otro título' }), DANIELA, creado.id)
    expect(cambiado.id).toBe(creado.id)
    expect(cambiado.codigoBarras).toBe(creado.codigoBarras)
    expect(cambiado.folio).toBe('15')
    expect((await listarTodo(servicios.documentos)).filter((d) => d.codigoBarras === creado.codigoBarras)).toHaveLength(1)
  })

  it('limpia espacios y descarta los campos que el tipo no pide', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(
      contrato(caja.id, { titulo: '  Con espacios  ', folio: '   ', valoresCampos: { 'c-codigo-de-proveedor': ' 100234 ', 'c-proveedor': ' Proveedor de prueba ', 'c-matricula': 'F-1', 'c-hes': '' } }),
      DANIELA,
    )
    expect(creado.titulo).toBe('Con espacios')
    expect(creado.folio).toBeNull()
    expect(creado.valoresCampos).toEqual({ 'c-codigo-de-proveedor': '100234', 'c-proveedor': 'Proveedor de prueba' })
  })

  it('rechaza lo que no existe o no corresponde, sin dejar rastro', async () => {
    const { servicios, caja } = await conCaja()
    const eventos = (await listarTodo(servicios.historial)).length
    const documentos = (await listarTodo(servicios.documentos)).length
    const casos: [Partial<DatosDocumento>, RegExp][] = [
      [{ gerenciaId: 'g-no-existe' }, /gerencia/],
      [{ proveedorId: 'pr-no-existe', tipoDocumentalId: 'td-informacion-tecnica' }, /proveedor/],
      [{ cajaId: 'cx-no-existe' }, /caja indicada no existe/],
      [{ cajaId: 'cx-405' }, /otra gerencia/],
      [{ tipoDocumentalId: 'td-inventado' }, /tipo documental/],
      [{ documentoPadreId: 'd-no-existe' }, /documento principal/],
    ]
    for (const [parche, mensaje] of casos) {
      const error = await rechazo(servicios.documentos.guardar(contrato(caja.id, parche), DANIELA))
      expect(error?.codigo, JSON.stringify(parche)).toBe('datos_invalidos')
      expect(error?.message).toMatch(mensaje)
    }
    expect(await listarTodo(servicios.historial)).toHaveLength(eventos)
    expect(await listarTodo(servicios.documentos)).toHaveLength(documentos)
  })

  it('no admite una caja que ya no está abierta', async () => {
    const servicios = serviciosDePrueba(datos)
    const cerrada = datos.cajas.find((c) => c.gerenciaId === 'g-mant' && c.estado !== 'abierta')!
    const error = await rechazo(servicios.documentos.guardar(contrato(cerrada.id), DANIELA))
    expect(error?.message).toMatch(/no está abierta/)
  })
})

describe('permisos en el repositorio', () => {
  it.each([['el Usuario', { usuarioId: 'u-oscar', rol: 'usuario' } as Actor]])('rechaza a %s', async (_, actor) => {
    const { servicios, caja } = await conCaja()
    const eventos = (await listarTodo(servicios.historial)).length
    const error = await rechazo(servicios.documentos.guardar(contrato(caja.id), actor))
    expect(error?.codigo).toBe('accion_no_permitida')
    expect((await rechazo(servicios.documentos.registrar(contrato(caja.id), actor)))?.codigo).toBe('accion_no_permitida')
    expect(await listarTodo(servicios.historial)).toHaveLength(eventos)
  })

  it('rechaza una solicitud que no admite documentos', async () => {
    const { servicios, caja } = await conCaja()
    await servicios.solicitudes.cancelar('s-409', 'Se retiró el pedido', ARCHIVO)
    expect((await rechazo(servicios.documentos.guardar(contrato(caja.id), DANIELA)))?.message).toMatch(/cancelada/)
  })

  it('rechaza una solicitud o un documento que no existen', async () => {
    const { servicios, caja } = await conCaja()
    expect((await rechazo(servicios.documentos.guardar(contrato(caja.id, { solicitudId: 's-0' }), DANIELA)))?.codigo).toBe('no_encontrado')
    expect((await rechazo(servicios.documentos.guardar(contrato(caja.id), DANIELA, 'd-9999')))?.codigo).toBe('no_encontrado')
  })

  it('un documento registrado se corrige sin cambiar de estado, y la corrección debe dejarlo completo', async () => {
    const { servicios, caja } = await conCaja()
    const registrado = await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    expect(registrado.estado).toBe('por_digitalizar')

    const corregido = await servicios.documentos.guardar(contrato(caja.id, { folio: '1', titulo: 'Contrato corregido' }), DANIELA, registrado.id)
    expect(corregido).toMatchObject({ id: registrado.id, estado: 'por_digitalizar', folio: '1', titulo: 'Contrato corregido', codigoBarras: registrado.codigoBarras })
    const eventos = (await listarTodo(servicios.historial)).filter((e) => e.entidad === 'documento' && e.entidadId === registrado.id).map((e) => e.accion)
    expect(eventos).toContain('Corrigió el documento')

    // Ya está registrado: no puede quedar incompleto.
    const incompleto = await rechazo(servicios.documentos.guardar(contrato(caja.id, { titulo: '' }), DANIELA, registrado.id))
    expect(incompleto?.codigo).toBe('datos_invalidos')
    expect((await servicios.documentos.obtener(registrado.id)).titulo).toBe('Contrato corregido')

    // Y «registrar» ya no aplica: no vuelve a registrarse.
    expect((await rechazo(servicios.documentos.registrar(contrato(caja.id), DANIELA, registrado.id)))?.codigo).toBe('accion_no_permitida')
  })

  it('no mueve un documento a otra solicitud', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const error = await rechazo(servicios.documentos.guardar(contrato(caja.id, { solicitudId: 's-401' }), DANIELA, creado.id))
    expect(error?.codigo).toBe('accion_no_permitida')
  })
})

describe('registrar', () => {
  it('pasa el documento a por digitalizar y la solicitud a en proceso', async () => {
    const { servicios, caja } = await conCaja()
    expect((await servicios.solicitudes.obtener('s-409')).estado).toBe('asignada')
    const registrado = await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    expect(registrado.estado).toBe('por_digitalizar')
    expect(registrado.cajaId).toBe(caja.id)
    expect(registrado.contenedor).toBe('Carpeta 01')
    expect((await servicios.solicitudes.obtener('s-409')).estado).toBe('en_proceso')
  })

  it('un borrador guardado se registra después, sin cambiar su código de barras', async () => {
    const { servicios, caja } = await conCaja()
    const borrador = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const registrado = await servicios.documentos.registrar(contrato(caja.id), DANIELA, borrador.id)
    expect(registrado.id).toBe(borrador.id)
    expect(registrado.codigoBarras).toBe(borrador.codigoBarras)
    expect(registrado.estado).toBe('por_digitalizar')
  })

  it('exige todo lo obligatorio, la caja y el contenedor, y no cambia nada si falta algo', async () => {
    const { servicios } = await conCaja()
    const antes = await listarTodo(servicios.documentos)
    const error = await rechazo(servicios.documentos.registrar(contrato('', { titulo: '', cajaId: null, contenedor: null }), DANIELA))
    expect(error?.codigo).toBe('datos_invalidos')
    expect(error?.message).toContain('Escribe el título del documento.')
    expect(error?.message).toContain('Elige o crea la caja')
    expect(await listarTodo(servicios.documentos)).toEqual(antes)
    expect((await servicios.solicitudes.obtener('s-409')).estado).toBe('asignada')
  })

  it('un documento devuelto por un error de datos vuelve a calidad y resuelve su observación', async () => {
    const servicios = serviciosDePrueba(datos)
    const devuelto = datos.documentos.find((d) => d.estado === 'observado_datos')!
    const gestor: Actor = { usuarioId: devuelto.gestorId, rol: 'colaborador' }
    expect(datos.observaciones.some((o) => o.documentoId === devuelto.id && o.estado === 'abierta' && o.tipoError === 'datos')).toBe(true)
    const corregido = await servicios.documentos.registrar({ ...documentoADatos(devuelto), folio: 'Corregido' }, gestor, devuelto.id)
    expect(corregido.estado).toBe('en_calidad')
    expect(corregido.folio).toBe('Corregido')
    const observaciones = await listarTodo(servicios.observaciones, { filtros: { documentoId: devuelto.id } })
    expect(observaciones.every((o) => o.estado === 'resuelta')).toBe(true)
  })
})

describe('auditoría de documentos', () => {
  const eventosDe = async (servicios: ReturnType<typeof serviciosDePrueba>, id: string) =>
    listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: id }, orden: { campo: 'id', direccion: 'asc' } })

  it('crear un borrador deja quién, qué, cuándo, sobre qué y el valor', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    expect(await eventosDe(servicios, creado.id)).toMatchObject([
      {
        entidad: 'documento',
        usuarioId: 'u-daniela',
        accion: 'Creó el borrador',
        fecha: '2026-11-05T10:30:00',
        valorAnterior: null,
        valorNuevo: 'borrador',
        detalle: expect.stringContaining(creado.codigoBarras),
      },
    ])
  })

  it('actualizar deja el antes y el después de lo que cambió, y no deja evento si no cambió nada', async () => {
    const { servicios, caja } = await conCaja()
    const creado = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    await servicios.documentos.guardar(contrato(caja.id), DANIELA, creado.id)
    expect(await eventosDe(servicios, creado.id)).toHaveLength(1)
    await servicios.documentos.guardar(contrato(caja.id, { folio: '15', valoresCampos: { ...contrato(caja.id).valoresCampos, 'c-codigo-de-proveedor': '100587' } }), DANIELA, creado.id)
    const [, cambio] = await eventosDe(servicios, creado.id)
    expect(cambio).toMatchObject({
      accion: 'Actualizó el borrador',
      valorAnterior: expect.stringContaining('Folio: vacío'),
      valorNuevo: expect.stringContaining('Folio: 15'),
      detalle: expect.stringMatching(/Cambió 2 campos: .*Folio.*Código de Proveedor|Cambió 2 campos: .*Código de Proveedor.*Folio/),
    })
    expect(cambio!.valorAnterior).toContain('Código de Proveedor: 100234')
    expect(cambio!.valorNuevo).toContain('Código de Proveedor: 100587')
  })

  it('registrar deja el cambio de estado, la caja y el contenedor', async () => {
    const { servicios, caja } = await conCaja()
    const borrador = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    await servicios.documentos.registrar(contrato(caja.id), DANIELA, borrador.id)
    const eventos = await eventosDe(servicios, borrador.id)
    expect(eventos.at(-1)).toMatchObject({
      accion: 'Registró el documento',
      valorAnterior: 'borrador',
      valorNuevo: 'por_digitalizar',
      detalle: expect.stringContaining(`Caja ${caja.numero}, Carpeta 01`),
    })
  })

  it('registrar directo deja un solo evento, con valor anterior vacío', async () => {
    const { servicios, caja } = await conCaja()
    const registrado = await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    const eventos = await eventosDe(servicios, registrado.id)
    expect(eventos).toHaveLength(1)
    expect(eventos[0]).toMatchObject({ accion: 'Registró el documento', valorAnterior: null, valorNuevo: 'por_digitalizar' })
  })

  it('comenzar el registro de la solicitud y crear la caja también quedan registrados', async () => {
    const { servicios, caja } = await conCaja()
    const registrado = await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    const solicitud = await listarTodo(servicios.historial, { filtros: { entidad: 'solicitud', entidadId: 's-409' } })
    expect(solicitud.at(-1)).toMatchObject({ accion: 'Comenzó el registro', valorAnterior: 'asignada', valorNuevo: 'en_proceso', usuarioId: 'u-daniela' })
    const deCaja = await listarTodo(servicios.historial, { filtros: { entidad: 'caja', entidadId: caja.id } })
    // La caja también anota que le entró el documento.
    expect(deCaja).toMatchObject([
      { accion: 'Creó la caja', valorNuevo: caja.numero, usuarioId: 'u-lucia' },
      { accion: 'Entraron documentos', usuarioId: 'u-daniela' },
    ])
    expect(registrado.estado).toBe('por_digitalizar')
  })

  it('la bitácora solo agrega: lo anterior no cambia', async () => {
    const { servicios, caja } = await conCaja()
    const antes = structuredClone(await listarTodo(servicios.historial))
    await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    expect((await listarTodo(servicios.historial)).slice(0, antes.length)).toEqual(antes)
  })

  it('un registro que falla no deja eventos', async () => {
    const { servicios, caja } = await conCaja()
    const antes = (await listarTodo(servicios.historial)).length
    await rechazo(servicios.documentos.registrar(contrato(caja.id, { titulo: '' }), DANIELA))
    expect(await listarTodo(servicios.historial)).toHaveLength(antes)
  })
})

describe('el código de barras no se repite', () => {
  it('ni con registros simultáneos', async () => {
    for (const s of datos.solicitudes) s.cantidadDocumentos = 0
    const { servicios, caja } = await conCaja()
    const creados = await Promise.all(Array.from({ length: 40 }, (_, i) => servicios.documentos.guardar(contrato(caja.id, { folio: String(i) }), DANIELA)))
    const codigos = (await listarTodo(servicios.documentos)).map((d) => d.codigoBarras)
    expect(new Set(creados.map((d) => d.codigoBarras)).size).toBe(40)
    expect(new Set(codigos).size).toBe(codigos.length)
    for (const codigo of codigos) expect(codigo).toMatch(FORMATO_CODIGO_BARRAS)
  })

  it('ni desde dos pestañas del navegador que comparten el almacenamiento', async () => {
    const compartido = memoria()
    const pestanaA = serviciosDePrueba(datosSinTope(originales), compartido)
    const pestanaB = serviciosDePrueba(datosSinTope(originales), compartido)
    const caja = await pestanaA.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    // La pestaña B no pidió nada todavía: debe ver la caja que creó A.
    expect((await pestanaB.cajas.obtener(caja.id)).numero).toBe(caja.numero)

    const total = originales.documentos.length
    const lotes = await Promise.all(
      Array.from({ length: 10 }, (_, i) => [
        pestanaA.documentos.guardar(contrato(caja.id, { folio: `A${i}` }), DANIELA),
        pestanaB.documentos.guardar(contrato(caja.id, { folio: `B${i}` }), DANIELA),
      ]).flat(),
    )
    const codigos = lotes.map((d) => d.codigoBarras)
    expect(new Set(codigos).size).toBe(20)
    // Ninguna pestaña pisó lo que hizo la otra: están los 20 documentos en las dos vistas.
    for (const pestana of [pestanaA, pestanaB]) {
      const todos = await listarTodo(pestana.documentos)
      expect(todos).toHaveLength(total + 20)
      expect(new Set(todos.map((d) => d.codigoBarras)).size).toBe(todos.length)
    }
  })

  it('ni después de recargar la página', async () => {
    const compartido = memoria()
    const antes = serviciosDePrueba(datosSinTope(originales), compartido)
    const caja = await antes.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const primero = await antes.documentos.guardar(contrato(caja.id), DANIELA)
    const despues = serviciosDePrueba(datosSinTope(originales), compartido)
    const segundo = await despues.documentos.guardar(contrato(caja.id), DANIELA)
    expect(segundo.codigoBarras).not.toBe(primero.codigoBarras)
    expect(Number(segundo.codigoBarras)).toBeGreaterThan(Number(primero.codigoBarras))
  })

  it('un cambio hecho en otra pestaña se ve sin recargar, y restablecer también', async () => {
    const compartido = memoria()
    const a = serviciosDePrueba(datosSinTope(originales), compartido)
    const b = serviciosDePrueba(datosSinTope(originales), compartido)
    await a.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    expect(await listarTodo(b.cajas)).toHaveLength(originales.cajas.length + 1)
    await a.restablecerDatos()
    expect(compartido.contenido[CLAVE_ALMACEN_DATOS]).toBeUndefined()
    expect(await listarTodo(b.cajas)).toHaveLength(originales.cajas.length)
  })
})

describe('cajas', () => {
  it('crea una caja abierta con número de 9 dígitos puesto por el sistema', async () => {
    const servicios = serviciosDePrueba(datos)
    const caja = await servicios.cajas.crear({ ...CAJA_MANT, codigoAnterior: '013000111', precinto1: 'P-1', precinto2: 'P-2' }, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    expect(caja.numero).toMatch(/^0130\d{5}$/)
    expect(caja).toMatchObject({ estado: 'abierta', responsableId: 'u-lucia', proceso: 'AI', tipo: 'temporal', codigoAnterior: '013000111', precinto1: 'P-1' })
    const definitiva = await servicios.cajas.crear({ ...CAJA_MANT, tipo: 'definitiva', ubicacion: 'Archivo Central, pasillo 2' }, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    expect(definitiva.numero).toMatch(/^02\d{7}$/)
    expect(definitiva.proceso).toBe('AI')
    expect(definitiva.id).not.toBe(caja.id)
  })

  it('dos cajas seguidas no repiten número ni identificador', async () => {
    const servicios = serviciosDePrueba(datos)
    const cajas = await Promise.all([1, 2, 3, 4, 5].map(() => servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })))
    expect(new Set(cajas.map((c) => c.numero)).size).toBe(5)
    expect(new Set(cajas.map((c) => c.id)).size).toBe(5)
  })

  it('el número de una caja nueva no reutiliza uno que ya existe, aunque se reciclen los viejos', async () => {
    const servicios = serviciosDePrueba(datos)
    const caja = await servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    expect(datos.cajas.map((c) => c.numero)).not.toContain(caja.numero)
  })

  it('valida los datos y el rol', async () => {
    const servicios = serviciosDePrueba(datos)
    expect((await rechazo(servicios.cajas.crear({ ...CAJA_MANT, gerenciaId: 'g-no' }, { usuarioId: 'u-lucia', rol: 'colaborador' as const })))?.codigo).toBe('datos_invalidos')
    expect((await rechazo(servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-marco', rol: 'auxiliar' })))?.codigo).toBe('accion_no_permitida')
  })

  it('crear una caja deja su evento', async () => {
    const servicios = serviciosDePrueba(datos)
    const caja = await servicios.cajas.crear(CAJA_MANT, ARCHIVO)
    const eventos = await listarTodo(servicios.historial, { filtros: { entidad: 'caja', entidadId: caja.id } })
    expect(eventos).toMatchObject([{ accion: 'Creó la caja', usuarioId: 'u-lucia', fecha: '2026-11-05T10:30:00' }])
  })
})

describe('posibles duplicados', () => {
  const tipoPedido = originales.tiposDocumentales.find((t) => t.id === 'td-contrato-sap')!
  const existente = originales.documentos.find((d) => d.tipoDocumentalId === 'td-contrato-sap' && d.numeroPedido && d.contratoMarco)!
  const comoExistente = (): DatosDocumento => ({
    ...contrato('cx-x'),
    tipoDocumentalId: 'td-contrato-sap',
    numeroPedido: existente.numeroPedido,
    contratoMarco: existente.contratoMarco,
    valoresCampos: {},
  })

  it('avisa cuando coinciden todos los campos identificadores del tipo', () => {
    const encontrados = encontrarDuplicados(comoExistente(), originales.documentos, tipoPedido)
    expect(encontrados.map((d) => d.id)).toContain(existente.id)
    expect(encontrados.every((d) => d.tipoDocumentalId === 'td-contrato-sap')).toBe(true)
  })

  it('no distingue mayúsculas, tildes ni espacios sobrantes', () => {
    const otro = { ...comoExistente(), numeroPedido: ` ${existente.numeroPedido} ` }
    expect(encontrarDuplicados(otro, originales.documentos, tipoPedido).length).toBeGreaterThan(0)
  })

  it('no avisa si cambia algún identificador, ni con identificadores vacíos, ni contra sí mismo ni contra anulados', () => {
    expect(encontrarDuplicados({ ...comoExistente(), numeroPedido: '4500000000' }, originales.documentos, tipoPedido)).toEqual([])
    expect(encontrarDuplicados({ ...comoExistente(), numeroPedido: null }, originales.documentos, tipoPedido)).toEqual([])
    const todos = encontrarDuplicados(comoExistente(), originales.documentos, tipoPedido)
    expect(encontrarDuplicados(comoExistente(), originales.documentos, tipoPedido, todos[0]!.id).map((d) => d.id)).not.toContain(todos[0]!.id)
    const anulados = originales.documentos.map((d) => ({ ...d, estado: 'anulado' as const }))
    expect(encontrarDuplicados(comoExistente(), anulados, tipoPedido)).toEqual([])
  })

  it('exige todos los identificadores: el mismo pedido con otro contrato marco no es duplicado', () => {
    const doc = originales.documentos.find((d) => d.id === existente.id)!
    expect(encontrarDuplicados({ ...doc, contratoMarco: 'CM-0000-000' }, originales.documentos, tipoPedido)).toEqual([])
    expect(encontrarDuplicados(doc, originales.documentos, tipoPedido).map((d) => d.id)).toContain(doc.id)
  })

  it('un tipo sin identificadores nunca avisa', () => {
    const sin = { ...tipoPedido, camposBase: tipoPedido.camposBase.map((c) => ({ ...c, identificador: false })) }
    expect(encontrarDuplicados(comoExistente(), originales.documentos, sin)).toEqual([])
  })

  it('registrar pide el motivo y lo guarda; sin duplicado, no lo guarda', async () => {
    const servicios = serviciosDePrueba(datos)
    const caja = await servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const base = { ...comoExistente(), cajaId: caja.id, gerenciaId: 'g-mant', titulo: 'Pedido repetido', valoresCampos: { 'c-codigo-de-proveedor': '100234', 'c-proveedor': 'Proveedor de prueba' } }
    expect((await servicios.documentos.buscarDuplicados(base)).length).toBeGreaterThan(0)

    const sinMotivo = await rechazo(servicios.documentos.registrar(base, DANIELA))
    expect(sinMotivo?.codigo).toBe('datos_invalidos')
    expect(sinMotivo?.message).toMatch(/Indica el motivo/)
    // Un borrador sí se guarda: solo avisa al registrar.
    expect((await servicios.documentos.guardar(base, DANIELA)).estado).toBe('borrador')

    const registrado = await servicios.documentos.registrar({ ...base, motivoDuplicado: 'Es una copia' }, DANIELA)
    expect(registrado.motivoDuplicado).toBe('Es una copia')
    const evento = (await listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: registrado.id } })).at(-1)
    expect(evento?.detalle).toContain('Posible duplicado: Es una copia')

    const distinto = await servicios.documentos.registrar({ ...base, numeroPedido: '4500000000', motivoDuplicado: 'No hace falta' }, DANIELA)
    expect(distinto.motivoDuplicado).toBeNull()
  })

  it('al editar un documento no se avisa de duplicado contra sí mismo', async () => {
    const servicios = serviciosDePrueba(datos)
    const caja = await servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const creado = await servicios.documentos.guardar({ ...contrato(caja.id), numeroPedido: '4511112222', contratoMarco: 'CM-7777' }, DANIELA)
    expect(await servicios.documentos.buscarDuplicados({ ...contrato(caja.id), numeroPedido: '4511112222', contratoMarco: 'CM-7777' }, creado.id)).toEqual([])
    expect((await servicios.documentos.buscarDuplicados({ ...contrato(caja.id), numeroPedido: '4511112222', contratoMarco: 'CM-7777' })).map((d) => d.id)).toEqual([creado.id])
  })
})

describe('adjuntos', () => {
  it('se crean como un documento nuevo, ligados a un documento principal ya guardado', async () => {
    const { servicios, caja } = await conCaja()
    const padre = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const hijo = await servicios.documentos.guardar(contrato(caja.id, { documentoPadreId: padre.id, titulo: 'Anexo', contratoMarco: 'CM-9002' }), DANIELA)
    expect(hijo.documentoPadreId).toBe(padre.id)
    expect(hijo.codigoBarras).not.toBe(padre.codigoBarras)
  })

  it('el documento principal debe existir, ser de la misma solicitud y no ser a su vez un adjunto', async () => {
    const { servicios, caja } = await conCaja()
    const padre = await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const hijo = await servicios.documentos.guardar(contrato(caja.id, { documentoPadreId: padre.id }), DANIELA)
    const error = (parche: Partial<DatosDocumento>) => rechazo(servicios.documentos.guardar(contrato(caja.id, parche), DANIELA))
    expect((await error({ documentoPadreId: hijo.id }))?.message).toMatch(/no puede tener a su vez otros adjuntos/)
    expect((await error({ documentoPadreId: 'd-0001' }))?.message).toMatch(/misma solicitud/)
    expect((await rechazo(servicios.documentos.guardar(contrato(caja.id, { documentoPadreId: padre.id }), DANIELA, padre.id)))?.message).toMatch(/de sí mismo/)
  })

  it('los adjuntos no cuentan en el avance de la solicitud', async () => {
    const { servicios, caja } = await conCaja()
    const padre = await servicios.documentos.registrar(contrato(caja.id), DANIELA)
    await servicios.documentos.registrar(contrato(caja.id, { documentoPadreId: padre.id, contratoMarco: 'CM-9003' }), DANIELA)
    const solicitud = await servicios.solicitudes.obtener('s-409')
    const documentos = await listarTodo(servicios.documentos, { filtros: { solicitudId: 's-409' } })
    expect(documentos).toHaveLength(2)
    const avance = calcularAvance(solicitud, documentos)
    expect(avance.pasos[1]?.detalle).toBe(`1 de ${solicitud.cantidadDocumentos}`)
  })
})

describe('persistencia', () => {
  it('lo registrado sobrevive a recargar y "restablecer" vuelve a los datos de ejemplo', async () => {
    const compartido = memoria()
    const antes = serviciosDePrueba(structuredClone(originales), compartido)
    const caja = await antes.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const registrado = await antes.documentos.registrar(contrato(caja.id), DANIELA)
    const recargado = serviciosDePrueba(structuredClone(originales), compartido)
    expect((await recargado.documentos.obtener(registrado.id)).estado).toBe('por_digitalizar')
    expect((await recargado.solicitudes.obtener('s-409')).estado).toBe('en_proceso')
    await recargado.restablecerDatos()
    expect((await rechazo(recargado.documentos.obtener(registrado.id)))?.codigo).toBe('no_encontrado')
    expect((await recargado.solicitudes.obtener('s-409')).estado).toBe('asignada')
    expect(await listarTodo(recargado.documentos)).toHaveLength(originales.documentos.length)
  })

  it('solo guarda las tablas que cambiaron', async () => {
    const compartido = memoria()
    const servicios = serviciosDePrueba(structuredClone(originales), compartido)
    const caja = await servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    await servicios.documentos.guardar(contrato(caja.id), DANIELA)
    const { tablas } = JSON.parse(compartido.contenido[CLAVE_ALMACEN_DATOS]!) as { tablas: object }
    expect(Object.keys(tablas).sort()).toEqual(['cajas', 'contenedores', 'documentos', 'historial', 'observaciones', 'solicitudes'])
  })

  it('si no se puede guardar, no se aplica el cambio', async () => {
    const lleno = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    const servicios = serviciosDePrueba(structuredClone(originales), lleno)
    const error = await rechazo(servicios.cajas.crear(CAJA_MANT, { usuarioId: 'u-lucia', rol: 'colaborador' as const }))
    expect(error?.codigo).toBe('sin_almacenamiento')
    expect(await listarTodo(servicios.cajas)).toHaveLength(originales.cajas.length)
  })
})

describe('los datos de ejemplo cumplen las reglas nuevas', () => {
  it('todo documento fuera de borrador pasa la validación de registro', () => {
    const nombreCampo = (id: string) => originales.campos.find((c) => c.id === id)?.nombre ?? id
    for (const doc of originales.documentos) {
      if (doc.estado === 'borrador') continue
      const tipo = originales.tiposDocumentales.find((t) => t.id === doc.tipoDocumentalId)
      expect(problemasParaRegistrar(documentoADatos(doc as Documento), tipo, nombreCampo), doc.id).toEqual([])
    }
  })

  it('ningún tipo repite un campo base', () => {
    for (const tipo of originales.tiposDocumentales) {
      expect(new Set(tipo.camposBase.map((c) => c.campo)).size, tipo.id).toBe(tipo.camposBase.length)
    }
  })

  it('el aviso de duplicados solo está definido donde el catálogo lo pide (Contrato SAP)', () => {
    const conIdentificadores = originales.tiposDocumentales
      .filter((t) => [...t.camposBase, ...t.campos].some((c) => c.identificador))
      .map((t) => t.id)
    expect(conIdentificadores).toEqual(['td-contrato-sap'])
  })
})
