import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import {
  claveDeCocido,
  estadoInicialDeContenedor,
  FORMATO_CODIGO_CONTENEDOR,
  siguienteCodigoContenedor,
  type Actor,
  type DatosCaja,
  type DatosDocumento,
} from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { VERSION_DATOS } from '@/servicios/mock/almacen'
import { memoria, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { cocidosDeLosDocumentos, conCodigo, listarCocidos, textoDelCodigo } from './cocidos'

const MARCO: Actor = { usuarioId: 'u-marco', rol: 'produccion' } // Responsable de s-396 (en proceso)
const ARCHIVO: Actor = { usuarioId: 'u-lucia', rol: 'archivo_central' }
const USUARIO: Actor = { usuarioId: 'u-andrea', rol: 'usuario_final' }
const CAJA: DatosCaja = {
  tipo: 'temporal',
  gerenciaId: 'g-mant',
  ubicacion: 'Vagón 3',
  codigoAnterior: null,
  precinto1: null,
  precinto2: null,
  descripcion: 'Mantenimiento, prueba',
  fechaRecepcion: '2026-11-05',
}

const nuevosServicios = (almacenamiento = null as ReturnType<typeof memoria> | null) => serviciosDePrueba(structuredClone(originales), almacenamiento)
type Servicios = ReturnType<typeof nuevosServicios>

const documento = (cajaId: string, contenedor: string, numero: string): DatosDocumento => ({
  solicitudId: 's-396',
  documentoPadreId: null,
  codigoDocumento: null,
  titulo: `Contrato ${numero}`,
  fechaDocumento: null,
  folio: null,
  observaciones: null,
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-contrato-sap',
  numeroPedido: `45999${numero}`,
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: `CM-${numero}`,
  proveedorId: 'pr-1',
  fechaInicio: null,
  fechaFinal: null,
  valoresCampos: { 'c-codigo-de-proveedor': '100235' },
  tema: null,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cajaId,
  contenedor,
  cantidadPaginas: 3,
  motivoDuplicado: null,
})

const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

async function conCaja(sv: Servicios, tipo: DatosCaja['tipo'] = 'temporal') {
  return sv.cajas.crear({ ...CAJA, tipo }, MARCO)
}

describe('el código de un cocido', () => {
  it('tiene 9 dígitos y un prefijo propio, distinto del de los documentos y las cajas', () => {
    const codigo = siguienteCodigoContenedor([])
    expect(codigo).toBe('043000001')
    expect(FORMATO_CODIGO_CONTENEDOR.test(codigo)).toBe(true)
    for (const otro of [...originales.documentos.map((d) => d.codigoBarras), ...originales.cajas.map((c) => c.numero)]) {
      expect(otro.startsWith('043'), otro).toBe(false)
    }
  })

  it('sigue al mayor que exista y nunca repite un código', () => {
    expect(siguienteCodigoContenedor(['043000001', '043000009', '014230101'])).toBe('043000010')
    expect(siguienteCodigoContenedor(['014230101'])).toBe('043000001')
  })

  it('«Cocido 3» y «cocido 03» son el mismo cocido de la misma caja; en otra caja es otro', () => {
    expect(claveDeCocido('c-1', 'Cocido 3')).toBe(claveDeCocido('c-1', ' cocido  03 '))
    expect(claveDeCocido('c-1', 'Cocido 03')).not.toBe(claveDeCocido('c-2', 'Cocido 03'))
    expect(claveDeCocido('c-1', 'Cocido 03')).not.toBe(claveDeCocido('c-1', 'Cocido 04'))
  })

  it('el estado de nacimiento sale de la caja: temporal en una caja temporal, definitivo en una definitiva', () => {
    expect(estadoInicialDeContenedor({ tipo: 'temporal' })).toBe('temporal')
    expect(estadoInicialDeContenedor({ tipo: 'definitiva' })).toBe('definitivo')
  })
})

describe('los cocidos se crean al guardar un documento', () => {
  it('el cocido recibe su código, con estado temporal y código provisional en una caja temporal', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv)
    await sv.documentos.guardar(documento(caja.id, 'Cocido 03', '001'), MARCO)
    const [cocido] = await listarTodo(sv.contenedores)
    expect(cocido).toMatchObject({ codigo: '043000001', cajaId: caja.id, texto: 'Cocido 03', estado: 'temporal', codigoProvisional: '043000001', unificadoEnId: null })
  })

  it('en una caja definitiva el cocido nace definitivo y sin código provisional', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv, 'definitiva')
    await sv.documentos.guardar(documento(caja.id, 'Cocido 01', '002'), MARCO)
    const [cocido] = await listarTodo(sv.contenedores)
    expect(cocido).toMatchObject({ estado: 'definitivo', codigoProvisional: null, unificadoEnId: null })
  })

  it('un segundo documento en el mismo cocido (aunque se escriba distinto) no crea otro', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv)
    await sv.documentos.guardar(documento(caja.id, 'Cocido 3', '003'), MARCO)
    await sv.documentos.guardar(documento(caja.id, 'cocido 03', '004'), MARCO)
    expect(await listarTodo(sv.contenedores)).toHaveLength(1)
  })

  it('otro cocido, u otra caja, recibe el código siguiente', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv)
    const otra = await conCaja(sv)
    await sv.documentos.guardar(documento(caja.id, 'Cocido 01', '005'), MARCO)
    await sv.documentos.guardar(documento(caja.id, 'Cocido 02', '006'), MARCO)
    await sv.documentos.guardar(documento(otra.id, 'Cocido 01', '007'), MARCO)
    expect((await listarTodo(sv.contenedores)).map((c) => c.codigo)).toEqual(['043000001', '043000002', '043000003'])
  })

  it('el adjunto va en el cocido de su principal: no crea uno nuevo', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv)
    const principal = await sv.documentos.guardar(documento(caja.id, 'Cocido 03', '008'), MARCO)
    await sv.documentos.guardar({ ...documento(caja.id, 'Cocido 99', '009'), documentoPadreId: principal.id }, MARCO)
    expect(await listarTodo(sv.contenedores)).toHaveLength(1)
  })

  it('no hay forma de escribir un código: los documentos no lo piden ni lo aceptan', async () => {
    const sv = nuevosServicios()
    // El repositorio solo lee, previsualiza e imprime: ninguna operación recibe un código.
    expect(Object.keys(sv.contenedores).sort()).toEqual(['imprimirEtiquetas', 'listar', 'obtener', 'previsualizar'])
  })
})

