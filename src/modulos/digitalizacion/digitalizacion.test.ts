import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import type { Actor, Documento, Id } from '@/modelo'
import { listarTodo } from '@/servicios'
import {
  ErrorLimpieza,
  type EscaneoSubido,
  type LimpiezaService,
  type OperacionCorreccion,
  type PaginaInsertada,
  type PaginaLimpiada,
} from '@/servicios/limpieza/contrato'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { ColaLimpieza, MAXIMO_EN_PARALELO, type ProgresoDeDocumento } from './cola'
import { codigoDelNombre, emparejarArchivos } from './emparejar'

const RUBEN: Actor = { usuarioId: 'u-ruben', rol: 'digitalizacion' }
const MARCO: Actor = { usuarioId: 'u-marco', rol: 'produccion' }
const LUCIA: Actor = { usuarioId: 'u-lucia', rol: 'archivo_central' }

function clonar(): DatosEjemplo {
  return JSON.parse(JSON.stringify(originales)) as DatosEjemplo
}

// ---------------------------------------------------------------- un servicio de limpieza falso

const hash = (texto: string) => texto.padEnd(64, '0').slice(0, 64)

/** Responde sin limpiar nada de verdad. Se puede hacer fallar, dudar o esperar a una puerta. */
class LimpiezaFalsa implements LimpiezaService {
  paginas = new Map<Id, number>()
  dudosas = new Set<string>()
  fallan = new Set<string>()
  sinServicio = false
  subidas: string[] = []
  limpiadas: string[] = []
  correcciones: { indice: number; operacion: OperacionCorreccion }[] = []
  /** Si hay una puerta, cada página espera a que se abra. */
  puerta: Promise<void> | null = null

  constructor(private readonly porDefecto = 3) {}

  async disponible() {
    return !this.sinServicio
  }

  async subirEscaneo(documentoId: Id, archivos: readonly File[], senal?: AbortSignal): Promise<EscaneoSubido> {
    if (this.sinServicio) throw new ErrorLimpieza('servicio_no_disponible', 'El servicio de limpieza no está activo.')
    if (senal?.aborted) throw new ErrorLimpieza('cancelado', 'Se canceló.')
    this.subidas.push(documentoId)
    const total = this.paginas.get(documentoId) ?? this.porDefecto
    return { escaneo: 1, nombreArchivo: archivos[0]?.name ?? 'x.pdf', tipo: 'pdf', hashArchivo: hash(`archivo-${documentoId}`), totalPaginas: total }
  }

  async limpiarPagina(documentoId: Id, indice: number, senal?: AbortSignal): Promise<PaginaLimpiada> {
    if (this.puerta) await this.puerta
    if (senal?.aborted) throw new ErrorLimpieza('cancelado', 'Se canceló.')
    if (this.sinServicio) throw new ErrorLimpieza('servicio_no_disponible', 'El servicio de limpieza no está activo.')
    const clave = `${documentoId}:${indice}`
    this.limpiadas.push(clave)
    if (this.fallan.has(clave)) throw new ErrorLimpieza('archivo_ilegible', `La página ${indice} está dañada.`)
    const dudosa = this.dudosas.has(clave)
    return {
      indice,
      hashOriginal: hash(`o-${clave}`),
      hashLimpia: hash(`l-${clave}`),
      hashCorregida: null,
      limpia: true,
      corregida: false,
      confianza: dudosa ? 0.4 : 0.97,
      dudosa,
      razones: dudosa ? ['El ángulo que se corrigió es grande (13°): conviene revisar que el texto haya quedado derecho.'] : [],
      metricas: {},
      correcciones: [],
    }
  }

  async corregir(documentoId: Id, indice: number, operacion: OperacionCorreccion): Promise<PaginaLimpiada> {
    this.correcciones.push({ indice, operacion })
    return { ...(await this.limpiarPagina(documentoId, indice)), corregida: true, hashCorregida: hash(`c-${documentoId}:${indice}`) }
  }

