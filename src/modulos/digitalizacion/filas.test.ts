import { describe, expect, it } from 'vitest'
import type { Caja, Documento, Pagina, Solicitud } from '@/modelo'
import type { ProgresoDeDocumento } from './cola'
import { construirFilas, contarPorEstado, filtrarFilas, filtrarSinEstado, SIN_FILTROS, textoBusquedaFila } from './filas'

const solicitudes = [{ id: 's-1', codigoGenerico: 'SOL-2026-0401' }, { id: 's-2', codigoGenerico: 'SOL-2026-0402' }] as Solicitud[]
const cajas = [{ id: 'cx-1', numero: '013000515' }, { id: 'cx-2', numero: '013000516' }] as Caja[]

function doc(id: string, estado: Documento['estado'], cambios: Partial<Documento> = {}): Documento {
  return {
    id,
    codigoBarras: `0142301${id.slice(-2)}`,
    titulo: `Documento ${id}`,
    estado,
    solicitudId: 's-1',
    cajaId: 'cx-1',
    gerenciaId: 'g-1',
    cantidadPaginas: 3,
    numeroPedido: '4500123456',
    contenedor: 'Carpeta 01',
    limpieza: null,
    ...cambios,
  } as Documento
}

const pagina = (documentoId: string, numero: number, estadoLimpieza: Pagina['estadoLimpieza'] = 'limpia', cambios: Partial<Pagina> = {}): Pagina => ({
  id: `${documentoId}-p${numero}`,
  documentoId,
  numero,
  archivo: 'x.png',
  estadoLimpieza,
  motivoDuda: estadoLimpieza === 'dudosa' ? 'x' : null,
  ...cambios,
})

const construir = (documentos: Documento[], paginas: Pagina[] = [], progreso: ProgresoDeDocumento[] = [], fallo: (id: string) => string | undefined = () => undefined) =>
  construirFilas({ documentos, paginas, solicitudes, cajas, progreso, fallo })

describe('construirFilas', () => {
  it('incluye solo lo que corresponde a Digitalización', () => {
    const filas = construir([doc('d-01', 'por_digitalizar'), doc('d-02', 'borrador'), doc('d-03', 'publicado', { limpieza: 'limpio' }), doc('d-04', 'en_calidad')])
    expect(filas.map((f) => f.id)).toEqual(['d-01'])
  })

  it('trae solicitud, caja y el estado en la cola', () => {
    const [fila] = construir([doc('d-01', 'por_digitalizar')])
    expect(fila).toMatchObject({ solicitudCodigo: 'SOL-2026-0401', cajaNumero: '013000515', estado: 'por_digitalizar', conteo: null, motivo: null })
  })

  it('un documento limpiando con trabajo en marcha muestra su avance', () => {
    const progreso: ProgresoDeDocumento = { documentoId: 'd-01', fase: 'limpiando', hechas: 2, total: 5, paginaActual: 3 }
    const [fila] = construir([doc('d-01', 'en_digitalizacion', { limpieza: 'limpiando' })], [], [progreso])
    expect(fila).toMatchObject({ estado: 'limpiando', interrumpido: false, fase: 'limpiando' })
    expect(fila?.progreso).toEqual(progreso)
  })

  it('un documento que quedó «limpiando» sin trabajo (se recargó la página) se muestra con error y se puede reintentar', () => {
    const [fila] = construir([doc('d-01', 'en_digitalizacion', { limpieza: 'limpiando' })], [pagina('d-01', 1)])
    expect(fila).toMatchObject({ estado: 'con_error', interrumpido: true })
    expect(fila?.motivo).toContain('se interrumpió')
  })

  it('cuenta páginas limpias, dudosas y con error, sin las eliminadas', () => {
    const paginas = [
      pagina('d-01', 1),
      pagina('d-01', 2, 'dudosa'),
      pagina('d-01', 3, 'corregida'),
      pagina('d-01', 4, 'error'),
      pagina('d-01', 5, 'dudosa', { eliminada: true }),
    ]
    const [fila] = construir([doc('d-01', 'en_digitalizacion', { limpieza: 'con_error', motivoLimpieza: 'La página 4 está dañada.' })], paginas)
    expect(fila).toMatchObject({ paginasActivas: 4, limpias: 2, dudosas: [2], conError: 1, motivo: 'La página 4 está dañada.' })
  })

  it('avisa cuando el escaneo no tiene las mismas páginas que el registro', () => {
    const [fila] = construir([doc('d-01', 'en_calidad', { limpieza: 'limpio', cantidadPaginas: 5 })], [pagina('d-01', 1), pagina('d-01', 2), pagina('d-01', 3)])
    expect(fila?.conteo?.coincide).toBe(false)
    expect(fila?.conteo?.aviso).toContain('Faltan 2')
    const [igual] = construir([doc('d-02', 'en_calidad', { limpieza: 'limpio', cantidadPaginas: 2 })], [pagina('d-02', 1), pagina('d-02', 2)])
    expect(igual?.conteo?.coincide).toBe(true)
  })

  it('muestra por qué no se pudo subir un documento que no llegó a empezar', () => {
    const [fila] = construir([doc('d-01', 'por_digitalizar')], [], [], (id) => (id === 'd-01' ? 'El servicio no está activo.' : undefined))
    expect(fila?.motivo).toBe('El servicio no está activo.')
  })

  it('ordena lo que necesita atención primero y lo terminado al final', () => {
    const filas = construir([
      doc('d-01', 'en_calidad', { limpieza: 'limpio' }),
      doc('d-02', 'por_digitalizar'),
      doc('d-03', 'en_digitalizacion', { limpieza: 'con_error' }),
      doc('d-04', 'en_calidad', { limpieza: 'limpio_con_avisos' }),
      doc('d-05', 'en_digitalizacion', { limpieza: 'limpiando' }),
    ], [], [{ documentoId: 'd-05', fase: 'limpiando', hechas: 0, total: 2, paginaActual: 1 }])
    expect(filas.map((f) => f.estado)).toEqual(['con_error', 'limpiando', 'por_digitalizar', 'limpio_con_avisos', 'limpio'])
  })

  it('un documento devuelto por la imagen vuelve como «por digitalizar»', () => {
    const [fila] = construir([doc('d-01', 'observado_imagen', { limpieza: 'limpio' })])
    expect(fila?.estado).toBe('por_digitalizar')
  })
})