describe('los cocidos que ya existían se crean al imprimir su etiqueta', () => {
  const cocidoDeLosDatos = () => {
    const d = originales.documentos.find((x) => x.cajaId && x.contenedor && x.estado !== 'anulado')!
    return { cajaId: d.cajaId!, texto: d.contenedor! }
  }

  it('al principio no hay ningún registro, pero la lista ya muestra los cocidos, sin código', async () => {
    const sv = nuevosServicios()
    expect(await listarTodo(sv.contenedores)).toEqual([])
    const lista = listarCocidos(originales.cajas, originales.documentos, [])
    expect(lista.length).toBeGreaterThan(0)
    expect(conCodigo(lista)).toBe(0)
    expect(lista.every((c) => c.registroId === null && c.documentos > 0)).toBe(true)
    expect(textoDelCodigo(lista[0]!)).toMatch(/Se asigna al imprimir/)
  })

  it('imprimir la etiqueta le asigna el código y deja los eventos; imprimir otra vez no cambia nada', async () => {
    const sv = nuevosServicios()
    const pedido = cocidoDeLosDatos()
    const [primero] = await sv.contenedores.imprimirEtiquetas([pedido], ARCHIVO)
    expect(primero!.codigo).toBe('043000001')
    const [segundo] = await sv.contenedores.imprimirEtiquetas([pedido], ARCHIVO)
    expect(segundo!.id).toBe(primero!.id)
    expect(await listarTodo(sv.contenedores)).toHaveLength(1)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'contenedor' && e.entidadId === primero!.id)
    expect(eventos.map((e) => e.accion)).toEqual(['Asignó el código del cocido', 'Imprimió etiqueta', 'Imprimió etiqueta'])
    expect(eventos.every((e) => e.usuarioId === 'u-lucia')).toBe(true)
  })

  it('no cambia ningún dato guardado de los documentos ni de las cajas', async () => {
    const sv = nuevosServicios()
    const antes = JSON.stringify([await listarTodo(sv.documentos), await listarTodo(sv.cajas)])
    await sv.contenedores.imprimirEtiquetas([cocidoDeLosDatos()], ARCHIVO)
    expect(JSON.stringify([await listarTodo(sv.documentos), await listarTodo(sv.cajas)])).toBe(antes)
  })

  it('guarda solo la tabla nueva y la bitácora, sin subir la versión de los datos', async () => {
    expect(VERSION_DATOS).toBe(6)
    const almacenamiento = memoria()
    const sv = nuevosServicios(almacenamiento)
    await sv.contenedores.imprimirEtiquetas([cocidoDeLosDatos()], ARCHIVO)
    const guardado = JSON.parse(almacenamiento.contenido['archivo-digital.datos']!) as { version: number; tablas: object }
    expect(guardado.version).toBe(6)
    expect(Object.keys(guardado.tablas).sort()).toEqual(['contenedores', 'historial'])
    const otra = nuevosServicios(almacenamiento)
    expect((await listarTodo(otra.contenedores))[0]?.codigo).toBe('043000001')
  })

  it('la vista previa muestra los códigos consecutivos que se asignan al imprimir, en el mismo orden', async () => {
    const sv = nuevosServicios()
    const pedidos = cocidosDeLosDocumentos(originales.documentos).slice(0, 3)
    expect(pedidos).toHaveLength(3)
    const previas = await sv.contenedores.previsualizar(pedidos)
    expect(previas.map((p) => p.codigo)).toEqual(['043000001', '043000002', '043000003'])
    expect(previas.every((p) => !p.existe)).toBe(true)
    const impresos = await sv.contenedores.imprimirEtiquetas(pedidos, ARCHIVO)
    expect(impresos.map((c) => c.codigo)).toEqual(previas.map((p) => p.codigo))
    const despues = await sv.contenedores.previsualizar(pedidos)
    expect(despues.every((p) => p.existe)).toBe(true)
  })

  it('un cocido repetido en el pedido se imprime una sola vez', async () => {
    const sv = nuevosServicios()
    const pedido = cocidoDeLosDatos()
    const impresos = await sv.contenedores.imprimirEtiquetas([pedido, { ...pedido, texto: pedido.texto.toUpperCase() }], ARCHIVO)
    expect(impresos).toHaveLength(1)
  })

  it('imprimen los Colaboradores y el administrador, no el usuario final; y el cocido debe tener documentos', async () => {
    const sv = nuevosServicios()
    await rechaza(sv.contenedores.imprimirEtiquetas([cocidoDeLosDatos()], USUARIO), 'accion_no_permitida')
    await rechaza(sv.contenedores.imprimirEtiquetas([{ cajaId: cocidoDeLosDatos().cajaId, texto: 'Cocido 99' }], ARCHIVO), 'datos_invalidos')
    await rechaza(sv.contenedores.imprimirEtiquetas([{ cajaId: 'cx-9999', texto: 'Cocido 01' }], ARCHIVO), 'no_encontrado')
    expect(await listarTodo(sv.contenedores)).toEqual([])
  })
})