  async reemplazarPagina(documentoId: Id, indice: number): Promise<PaginaLimpiada> {
    return this.limpiarPagina(documentoId, indice)
  }

  async restaurarPaginaAnterior(documentoId: Id, indice: number): Promise<PaginaLimpiada> {
    return this.limpiarPagina(documentoId, indice)
  }

  async insertarPagina(documentoId: Id, posicion: number, _archivo: File): Promise<PaginaInsertada> {
    const indice = (this.paginas.get(documentoId) ?? this.porDefecto) + 1
    const limpia = await this.limpiarPagina(documentoId, indice)
    return { ...limpia, indiceNuevo: indice, posicionSolicitada: posicion }
  }

  urlImagen(documentoId: Id, indice: number, version: string) {
    return `http://servicio/paginas/${documentoId}/${indice}/${version}`
  }
}

// Documentos de los datos de ejemplo, todos «por digitalizar» salvo el que se indica.
const POR_DIGITALIZAR = ['d-0004', 'd-0005', 'd-0006', 'd-0007', 'd-0008', 'd-0009']
const OBSERVADO_IMAGEN = 'd-0032'

let servicios: ReturnType<typeof serviciosDePrueba>
let limpieza: LimpiezaFalsa
let cola: ColaLimpieza

beforeEach(() => {
  servicios = serviciosDePrueba(clonar())
  limpieza = new LimpiezaFalsa()
  cola = new ColaLimpieza({ limpieza, digitalizacion: servicios.digitalizacion, paginas: servicios.paginas })
})

const archivo = (nombre = 'x.pdf') => new File(['contenido'], nombre, { type: 'application/pdf' })
const documento = (id: Id) => servicios.documentos.obtener(id)
const paginasDe = (id: Id) => listarTodo(servicios.paginas, { filtros: { documentoId: id } })
const eventosDe = async (id: Id) =>
  (await listarTodo(servicios.historial, { filtros: { entidad: 'documento', entidadId: id } })).sort((a, b) => a.id.localeCompare(b.id))

async function limpiar(id: Id, actor = RUBEN) {
  cola.encolarEscaneo(id, [archivo()], actor)
  await cola.alTerminar()
  return documento(id)
}

// ---------------------------------------------------------------- limpieza completa y cambio de estado automático

