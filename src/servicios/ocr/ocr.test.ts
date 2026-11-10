import { describe, expect, it, vi } from 'vitest'
import { datos } from '@/datos'
import { ErrorOcr, type OcrService } from './contrato'
import { crearOcr } from './index'
import { AVISO_RESPALDO, OcrConRespaldo } from './ocr-con-respaldo'
import { OcrReal } from './ocr-real'
import { OcrSimulado } from './ocr-simulado'

const archivo = () => new File(['contenido'], 'boletin.pdf', { type: 'application/pdf' })
const RESPUESTA = {
  nombreArchivo: 'boletin.pdf',
  tipoDocumentalId: 'td-bm',
  tipoDetectado: false,
  motor: 'Motor',
  simulado: false,
  campos: [
    {
      campo: 'numeroPedido',
      etiqueta: 'Número de pedido',
      valor: '4500123456',
      confianza: 0.98,
      requiereRevision: false,
      posicion: { pagina: 1, poligono: [[0.1, 0.1], [0.2, 0.1], [0.2, 0.15], [0.1, 0.15]] },
    },
  ],
  codigoBarras: { codigo: '014230101', formato: 'Code128', formatoValido: true, posicion: { pagina: 1, poligono: [] } },
  paginas: [{ numero: 1, ancho: 100, alto: 100, anguloEnderezado: 0, ruidoEliminado: false, texto: 't', duracionMs: 5, imagen: null }],
  duracionMs: 5,
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

function clienteCon(pedir: (url: string, init?: RequestInit) => Promise<Response>) {
  const espia = vi.fn(pedir)
  return { ocr: new OcrReal({ url: 'http://prueba:1/', fetch: espia as unknown as typeof fetch }), espia }
}

const fallaDeRed = () => Promise.reject(new TypeError('Failed to fetch'))

async function errorDe(promesa: Promise<unknown>): Promise<ErrorOcr> {
  const error = await promesa.then(() => null, (e: unknown) => e)
  expect(error).toBeInstanceOf(ErrorOcr)
  return error as ErrorOcr
}

describe('OcrReal', () => {
  it('envía el archivo y el tipo al servicio local', async () => {
    const { ocr, espia } = clienteCon(async () => json(RESPUESTA))
    await ocr.analizar(archivo(), { tipoDocumentalId: 'td-bm', incluirImagenes: true })
    const [url, init] = espia.mock.calls[0]!
    expect(url).toBe('http://prueba:1/ocr')
    expect(init?.method).toBe('POST')
    const formulario = init?.body as FormData
    expect((formulario.get('archivo') as File).name).toBe('boletin.pdf')
    expect(formulario.get('tipoDocumentalId')).toBe('td-bm')
    expect(formulario.get('incluirImagenes')).toBe('true')
  })

  it('no envía lo que no se pidió', async () => {
    const { ocr, espia } = clienteCon(async () => json(RESPUESTA))
    await ocr.analizar(archivo())
    const formulario = espia.mock.calls[0]![1]?.body as FormData
    expect(formulario.has('tipoDocumentalId')).toBe(false)
    expect(formulario.has('incluirImagenes')).toBe(false)
    expect(formulario.has('listas')).toBe(false)
  })

  it('envía las listas conocidas como JSON, para que el servicio corrija lo leído', async () => {
    const { ocr, espia } = clienteCon(async () => json(RESPUESTA))
    await ocr.analizar(archivo(), { listas: { proveedores: ['Montajes Chaco Ltda.'] } })
    const formulario = espia.mock.calls[0]![1]?.body as FormData
    expect(JSON.parse(formulario.get('listas') as string)).toEqual({ proveedores: ['Montajes Chaco Ltda.'] })
  })

  it('devuelve lo leído junto con la corrección, tal como lo manda el servicio', async () => {
    const corregido = {
      ...RESPUESTA.campos[0]!,
      campo: 'proveedorEmpresa',
      valor: 'Montajes Chaco Ltda.',
      valorLeido: 'Montajes Chaco.Ltdà.',
      coincidencia: { lista: 'proveedores', similitud: 1 },
    }
    const { ocr } = clienteCon(async () => json({ ...RESPUESTA, campos: [corregido] }))
    const [campo] = (await ocr.analizar(archivo())).campos
    expect(campo?.valor).toBe('Montajes Chaco Ltda.')
    expect(campo?.valorLeido).toBe('Montajes Chaco.Ltdà.')
    expect(campo?.coincidencia).toEqual({ lista: 'proveedores', similitud: 1 })
  })

  it('devuelve los campos con confianza, revisión y posición, sin aviso', async () => {
    const { ocr } = clienteCon(async () => json(RESPUESTA))
    const resultado = await ocr.analizar(archivo())
    expect(resultado.campos[0]).toEqual(RESPUESTA.campos[0])
    expect(resultado.codigoBarras?.codigo).toBe('014230101')
    expect(resultado.simulado).toBe(false)
    expect(resultado.aviso).toBeNull()
  })

  it('una falla de red dice que el servicio no está disponible', async () => {
    const { ocr } = clienteCon(fallaDeRed)
    const error = await errorDe(ocr.analizar(archivo()))
    expect(error.codigo).toBe('servicio_no_disponible')
    expect(error.message).toContain('no está activo')
  })

  it('agotar el tiempo también dice que el servicio no está disponible', async () => {
    const pedir = (_: string, init?: RequestInit) =>
      new Promise<Response>((_, rechazar) => init?.signal?.addEventListener('abort', () => rechazar(new DOMException('fin', 'TimeoutError'))))
    const ocr = new OcrReal({ fetch: pedir as unknown as typeof fetch, tiempoMaximoMs: 5 })
    expect((await errorDe(ocr.analizar(archivo()))).codigo).toBe('servicio_no_disponible')
  })

  it('cancelar se informa como cancelación, no como caída del servicio', async () => {
    const pedir = (_: string, init?: RequestInit) =>
      new Promise<Response>((_, rechazar) => init?.signal?.addEventListener('abort', () => rechazar(new DOMException('fin', 'AbortError'))))
    const ocr = new OcrReal({ fetch: pedir as unknown as typeof fetch })
    const control = new AbortController()
    const promesa = ocr.analizar(archivo(), { signal: control.signal })
    control.abort()
    expect((await errorDe(promesa)).codigo).toBe('cancelado')
  })

  it.each([
    ['tipo_desconocido', 'No hay plantilla para ese tipo.', 422],
    ['archivo_ilegible', 'No se pudo leer el archivo.', 422],
    ['archivo_muy_grande', 'Pesa demasiado.', 413],
  ])('muestra el mensaje del servicio para %s', async (codigo, mensaje, status) => {
    const { ocr } = clienteCon(async () => json({ codigo, mensaje }, status))
    const error = await errorDe(ocr.analizar(archivo()))
    expect(error.codigo).toBe(codigo)
    expect(error.message).toBe(mensaje)
  })

  it('un error sin detalle da un mensaje claro', async () => {
    const { ocr } = clienteCon(async () => new Response('<html>500</html>', { status: 500 }))
    const error = await errorDe(ocr.analizar(archivo()))
    expect(error.codigo).toBe('error_interno')
    expect(error.message).not.toContain('html')
  })

  it('una respuesta sin sentido no pasa como resultado', async () => {
    const { ocr } = clienteCon(async () => json({ inesperado: true }))
    expect((await errorDe(ocr.analizar(archivo()))).codigo).toBe('error_interno')
  })

  it('estado: activo, con motor y tipos', async () => {
    const { ocr, espia } = clienteCon(async () => json({ motor: 'RapidOCR', tiposDocumentales: [{ id: 'td-bm', nombre: 'Boletín' }] }))
    expect(await ocr.estado()).toEqual({
      modo: 'real',
      disponible: true,
      motor: 'RapidOCR',
      tiposDocumentales: [{ id: 'td-bm', nombre: 'Boletín' }],
      aviso: null,
    })
    expect(espia.mock.calls[0]![0]).toBe('http://prueba:1/salud')
  })

  it('estado: sin servicio no falla, lo informa', async () => {
    const { ocr } = clienteCon(fallaDeRed)
    const estado = await ocr.estado()
    expect(estado.disponible).toBe(false)
    expect(estado.aviso).toContain('no está activo')
  })
})

describe('caída al simulado', () => {
  const simulado = new OcrSimulado(datos.ejemplosOcr, 0)

  it('con el servicio activo, usa el real', async () => {
    const { ocr } = clienteCon(async () => json(RESPUESTA))
    const resultado = await new OcrConRespaldo(ocr, simulado).analizar(archivo())
    expect(resultado.simulado).toBe(false)
    expect(resultado.aviso).toBeNull()
    expect(resultado.motor).toBe('Motor')
  })

  it('con el servicio caído, responde con el simulado y avisa', async () => {
    const { ocr } = clienteCon(fallaDeRed)
    const resultado = await new OcrConRespaldo(ocr, simulado).analizar(archivo(), { tipoDocumentalId: 'td-migracion-boletin-de-medicion' })
    expect(resultado.simulado).toBe(true)
    expect(resultado.aviso).toBe(AVISO_RESPALDO)
    expect(resultado.campos.length).toBeGreaterThan(0)
    expect(resultado.tipoDocumentalId).toBe('td-migracion-boletin-de-medicion')
  })

  it('un archivo ilegible no cae al simulado: se informa', async () => {
    const { ocr } = clienteCon(async () => json({ codigo: 'archivo_ilegible', mensaje: 'Ilegible.' }, 422))
    expect((await errorDe(new OcrConRespaldo(ocr, simulado).analizar(archivo()))).codigo).toBe('archivo_ilegible')
  })

  it('un tipo desconocido no cae al simulado: se informa', async () => {
    const { ocr } = clienteCon(async () => json({ codigo: 'tipo_desconocido', mensaje: 'Sin plantilla.' }, 422))
    expect((await errorDe(new OcrConRespaldo(ocr, simulado).analizar(archivo()))).codigo).toBe('tipo_desconocido')
  })

  it('cancelar no cae al simulado', async () => {
    const principal: OcrService = {
      analizar: () => Promise.reject(new ErrorOcr('cancelado', 'Cancelado.')),
      estado: () => simulado.estado(),
    }
    expect((await errorDe(new OcrConRespaldo(principal, simulado).analizar(archivo()))).codigo).toBe('cancelado')
  })

  it('el estado indica que se está usando el simulado y por qué', async () => {
    const { ocr } = clienteCon(fallaDeRed)
    const estado = await new OcrConRespaldo(ocr, simulado).estado()
    expect(estado).toMatchObject({ modo: 'simulado', disponible: true, aviso: AVISO_RESPALDO })
  })

  it('el estado refleja al real cuando vuelve', async () => {
    let activo = false
    const { ocr } = clienteCon(() => (activo ? Promise.resolve(json({ motor: 'RapidOCR', tiposDocumentales: [] })) : fallaDeRed()))
    const conRespaldo = new OcrConRespaldo(ocr, simulado)
    expect((await conRespaldo.estado()).modo).toBe('simulado')
    activo = true
    expect((await conRespaldo.estado()).modo).toBe('real')
  })
})

describe('elección de la implementación', () => {
  const ejemplos = datos.ejemplosOcr

  it.each([undefined, '', 'simulado', 'otra-cosa'])('con VITE_OCR=%s usa el simulado', (modo) => {
    expect(crearOcr({ modo, ejemplos })).toBeInstanceOf(OcrSimulado)
  })

  it('con VITE_OCR=real usa el servicio, con respaldo', () => {
    expect(crearOcr({ modo: 'real', ejemplos })).toBeInstanceOf(OcrConRespaldo)
  })
})

describe('OcrSimulado sigue el contrato', () => {
  it('trae revisión, y no presenta datos de ejemplo como leídos', async () => {
    const resultado = await new OcrSimulado(datos.ejemplosOcr, 0).analizar(archivo(), { tipoDocumentalId: 'td-bm' })
    expect(resultado.simulado).toBe(true)
    expect(resultado.codigoBarras).toBeNull()
    for (const campo of resultado.campos) {
      expect(campo.requiereRevision).toBe(campo.confianza < 0.8)
      expect(campo.posicion).toBeNull()
    }
    expect(resultado.campos.some((campo) => campo.requiereRevision)).toBe(true)
  })
})