describe('filtros y conteos', () => {
  const filas = construir([
    doc('d-01', 'por_digitalizar'),
    doc('d-02', 'por_digitalizar', { solicitudId: 's-2', cajaId: 'cx-2', gerenciaId: 'g-2' }),
    doc('d-03', 'en_calidad', { limpieza: 'limpio_con_avisos' }),
    doc('d-04', 'en_digitalizacion', { limpieza: 'con_error' }),
  ])

  it('sin filtros trae todo', () => {
    expect(filtrarFilas(filas, SIN_FILTROS)).toHaveLength(4)
  })

  it('filtra por estado, gerencia (con subáreas), solicitud y caja, y se combinan', () => {
    expect(filtrarFilas(filas, { ...SIN_FILTROS, estado: 'por_digitalizar' }).map((f) => f.id)).toEqual(['d-02', 'd-01'].sort())
    expect(filtrarFilas(filas, { ...SIN_FILTROS, gerenciaIds: new Set(['g-2']) }).map((f) => f.id)).toEqual(['d-02'])
    expect(filtrarFilas(filas, { ...SIN_FILTROS, solicitudId: 's-2' }).map((f) => f.id)).toEqual(['d-02'])
    expect(filtrarFilas(filas, { ...SIN_FILTROS, cajaId: 'cx-1' })).toHaveLength(3)
    expect(filtrarFilas(filas, { ...SIN_FILTROS, cajaId: 'cx-1', estado: 'por_digitalizar' }).map((f) => f.id)).toEqual(['d-01'])
    expect(filtrarFilas(filas, { ...SIN_FILTROS, solicitudId: 's-2', estado: 'con_error' })).toEqual([])
  })

  it('filtra por el estado del documento en el flujo, como lo manda el Inicio', () => {
    const ids = filtrarFilas(filas, { ...SIN_FILTROS, estadosDocumento: ['por_digitalizar', 'en_digitalizacion', 'observado_imagen'] }).map((f) => f.id)
    expect(ids.sort()).toEqual(['d-01', 'd-02', 'd-04'])
  })

  it('el conteo por estado ignora el filtro de estado pero respeta los demás', () => {
    const cuenta = contarPorEstado(filtrarSinEstado(filas, { ...SIN_FILTROS, cajaId: 'cx-1', estado: 'limpio' }))
    expect(cuenta).toEqual({ por_digitalizar: 1, limpiando: 0, limpio: 0, limpio_con_avisos: 1, corregido_a_mano: 0, con_error: 1 })
  })
})

describe('búsqueda', () => {
  it('se puede encontrar por código, título, pedido, solicitud, caja, contenedor o gerencia', () => {
    const [fila] = construir([doc('d-01', 'por_digitalizar')])
    const texto = normalizarSimple(textoBusquedaFila(fila!, () => 'Producción de campo'))
    for (const trozo of ['014230101', 'documento d-01', '4500123456', 'sol-2026-0401', '013000515', 'carpeta 01', 'produccion de campo']) {
      expect(texto).toContain(trozo)
    }
  })
})

const normalizarSimple = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