describe('la cola limpia un documento y lo pasa sola a Calidad', () => {
  it('limpia todas sus páginas y el documento queda «limpio» y en Calidad, sin aprobación manual', async () => {
    expect((await documento('d-0004')).estado).toBe('por_digitalizar')
    const doc = await limpiar('d-0004')
    expect(doc.limpieza).toBe('limpio')
    expect(doc.estado).toBe('en_calidad')
    expect(limpieza.limpiadas).toEqual(['d-0004:1', 'd-0004:2', 'd-0004:3'])
    const paginas = await paginasDe('d-0004')
    expect(paginas.map((p) => [p.numero, p.estadoLimpieza])).toEqual([[1, 'limpia'], [2, 'limpia'], [3, 'limpia']])
    expect(paginas[0]?.hashOriginal).toHaveLength(64)
    expect(paginas[0]?.hashLimpia).toHaveLength(64)
  })

  it('deja en el historial quién y cuándo: subió, terminó y pasó a Calidad', async () => {
    await limpiar('d-0004')
    const eventos = await eventosDe('d-0004')
    const acciones = eventos.map((e) => e.accion)
    expect(acciones).toEqual(
      expect.arrayContaining(['Subió el escaneo y empezó la limpieza automática', 'Terminó la limpieza automática', 'Pasó a Calidad automáticamente']),
    )
    const pase = eventos.find((e) => e.accion === 'Pasó a Calidad automáticamente')
    expect(pase).toMatchObject({ usuarioId: 'u-ruben', valorAnterior: 'en_digitalizacion', valorNuevo: 'en_calidad' })
    expect(pase?.fecha).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/)
  })

  it('una página dudosa deja el documento «limpio con avisos», que igual sigue a Calidad', async () => {
    limpieza.dudosas.add('d-0005:2')
    const doc = await limpiar('d-0005')
    expect(doc.limpieza).toBe('limpio_con_avisos')
    expect(doc.estado).toBe('en_calidad')
    const dudosa = (await paginasDe('d-0005')).find((p) => p.numero === 2)
    expect(dudosa).toMatchObject({ estadoLimpieza: 'dudosa', confianza: 0.4 })
    expect(dudosa?.motivoDuda).toContain('ángulo')
    const fin = (await eventosDe('d-0005')).find((e) => e.accion === 'Terminó la limpieza automática')
    expect(fin?.valorNuevo).toBe('Limpio con avisos')
    expect(fin?.detalle).toContain('Páginas dudosas: 2')
  })

  it('un documento de más de 100 páginas se limpia entero: no se parte', async () => {
    limpieza.paginas.set('d-0006', 130)
    const doc = await limpiar('d-0006')
    expect(doc.limpieza).toBe('limpio')
    expect(limpieza.subidas).toEqual(['d-0006'])
    const paginas = await paginasDe('d-0006')
    expect(paginas).toHaveLength(130)
    expect(paginas.map((p) => p.numero)).toEqual(Array.from({ length: 130 }, (_, i) => i + 1))
    expect(new Set(paginas.map((p) => p.documentoId))).toEqual(new Set(['d-0006']))
    expect((await servicios.escaneos.listar({ filtros: { documentoId: 'd-0006' } })).elementos).toHaveLength(1)
  })

  it('registra el escaneo con su hash, quién lo subió y cuántas páginas tiene', async () => {
    await limpiar('d-0004')
    const [escaneo] = (await servicios.escaneos.listar({ filtros: { documentoId: 'd-0004' } })).elementos
    expect(escaneo).toMatchObject({ documentoId: 'd-0004', totalPaginas: 3, subidoPorId: 'u-ruben', tipo: 'pdf' })
    expect(escaneo?.hashArchivo).toHaveLength(64)
  })

  it('un documento que Calidad devolvió por la imagen se vuelve a escanear y limpiar, y vuelve a Calidad', async () => {
    expect((await documento(OBSERVADO_IMAGEN)).estado).toBe('observado_imagen')
    const doc = await limpiar(OBSERVADO_IMAGEN)
    expect(doc.estado).toBe('en_calidad')
    expect(doc.limpieza).toBe('limpio')
  })
})

// ---------------------------------------------------------------- progreso y paralelismo

describe('progreso y paralelismo', () => {
  it('procesa como máximo dos documentos a la vez y termina con todos', async () => {
    const ids = POR_DIGITALIZAR.slice(0, 5)
    let abrir!: () => void
    limpieza.puerta = new Promise<void>((resolver) => (abrir = resolver))
    let maximo = 0
    cola.suscribir(() => {
      const activos = cola.obtenerInstantanea().filter((p) => p.fase !== 'esperando').length
      maximo = Math.max(maximo, activos)
    })
    for (const id of ids) cola.encolarEscaneo(id, [archivo()], RUBEN)
    await new Promise((r) => setTimeout(r, 50))
    expect(cola.obtenerInstantanea().filter((p) => p.fase === 'esperando')).toHaveLength(3)
    abrir()
    await cola.alTerminar()
    expect(MAXIMO_EN_PARALELO).toBe(2)
    expect(maximo).toBeLessThanOrEqual(2)
    expect(maximo).toBe(2)
    for (const id of ids) expect((await documento(id)).estado).toBe('en_calidad')
  })

  it('informa el avance página a página y se vacía al terminar', async () => {
    limpieza.paginas.set('d-0004', 4)
    const vistos: ProgresoDeDocumento[] = []
    cola.suscribir(() => {
      const p = cola.progreso('d-0004')
      if (p) vistos.push(p)
    })
    await limpiar('d-0004')
    expect(vistos.some((p) => p.fase === 'subiendo')).toBe(true)
    expect(vistos.filter((p) => p.fase === 'limpiando').map((p) => p.hechas)).toEqual(expect.arrayContaining([0, 1, 2, 3]))
    expect(Math.max(...vistos.map((p) => p.total))).toBe(4)
    expect(cola.progreso('d-0004')).toBeUndefined()
    expect(cola.obtenerInstantanea()).toEqual([])
  })

  it('pedir dos veces el mismo documento no lo sube dos veces', async () => {
    cola.encolarEscaneo('d-0004', [archivo()], RUBEN)
    cola.encolarEscaneo('d-0004', [archivo()], RUBEN)
    await cola.alTerminar()
    expect(limpieza.subidas).toEqual(['d-0004'])
  })
})