describe('la lista de cocidos en «Cajas y contenedores»', () => {
  it('une los cocidos con código y los que todavía no lo tienen, con su estado y cuántos documentos tienen', async () => {
    const sv = nuevosServicios()
    const caja = await conCaja(sv)
    await sv.documentos.guardar(documento(caja.id, 'Cocido 03', '010'), MARCO)
    await sv.documentos.guardar(documento(caja.id, 'cocido 3', '011'), MARCO)
    const lista = listarCocidos(await listarTodo(sv.cajas), await listarTodo(sv.documentos), await listarTodo(sv.contenedores))
    const nuevo = lista.find((c) => c.cajaId === caja.id)!
    expect(nuevo).toMatchObject({ codigo: '043000001', estado: 'temporal', documentos: 2, numeroCaja: caja.numero })
    // Los demás cocidos de los datos siguen sin código.
    const sinCodigo = lista.filter((c) => c.cajaId !== caja.id)
    expect(sinCodigo.length).toBeGreaterThan(0)
    expect(sinCodigo.every((c) => c.codigo === null)).toBe(true)
  })

  it('un documento anulado no cuenta; un cocido libre conserva su registro aunque ya no tenga documentos', () => {
    const cajas = [{ ...originales.cajas[0]!, id: 'cx-1', numero: '013000001' }]
    const docs = [
      { ...originales.documentos[0]!, id: 'd-1', cajaId: 'cx-1', contenedor: 'Cocido 01', estado: 'anulado' as const },
      { ...originales.documentos[0]!, id: 'd-2', cajaId: 'cx-1', contenedor: 'Cocido 02', estado: 'borrador' as const },
    ]
    const libre = { id: 'ct-1', codigo: '043000001', cajaId: 'cx-1', texto: 'Cocido 01', estado: 'libre' as const, codigoProvisional: '043000001', unificadoEnId: 'ct-9', fechaCreacion: '2026-11-05' }
    const lista = listarCocidos(cajas, docs, [libre])
    expect(lista.map((c) => [c.texto, c.estado, c.documentos])).toEqual([
      ['Cocido 01', 'libre', 0],
      ['Cocido 02', cajas[0]!.tipo === 'temporal' ? 'temporal' : 'definitivo', 1],
    ])
  })

  it('para imprimir en masa una solicitud se piden los cocidos de sus documentos, sin repetir ni contar anulados', () => {
    const docs = [
      { cajaId: 'cx-1', contenedor: 'Cocido 03', estado: 'borrador' as const },
      { cajaId: 'cx-1', contenedor: 'cocido 3', estado: 'por_digitalizar' as const },
      { cajaId: 'cx-1', contenedor: 'Cocido 04', estado: 'anulado' as const },
      { cajaId: 'cx-2', contenedor: 'Cocido 03', estado: 'borrador' as const },
      { cajaId: null, contenedor: 'Cocido 05', estado: 'borrador' as const },
    ]
    expect(cocidosDeLosDocumentos(docs)).toEqual([
      { cajaId: 'cx-1', texto: 'Cocido 03' },
      { cajaId: 'cx-2', texto: 'Cocido 03' },
    ])
  })
})
