import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { listarTodo } from '.'
import { crearServiciosMock } from './mock'
import { ErrorServicio } from './errores'
import { CODIGOS_ERROR_OCR, ErrorOcr } from './ocr/contrato'
import { OcrSimulado } from './ocr/ocr-simulado'

const servicios = crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0))

describe('repositorio simulado', () => {
  it('pagina los resultados', async () => {
    const pagina2 = await servicios.documentos.listar({ pagina: 2, tamanoPagina: 10 })
    expect(pagina2.elementos).toHaveLength(10)
    expect(pagina2.total).toBe(datos.documentos.length)
    expect(pagina2.elementos[0]?.id).toBe(datos.documentos[10]?.id)
  })

  it('filtra por igualdad y cuenta el total filtrado', async () => {
    const resultado = await servicios.solicitudes.listar({ filtros: { estado: 'recibida' } })
    expect(resultado.total).toBe(2)
    expect(resultado.elementos.every((s) => s.estado === 'recibida')).toBe(true)
  })

  it('filtra por una lista de valores', async () => {
    const estados = ['recibida', 'asignada'] as const
    const resultado = await servicios.solicitudes.listar({ filtros: { estado: estados } })
    expect(resultado.total).toBe(datos.solicitudes.filter((s) => (estados as readonly string[]).includes(s.estado)).length)
  })

  it('ordena antes de paginar', async () => {
    const { elementos } = await servicios.historial.listar({ tamanoPagina: 3, orden: { campo: 'fecha', direccion: 'desc' } })
    const fechas = [...datos.historial.map((e) => e.fecha)].sort().reverse().slice(0, 3)
    expect(elementos.map((e) => e.fecha)).toEqual(fechas)
  })

  it('listarTodo recorre todas las páginas', async () => {
    const todo = await listarTodo(servicios.historial)
    expect(todo).toHaveLength(datos.historial.length)
    expect(datos.historial.length).toBeGreaterThan(500)
  })

  it('no entrega referencias a los datos originales', async () => {
    const { elementos } = await servicios.usuarios.listar()
    elementos[0]!.nombre = 'Otro nombre'
    expect(datos.usuarios[0]?.nombre).not.toBe('Otro nombre')
  })

  it('un id inexistente da un error claro con número de seguimiento', async () => {
    const error = await servicios.cajas.obtener('no-existe').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorServicio)
    expect((error as ErrorServicio).message).toBe('No se encontró la caja.')
    expect((error as ErrorServicio).numeroSeguimiento).toMatch(/^ERR-/)
  })
})

describe('número de soporte', () => {
  it('se ofrece solo cuando la persona no puede resolver el problema', () => {
    for (const codigo of ['archivo_ilegible', 'tipo_desconocido', 'accion_no_permitida', 'datos_invalidos', 'cancelado', 'servicio_no_disponible']) {
      expect(new ErrorServicio(codigo, 'x').requiereSoporte, codigo).toBe(false)
    }
    for (const codigo of ['error_interno', 'sin_almacenamiento', 'algo_nuevo']) {
      expect(new ErrorServicio(codigo, 'x').requiereSoporte, codigo).toBe(true)
    }
  })

  it('los errores de OCR que arregla la persona están en la lista', () => {
    for (const codigo of CODIGOS_ERROR_OCR) {
      expect(new ErrorServicio(codigo, 'x').requiereSoporte, codigo).toBe(codigo === 'error_interno')
    }
  })
})

describe('OcrSimulado', () => {
  const ocr = new OcrSimulado(datos.ejemplosOcr, 0)
  const pdf = (nombre: string) => new File(['contenido'], nombre, { type: 'application/pdf' })

  it('propone campos con su confianza y se identifica como simulado', async () => {
    const resultado = await ocr.analizar(pdf('boletin.pdf'))
    expect(resultado.simulado).toBe(true)
    expect(resultado.nombreArchivo).toBe('boletin.pdf')
    expect(resultado.campos.length).toBeGreaterThan(0)
    for (const campo of resultado.campos) {
      expect(campo.confianza).toBeGreaterThanOrEqual(0)
      expect(campo.confianza).toBeLessThanOrEqual(1)
      expect(campo.valor).not.toBe('')
    }
  })

  it('el mismo archivo da siempre el mismo resultado', async () => {
    expect(await ocr.analizar(pdf('a.pdf'))).toEqual(await ocr.analizar(pdf('a.pdf')))
  })

  it('respeta el tipo documental pedido', async () => {
    for (const tipoDocumentalId of ['td-fiscalizacion-de-contrato', 'td-anexos-procesos', 'td-contrato-sap']) {
      const resultado = await ocr.analizar(pdf('x.pdf'), { tipoDocumentalId })
      expect(resultado.tipoDocumentalId).toBe(tipoDocumentalId)
    }
  })

  it('rechaza formatos que no puede leer', async () => {
    const texto = new File(['x'], 'notas.txt', { type: 'text/plain' })
    const error = await ocr.analizar(texto).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorOcr)
    expect((error as ErrorOcr).codigo).toBe('formato_no_soportado')
  })

  it('rechaza archivos demasiado grandes', async () => {
    const grande = new File([new Uint8Array(50 * 1024 * 1024 + 1)], 'g.pdf', { type: 'application/pdf' })
    const error = await ocr.analizar(grande).catch((e: unknown) => e)
    expect((error as ErrorOcr).codigo).toBe('archivo_muy_grande')
  })

  it('se puede cancelar', async () => {
    const lento = new OcrSimulado(datos.ejemplosOcr, 10_000)
    const control = new AbortController()
    const promesa = lento.analizar(pdf('a.pdf'), { signal: control.signal })
    control.abort()
    const error = await promesa.catch((e: unknown) => e)
    expect((error as ErrorOcr).codigo).toBe('cancelado')
  })

  it('el catálogo de ejemplos llega al servicio', async () => {
    const resultado = await servicios.ocr.analizar(pdf('a.pdf'), { tipoDocumentalId: 'td-fiscalizacion-de-contrato' })
    expect(resultado.tipoDocumentalId).toBe('td-fiscalizacion-de-contrato')
  })
})