// ---------------------------------------------------------------- cancelar y reintentar

describe('cancelar y reintentar', () => {
  it('cancelar a mitad de la limpieza deja el documento «con error: cancelada» y conserva lo ya limpio', async () => {
    limpieza.paginas.set('d-0004', 6)
    let abrir!: () => void
    limpieza.puerta = new Promise<void>((resolver) => (abrir = resolver))
    cola.encolarEscaneo('d-0004', [archivo()], RUBEN)
    await new Promise((r) => setTimeout(r, 30))
    cola.cancelar('d-0004')
    abrir()
    await cola.alTerminar()
    const doc = await documento('d-0004')
    expect(doc.limpieza).toBe('con_error')
    expect(doc.motivoLimpieza).toMatch(/Cancelada por Rubén/)
    expect(doc.estado).toBe('en_digitalizacion')
    const eventos = await eventosDe('d-0004')
    expect(eventos.map((e) => e.accion)).toContain('Canceló la limpieza')
  })

  it('cancelar un documento que todavía espera no guarda nada', async () => {
    let abrir!: () => void
    limpieza.puerta = new Promise<void>((resolver) => (abrir = resolver))
    for (const id of ['d-0004', 'd-0005', 'd-0006']) cola.encolarEscaneo(id, [archivo()], RUBEN)
    await new Promise((r) => setTimeout(r, 30))
    cola.cancelar('d-0006')
    abrir()
    await cola.alTerminar()
    expect((await documento('d-0006')).estado).toBe('por_digitalizar')
    expect((await documento('d-0006')).limpieza ?? null).toBeNull()
    expect(limpieza.subidas).not.toContain('d-0006')
  })

  it('una página dañada no detiene las demás: el documento queda con error y se puede reintentar', async () => {
    limpieza.fallan.add('d-0004:2')
    const doc = await limpiar('d-0004')
    expect(doc.limpieza).toBe('con_error')
    expect(doc.estado).toBe('en_digitalizacion')
    expect(doc.motivoLimpieza).toContain('página 2 está dañada')
    expect(limpieza.limpiadas).toEqual(['d-0004:1', 'd-0004:2', 'd-0004:3'])
    expect((await paginasDe('d-0004')).map((p) => p.estadoLimpieza)).toEqual(['limpia', 'error', 'limpia'])

    limpieza.fallan.clear()
    limpieza.limpiadas = []
    cola.encolarReintento('d-0004', RUBEN)
    await cola.alTerminar()
    expect(limpieza.limpiadas).toEqual(['d-0004:2']) // solo la que había fallado
    expect(limpieza.subidas).toEqual(['d-0004']) // el escaneo no se sube otra vez
    const final = await documento('d-0004')
    expect(final.limpieza).toBe('limpio')
    expect(final.estado).toBe('en_calidad')
    expect((await eventosDe('d-0004')).map((e) => e.accion)).toContain('Reintentó la limpieza')
  })

  it('si el servicio se cae a mitad, se detiene, avisa con claridad y el reintento sigue donde quedó', async () => {
    limpieza.paginas.set('d-0004', 4)
    let llamadas = 0
    const original = limpieza.limpiarPagina.bind(limpieza)
    limpieza.limpiarPagina = async (d, i, s) => {
      llamadas += 1
      if (llamadas === 3) limpieza.sinServicio = true
      return original(d, i, s)
    }
    const doc = await limpiar('d-0004')
    expect(doc.limpieza).toBe('con_error')
    expect(doc.motivoLimpieza).toContain('servicio de limpieza no está activo')
    expect((await paginasDe('d-0004')).map((p) => p.estadoLimpieza)).toEqual(['limpia', 'limpia', 'error', 'pendiente'])

    limpieza.sinServicio = false
    limpieza.limpiarPagina = original
    limpieza.limpiadas = []
    cola.encolarReintento('d-0004', RUBEN)
    await cola.alTerminar()
    expect(limpieza.limpiadas).toEqual(['d-0004:3', 'd-0004:4'])
    expect((await documento('d-0004')).estado).toBe('en_calidad')
  })

  it('si el servicio no responde al subir, el documento sigue «por digitalizar» y se explica por qué', async () => {
    limpieza.sinServicio = true
    cola.encolarEscaneo('d-0004', [archivo()], RUBEN)
    await cola.alTerminar()
    const doc = await documento('d-0004')
    expect(doc.estado).toBe('por_digitalizar')
    expect(doc.limpieza ?? null).toBeNull()
    expect(cola.fallo('d-0004')).toContain('servicio de limpieza no está activo')
    cola.olvidarFallo('d-0004')
    expect(cola.fallo('d-0004')).toBeUndefined()
  })
})

