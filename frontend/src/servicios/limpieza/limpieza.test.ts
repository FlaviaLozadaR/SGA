import { describe, expect, it } from 'vitest'
import { ErrorLimpieza } from './contrato'
import { LimpiezaReal, MENSAJE_SIN_SERVICIO_LIMPIEZA } from './limpieza-real'

const json = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } })

const PAGINA = {
  indice: 2,
  hashOriginal: 'a'.repeat(64),
  hashLimpia: 'b'.repeat(64),
  hashCorregida: null,
  limpia: true,
  corregida: false,
  confianza: 0.91,
  dudosa: false,
  razones: [],
  metricas: { anguloCorregido: 1.5 },
  correcciones: [],
}

interface Llamada {
  url: string
  init: RequestInit
}

function cliente(respuesta: () => Response | Promise<Response>) {
  const llamadas: Llamada[] = []
  const fetch = ((url: string, init: RequestInit) => {
    llamadas.push({ url, init })
    return Promise.resolve(respuesta())
  }) as typeof globalThis.fetch
  return { servicio: new LimpiezaReal({ url: 'http://127.0.0.1:8765/', fetch }), llamadas }
}

describe('LimpiezaReal', () => {
  it('sube el escaneo con el id del documento y todos sus archivos', async () => {
    const { servicio, llamadas } = cliente(() =>
      json({ escaneo: 1, nombreArchivo: 'a.png, b.png', tipo: 'imagenes', hashArchivo: 'c'.repeat(64), totalPaginas: 2, paginas: [] }),
    )
    const subido = await servicio.subirEscaneo('d-0004', [new File(['1'], 'a.png'), new File(['2'], 'b.png')])
    expect(subido).toEqual({ escaneo: 1, nombreArchivo: 'a.png, b.png', tipo: 'imagenes', hashArchivo: 'c'.repeat(64), totalPaginas: 2 })
    expect(llamadas[0]?.url).toBe('http://127.0.0.1:8765/escaneos')
    const formulario = llamadas[0]?.init.body as FormData
    expect(formulario.get('documentoId')).toBe('d-0004')
    expect(formulario.getAll('archivos')).toHaveLength(2)
  })

  it('limpia una página y devuelve lo que el servicio dice de ella', async () => {
    const { servicio, llamadas } = cliente(() => json(PAGINA))
    const pagina = await servicio.limpiarPagina('d-0004', 2)
    expect(pagina).toMatchObject({ indice: 2, confianza: 0.91, dudosa: false })
    const formulario = llamadas[0]?.init.body as FormData
    expect([formulario.get('documentoId'), formulario.get('pagina')]).toEqual(['d-0004', '2'])
  })

  it('corrige a mano mandando la operación y sus medidas', async () => {
    const { servicio, llamadas } = cliente(() => json({ ...PAGINA, corregida: true }))
    await servicio.corregir('d-0004', 2, { operacion: 'recortar', x: 0.1, y: 0.2, ancho: 0.5, alto: 0.6 })
    expect(llamadas[0]?.url).toBe('http://127.0.0.1:8765/corregir')
    expect(JSON.parse(llamadas[0]?.init.body as string)).toEqual({
      documentoId: 'd-0004',
      pagina: 2,
      operacion: 'recortar',
      parametros: { x: 0.1, y: 0.2, ancho: 0.5, alto: 0.6 },
    })
  })

  it('volver_a_la_limpia manda la operación correcta al servicio sin parámetros extra', async () => {
    const { servicio, llamadas } = cliente(() => json({ ...PAGINA }))
    await servicio.corregir('d-0004', 2, { operacion: 'volver_a_la_limpia' })
    expect(JSON.parse(llamadas[0]?.init.body as string)).toMatchObject({ operacion: 'volver_a_la_limpia', documentoId: 'd-0004', pagina: 2 })
  })

  it('volver_al_original manda la operación correcta al servicio sin parámetros extra', async () => {
    const { servicio, llamadas } = cliente(() => json({ ...PAGINA }))
    await servicio.corregir('d-0004', 2, { operacion: 'volver_al_original' })
    expect(JSON.parse(llamadas[0]?.init.body as string)).toMatchObject({ operacion: 'volver_al_original', documentoId: 'd-0004', pagina: 2 })
  })

  it('arma la dirección de cada versión de la imagen, con el hash para no mostrar una vieja', () => {
    const { servicio } = cliente(() => json({}))
    expect(servicio.urlImagen('d-0004', 3, 'original')).toBe('http://127.0.0.1:8765/paginas/d-0004/3/original')
    expect(servicio.urlImagen('d-0004', 3, 'actual', 'abcdef0123456789ffff')).toBe('http://127.0.0.1:8765/paginas/d-0004/3/actual?v=abcdef0123456789')
  })

  it('un error del servicio llega con su código y su mensaje en español', async () => {
    const { servicio } = cliente(() => json({ codigo: 'pagina_no_existe', mensaje: 'El escaneo tiene 3 páginas; no existe la página 9.' }, 404))
    await expect(servicio.limpiarPagina('d-0004', 9)).rejects.toMatchObject({
      name: 'ErrorLimpieza',
      codigo: 'pagina_no_existe',
      message: 'El escaneo tiene 3 páginas; no existe la página 9.',
    })
  })

  it('un error que no se reconoce se muestra con un mensaje genérico, sin detalles técnicos', async () => {
    const { servicio } = cliente(() => new Response('<html>Traceback…</html>', { status: 500 }))
    const error = await servicio.limpiarPagina('d-0004', 1).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ErrorLimpieza)
    expect((error as ErrorLimpieza).codigo).toBe('error_interno')
    expect((error as ErrorLimpieza).message).not.toContain('Traceback')
  })

  it('sin servicio, lo dice con claridad y cómo iniciarlo', async () => {
    const servicio = new LimpiezaReal({ fetch: (() => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch })
    await expect(servicio.subirEscaneo('d-1', [new File(['x'], 'a.pdf')])).rejects.toMatchObject({ codigo: 'servicio_no_disponible', message: MENSAJE_SIN_SERVICIO_LIMPIEZA })
    expect(MENSAJE_SIN_SERVICIO_LIMPIEZA).toContain('npm run dev:todo')
  })

  it('una cancelación se distingue de una caída', async () => {
    const control = new AbortController()
    const servicio = new LimpiezaReal({
      fetch: ((_: string, init: RequestInit) =>
        new Promise((_resolver, rechazar) => init.signal?.addEventListener('abort', () => rechazar(new DOMException('abort', 'AbortError'))))) as typeof fetch,
    })
    const pendiente = servicio.limpiarPagina('d-1', 1, control.signal)
    control.abort()
    await expect(pendiente).rejects.toMatchObject({ codigo: 'cancelado' })
  })

  it('«disponible» es verdadero solo si el servicio dice que sabe limpiar', async () => {
    expect(await cliente(() => json({ estado: 'activo', limpieza: true })).servicio.disponible()).toBe(true)
    expect(await cliente(() => json({ estado: 'activo' })).servicio.disponible()).toBe(false)
    expect(await cliente(() => json({}, 500)).servicio.disponible()).toBe(false)
    expect(await new LimpiezaReal({ fetch: (() => Promise.reject(new Error('x'))) as typeof fetch }).disponible()).toBe(false)
  })

  it('una respuesta que no se entiende no se pasa por buena', async () => {
    const { servicio } = cliente(() => json({ algo: 'raro' }))
    await expect(servicio.limpiarPagina('d-1', 1)).rejects.toMatchObject({ codigo: 'error_interno' })
    await expect(servicio.subirEscaneo('d-1', [new File(['x'], 'a.pdf')])).rejects.toMatchObject({ codigo: 'error_interno' })
  })
})