// ---------------------------------------------------------------- permisos

describe('permisos', () => {
  it('Producción y Archivo Central no pueden subir escaneos: el documento no cambia', async () => {
    for (const actor of [MARCO, LUCIA]) {
      await expect(
        servicios.digitalizacion.iniciarLimpieza('d-0004', { numero: 1, nombreArchivo: 'x.pdf', tipo: 'pdf', hashArchivo: hash('x'), totalPaginas: 2 }, actor),
      ).rejects.toThrow(/Solo Digitalización/)
    }
    expect((await documento('d-0004')).estado).toBe('por_digitalizar')
    expect(await paginasDe('d-0004')).toHaveLength(0)
  })

  it('un trabajo de la cola con un rol sin permiso falla con ese mensaje y no cambia nada', async () => {
    cola.encolarEscaneo('d-0004', [archivo()], MARCO)
    await cola.alTerminar()
    expect(cola.fallo('d-0004')).toMatch(/Solo Digitalización/)
    expect((await documento('d-0004')).estado).toBe('por_digitalizar')
  })

  it('nadie más que Digitalización corrige páginas', async () => {
    await limpiar('d-0004')
    for (const actor of [MARCO, LUCIA]) {
      await expect(servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'x', hashCorregida: null }, actor)).rejects.toThrow(
        /Solo Digitalización/,
      )
      await expect(servicios.digitalizacion.eliminarPagina('d-0004', 'd-0004-p001', actor)).rejects.toThrow(/Solo Digitalización/)
    }
  })

  it('no se sube un escaneo a un documento que ya está en Calidad', async () => {
    await limpiar('d-0004')
    await expect(
      servicios.digitalizacion.iniciarLimpieza('d-0004', { numero: 2, nombreArchivo: 'x.pdf', tipo: 'pdf', hashArchivo: hash('y'), totalPaginas: 1 }, RUBEN),
    ).rejects.toThrow(/pasó a Calidad/)
  })
})

// ---------------------------------------------------------------- corrección manual

describe('corrección a mano', () => {
  beforeEach(async () => {
    limpieza.paginas.set('d-0004', 4)
    limpieza.dudosas.add('d-0004:3')
    await limpiar('d-0004')
  })

  it('corregir una página la marca «corregida», el documento «corregido a mano», y queda en el historial', async () => {
    const doc = await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 3, descripcion: 'Giró 90° a la derecha', hashCorregida: hash('c') }, RUBEN)
    expect(doc.limpieza).toBe('corregido_a_mano')
    expect(doc.estado).toBe('en_calidad') // sigue donde estaba: ya no pasa por Digitalización
    const pagina = (await paginasDe('d-0004')).find((p) => p.numero === 3)
    expect(pagina).toMatchObject({ estadoLimpieza: 'corregida', motivoDuda: null })
    expect(pagina?.hashCorregida).toHaveLength(64)
    const evento = (await eventosDe('d-0004')).find((e) => e.accion === 'Corrigió a mano la página 3')
    expect(evento).toMatchObject({ usuarioId: 'u-ruben', detalle: 'Giró 90° a la derecha', valorAnterior: 'Limpio con avisos', valorNuevo: 'Corregido a mano' })
  })

  it('deshacer una corrección queda en el historial con «Deshizo:»', async () => {
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Giró 90° a la izquierda', hashCorregida: hash('c1') }, RUBEN)
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Deshizo: giró 90° a la izquierda', hashCorregida: hash('l1') }, RUBEN)
    const eventos = await eventosDe('d-0004')
    expect(eventos.some((e) => e.detalle?.includes('Deshizo:'))).toBe(true)
    // La página vuelve a «corregida» tras el deshacer (hay corrección previa de girar registrada)
    const pagina = (await paginasDe('d-0004')).find((p) => p.numero === 1)
    expect(pagina?.hashCorregida).toHaveLength(64)
  })

  it('el hashOriginal de una página no cambia nunca, sin importar las correcciones ni los deshacer', async () => {
    const paginasAntes = await paginasDe('d-0004')
    const hashOriginal = paginasAntes.find((p) => p.numero === 1)?.hashOriginal
    expect(hashOriginal).toBeTruthy()

    // Aplicar tres correcciones
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Giró 90° a la izquierda', hashCorregida: hash('c1') }, RUBEN)
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Quitó una mancha', hashCorregida: hash('c2') }, RUBEN)
    // Deshacer todo
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Deshizo: quitó una mancha', hashCorregida: hash('c1') }, RUBEN)
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Deshizo: giró 90° a la izquierda', hashCorregida: hash('l1') }, RUBEN)
    // Volver al original
    await servicios.digitalizacion.registrarCorreccion('d-0004', { indice: 1, descripcion: 'Volvió al original, sin limpieza automática', hashCorregida: null }, RUBEN)

    const paginasDespues = await paginasDe('d-0004')
    expect(paginasDespues.find((p) => p.numero === 1)?.hashOriginal).toBe(hashOriginal)
  })

  it('eliminar una página la saca del documento, renumera, avisa si el conteo ya no coincide y se puede restaurar', async () => {
    await servicios.digitalizacion.eliminarPagina('d-0004', 'd-0004-p002', RUBEN)
    let paginas = await paginasDe('d-0004')
    expect(paginas.filter((p) => !p.eliminada).map((p) => [p.id, p.numero])).toEqual([['d-0004-p001', 1], ['d-0004-p003', 2], ['d-0004-p004', 3]])
    expect(paginas.find((p) => p.id === 'd-0004-p002')).toMatchObject({ eliminada: true, numero: 4 })
    expect((await documento('d-0004')).limpieza).toBe('corregido_a_mano')

    await servicios.digitalizacion.restaurarPagina('d-0004', 'd-0004-p002', RUBEN)
    paginas = await paginasDe('d-0004')
    expect(paginas.every((p) => !p.eliminada)).toBe(true)
    expect(paginas.map((p) => p.numero).sort()).toEqual([1, 2, 3, 4])
    expect((await eventosDe('d-0004')).map((e) => e.accion)).toEqual(expect.arrayContaining(['Eliminó la página 2', 'Restauró una página eliminada']))
  })

  it('no se puede eliminar la última página', async () => {
    limpieza.paginas.set('d-0005', 1)
    await limpiar('d-0005')
    await expect(servicios.digitalizacion.eliminarPagina('d-0005', 'd-0005-p001', RUBEN)).rejects.toThrow(/sin páginas/)
  })

  it('reordenar mueve una página y conserva todas, con números seguidos y su índice en el escaneo', async () => {
    await servicios.digitalizacion.moverPagina('d-0004', 'd-0004-p004', 1, RUBEN)
    const paginas = (await paginasDe('d-0004')).sort((a, b) => a.numero - b.numero)
    expect(paginas.map((p) => p.id)).toEqual(['d-0004-p004', 'd-0004-p001', 'd-0004-p002', 'd-0004-p003'])
    expect(paginas.map((p) => p.numero)).toEqual([1, 2, 3, 4])
    expect(paginas.map((p) => p.indice)).toEqual([4, 1, 2, 3])
    const evento = (await eventosDe('d-0004')).find((e) => e.accion === 'Reordenó las páginas')
    expect(evento?.detalle).toBe('Movió la página 4 a la posición 1.')
  })

  it('una posición fuera de rango o la misma se rechazan con un mensaje claro', async () => {
    await expect(servicios.digitalizacion.moverPagina('d-0004', 'd-0004-p001', 9, RUBEN)).rejects.toThrow(/entre 1 y 4/)
    await expect(servicios.digitalizacion.moverPagina('d-0004', 'd-0004-p001', 1, RUBEN)).rejects.toThrow(/ya está en esa posición/)
  })

  it('el conteo de páginas del escaneo se compara con el del registro', async () => {
    const paginas = await paginasDe('d-0004')
    const doc = await documento('d-0004')
    expect(paginas.filter((p) => !p.eliminada)).toHaveLength(4)
    expect(doc.cantidadPaginas).not.toBe(4) // el registro dice otra cosa: la pantalla avisa
  })
})

describe('corrección de un documento que Calidad devolvió por la imagen', () => {
  /** Un documento ya limpio, que Calidad devolvió con una observación de imagen. */
  function devueltoPorCalidad() {
    const datos = clonar()
    const doc = datos.documentos.find((d) => d.id === OBSERVADO_IMAGEN) as Documento
    Object.assign(doc, { estado: 'observado_imagen', limpieza: 'limpio' })
    datos.paginas = datos.paginas.filter((p) => p.documentoId !== OBSERVADO_IMAGEN)
    for (let i = 1; i <= 4; i++) {
      datos.paginas.push({ id: `${OBSERVADO_IMAGEN}-p00${i}`, documentoId: OBSERVADO_IMAGEN, numero: i, archivo: `x_${i}.png`, estadoLimpieza: 'limpia', motivoDuda: null, indice: i })
    }
    return serviciosDePrueba(datos)
  }

  it('al corregirlo a mano vuelve a digitalización y no avanza solo', async () => {
    const s = devueltoPorCalidad()
    const doc = await s.digitalizacion.registrarCorreccion(OBSERVADO_IMAGEN, { indice: 2, descripcion: 'Enderezó 1,5°', hashCorregida: hash('c') }, RUBEN)
    expect(doc).toMatchObject({ estado: 'en_digitalizacion', limpieza: 'corregido_a_mano' })
    const eventos = (await listarTodo(s.historial, { filtros: { entidad: 'documento', entidadId: OBSERVADO_IMAGEN } })).map((e) => e.accion)
    expect(eventos).toEqual(expect.arrayContaining(['Corrigió a mano la página 2', 'Volvió a digitalización']))
    expect((await s.documentos.obtener(OBSERVADO_IMAGEN)).estado).toBe('en_digitalizacion')
  })

  it('lo envía a Calidad la persona, y solo Digitalización puede', async () => {
    const s = devueltoPorCalidad()
    await s.digitalizacion.registrarCorreccion(OBSERVADO_IMAGEN, { indice: 1, descripcion: 'Giró 90°', hashCorregida: hash('c') }, RUBEN)
    await expect(s.digitalizacion.enviarACalidad(OBSERVADO_IMAGEN, MARCO)).rejects.toThrow(/Solo Digitalización/)
    const doc = await s.digitalizacion.enviarACalidad(OBSERVADO_IMAGEN, RUBEN)
    expect(doc.estado).toBe('en_calidad')
    const evento = (await listarTodo(s.historial, { filtros: { entidad: 'documento', entidadId: OBSERVADO_IMAGEN } })).find((e) => e.accion === 'Envió a Calidad')
    expect(evento).toMatchObject({ valorAnterior: 'en_digitalizacion', valorNuevo: 'en_calidad', usuarioId: 'u-ruben' })
  })

  it('no se puede enviar a Calidad algo que no espera ese envío', async () => {
    const s = devueltoPorCalidad()
    await expect(s.digitalizacion.enviarACalidad(OBSERVADO_IMAGEN, RUBEN)).rejects.toThrow(/no está esperando/)
  })
})

// ---------------------------------------------------------------- emparejar archivos con documentos

describe('emparejar archivos con documentos por código de barras', () => {
  const docs = () => listarTodo(servicios.documentos)
  const imagen = (nombre: string) => new File(['x'], nombre, { type: 'image/png' })

  it('reconoce el código de 9 dígitos en el nombre', () => {
    expect(codigoDelNombre('014230108.pdf')).toBe('014230108')
    expect(codigoDelNombre('escaneo_014230108_pag01.png')).toBe('014230108')
    expect(codigoDelNombre('0142301080.pdf')).toBeNull() // 10 dígitos
    expect(codigoDelNombre('sin_codigo.pdf')).toBeNull()
  })

  it('asigna cada PDF a su documento', async () => {
    const { aceptados, rechazados } = emparejarArchivos([archivo('014230104.pdf'), archivo('014230105.pdf')], await docs(), RUBEN)
    expect(aceptados.map((a) => a.documento.id)).toEqual(['d-0004', 'd-0005'])
    expect(rechazados).toEqual([])
  })

  it('junta las imágenes de un mismo documento, en el orden de su nombre', async () => {
    const { aceptados } = emparejarArchivos([imagen('014230104_10.png'), imagen('014230104_2.png'), imagen('014230104_1.png')], await docs(), RUBEN)
    expect(aceptados).toHaveLength(1)
    expect(aceptados[0]?.archivos.map((a) => a.name)).toEqual(['014230104_1.png', '014230104_2.png', '014230104_10.png'])
  })

  it('rechaza con el motivo lo que no se puede asignar y no toca nada más', async () => {
    const { aceptados, rechazados } = emparejarArchivos(
      [archivo('014230104.pdf'), archivo('sin_codigo.pdf'), archivo('999999999.pdf'), new File(['x'], 'nota.txt', { type: 'text/plain' }), archivo('014230101.pdf')],
      await docs(),
      RUBEN,
    )
    expect(aceptados.map((a) => a.documento.codigoBarras)).toEqual(['014230104'])
    const motivos = Object.fromEntries(rechazados.map((r) => [r.nombre, r.motivo]))
    expect(motivos['sin_codigo.pdf']).toMatch(/código de barras/)
    expect(motivos['999999999.pdf']).toMatch(/No hay un documento con el código 999999999/)
    expect(motivos['nota.txt']).toMatch(/No es un PDF ni una imagen/)
    expect(motivos['014230101.pdf']).toMatch(/pasó a Calidad|ya tiene/) // un documento que no es de esta etapa
  })

  it('un PDF junto con imágenes del mismo documento es ambiguo: se rechaza', async () => {
    const { aceptados, rechazados } = emparejarArchivos([archivo('014230104.pdf'), imagen('014230104_1.png')], await docs(), RUBEN)
    expect(aceptados).toEqual([])
    expect(rechazados).toHaveLength(2)
  })

  it('con un rol sin permiso, todo se rechaza con el motivo', async () => {
    const { aceptados, rechazados } = emparejarArchivos([archivo('014230104.pdf')], await docs(), MARCO)
    expect(aceptados).toEqual([])
    expect(rechazados[0]?.motivo).toMatch(/Solo Digitalización/)
  })
})
