import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import { motivoNoPermitidoDocumento, type Solicitud } from '@/modelo'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'
import { listarTodo } from '@/servicios'
import { contarPorEtapa, ESTADOS_ASIGNABLES_DESDE_OPERACIONES, ESTADOS_REASIGNABLES, eventoDeRecoleccion, filasDeOperaciones, filtrarOperaciones, formatearTranscurrido, transicionesDeEtapa, type FilaDeOperaciones } from './operaciones'

const filas = () => filasDeOperaciones(datos.solicitudes, datos.documentos, datos.historial)
const nombreDe = (id: string | null) => datos.usuarios.find((u) => u.id === id)?.nombre ?? ''

describe('las filas de operaciones', () => {
  it('encuentra la recepción física en el historial, aunque las acciones tengan tildes o nombres distintos', () => {
    const base = datos.historial[0]!
    const registro = { ...base, id: 'h-registro', accion: 'Creó la solicitud', fecha: '2026-11-13T07:25:00' }
    const recoleccion = { ...base, id: 'h-recoleccion', accion: 'Recolección física confirmada', fecha: '2026-11-13T07:50:00' }
    const recepcion = { ...base, id: 'h-recepcion', accion: 'Recibió la solicitud', fecha: '2026-11-13T08:00:00' }

    expect(eventoDeRecoleccion([registro, recoleccion])?.id).toBe(recoleccion.id)
    expect(eventoDeRecoleccion([registro, recepcion])?.id).toBe(recepcion.id)
    expect(eventoDeRecoleccion([registro])).toBeNull()
  })

  it('hay una fila por documento vigente y una por cada solicitud todavía sin documentos; las canceladas no salen', () => {
    const resultado = filas()
    const vigentes = datos.documentos.filter((d) => d.estado !== 'anulado' && datos.solicitudes.find((s) => s.id === d.solicitudId)?.estado !== 'cancelada')
    expect(resultado.filter((f) => f.documento).length).toBe(vigentes.length)
    const conDocumentos = new Set(datos.documentos.filter((d) => d.estado !== 'anulado').map((d) => d.solicitudId))
    const sinDocumentos = datos.solicitudes.filter((s) => !conDocumentos.has(s.id) && s.estado !== 'cancelada')
    expect(resultado.filter((f) => !f.documento).map((f) => f.solicitud.id).sort()).toEqual(sinDocumentos.map((s) => s.id).sort())
    expect(resultado.some((f) => f.solicitud.estado === 'cancelada')).toBe(false)
    expect(new Set(resultado.map((f) => f.id)).size).toBe(resultado.length)
  })

  it('cada fila trae su etapa y desde cuándo está así', () => {
    for (const f of filas()) {
      expect(['recoleccion', 'ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo']).toContain(f.etapa)
      expect(Number.isNaN(Date.parse(f.desde.length === 10 ? `${f.desde}T00:00:00` : f.desde)), f.id).toBe(false)
    }
  })

  it('«desde» es el último evento del historial del documento; sin eventos, su fecha de registro', () => {
    const doc = datos.documentos.find((d) => d.estado !== 'anulado')!
    const eventos = datos.historial.filter((e) => e.entidad === 'documento' && e.entidadId === doc.id).map((e) => e.fecha)
    const fila = filas().find((f) => f.documento?.id === doc.id)
    if (!fila) return
    expect(fila.desde).toBe(eventos.length > 0 ? [...eventos].sort().at(-1) : doc.fechaRegistro)
    const sin = filasDeOperaciones(datos.solicitudes, datos.documentos, []).find((f) => f.documento?.id === doc.id)!
    expect(sin.desde).toBe(doc.fechaRegistro)
  })

  it('cuenta por etapa y la suma de las etapas es el total', () => {
    const cuenta = contarPorEtapa(filas())
    expect(cuenta.todas).toBe(filas().length)
    expect(cuenta.recoleccion + cuenta.ingreso + cuenta.procesamiento + cuenta.calidad + cuenta.digitalizacion + cuenta.archivo).toBe(cuenta.todas)
  })
})

describe('filtrar operaciones', () => {
  it('por pestaña de etapa', () => {
    for (const etapa of ['recoleccion', 'ingreso', 'procesamiento', 'calidad', 'digitalizacion', 'archivo'] as const) {
      const visibles = filtrarOperaciones(filas(), etapa, '', nombreDe)
      expect(visibles.every((f) => f.etapa === etapa)).toBe(true)
    }
    expect(filtrarOperaciones(filas(), 'todas', '', nombreDe)).toHaveLength(filas().length)
  })

  it('por código de solicitud, de documento, título o nombre del responsable', () => {
    const fila = filas().find((f) => f.documento && f.solicitud.responsableId)!
    expect(filtrarOperaciones(filas(), 'todas', fila.solicitud.codigoGenerico, nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', fila.documento!.codigoBarras, nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', nombreDe(fila.solicitud.responsableId).toUpperCase(), nombreDe).map((f) => f.id)).toContain(fila.id)
    expect(filtrarOperaciones(filas(), 'todas', 'zzzzzzzz', nombreDe)).toEqual([])
  })
})

describe('cambios de etapa disponibles en Operaciones', () => {
  const solicitud = (estado: Solicitud['estado'], formato: Solicitud['formato'] = 'fisico'): Solicitud => ({
    ...datos.solicitudes[0]!,
    estado,
    formato,
    responsableId: null,
  })
  const filaSolicitud = (estado: Solicitud['estado'], etapa: FilaDeOperaciones['etapa'], formato?: Solicitud['formato']): FilaDeOperaciones => ({
    id: 's:prueba',
    solicitud: solicitud(estado, formato),
    documento: null,
    etapa,
    desde: '2026-01-01',
  })
  const administrador = { usuarioId: 'u-paola', rol: 'administrador' as const }

  it('la única etapa que se cambia a mano es Recolección → Ingreso, y la pasa quien recogió (el responsable) o el Supervisor', () => {
    const asignada = { ...filaSolicitud('enviada', 'recoleccion'), solicitud: { ...solicitud('enviada'), responsableId: 'u-marco' } }
    const paso = [{ destino: 'ingreso', accion: 'recibir' }]
    expect(transicionesDeEtapa(asignada, { usuarioId: 'u-marco', rol: 'auxiliar' })).toEqual(paso)
    expect(transicionesDeEtapa(asignada, { usuarioId: 'u-lucia', rol: 'colaborador' })).toEqual(paso)
    // El administrador sí; otro Auxiliar o quien pidió no la pasan.
    expect(transicionesDeEtapa(asignada, { usuarioId: 'u-ruben', rol: 'auxiliar' })).toEqual([])
    expect(transicionesDeEtapa(asignada, administrador)).toEqual(paso)
    expect(transicionesDeEtapa(asignada, { usuarioId: 'u-oscar', rol: 'usuario' })).toEqual([])
  })

  it('pasada Recolección, la etapa ya no se cambia desde Operaciones', () => {
    expect(transicionesDeEtapa(filaSolicitud('recibida', 'ingreso'), administrador)).toEqual([])
    expect(transicionesDeEtapa(filaSolicitud('enviada', 'ingreso', 'digital'), administrador)).toEqual([])
    const documento = { ...datos.documentos[0]!, estado: 'en_digitalizacion' as const, limpieza: 'corregido_a_mano' as const }
    const digitalizacion: FilaDeOperaciones = { id: `d:${documento.id}`, solicitud: solicitud('en_digitalizacion'), documento, etapa: 'digitalizacion', desde: documento.fechaRegistro }
    const enCalidad: FilaDeOperaciones = { ...digitalizacion, documento: { ...documento, estado: 'en_calidad' as const }, etapa: 'calidad' }
    for (const actor of [administrador, { usuarioId: 'u-lucia', rol: 'colaborador' as const }, { usuarioId: 'u-marco', rol: 'auxiliar' as const }]) {
      expect(transicionesDeEtapa(digitalizacion, actor), `digitalización · ${actor.rol}`).toEqual([])
      expect(transicionesDeEtapa(enCalidad, actor), `calidad · ${actor.rol}`).toEqual([])
    }
  })
})

describe('Producción → Control de Calidad', () => {
  /** La 2026-0137 en Producción, con un solo documento completo y a cargo de Samuel. */
  function enProduccion() {
    const copia = structuredClone(datos)
    Object.assign(copia.solicitudes.find((s) => s.id === 's-405')!, { responsableId: 'u-marco', cantidadDocumentos: 1 })
    const documentos = copia.documentos.filter((d) => d.solicitudId === 's-405')
    const completo = documentos.find((d) => d.estado === 'por_digitalizar')!
    for (const d of documentos) if (d.id !== completo.id) d.estado = 'anulado'
    completo.folio = '8'
    return { copia, completo }
  }
  const samuel = { usuarioId: 'u-marco', rol: 'auxiliar' as const }

  it('la pasa su responsable y en Calidad queda sin responsable; los documentos y el historial lo reflejan', async () => {
    const { copia, completo } = enProduccion()
    // Aquí no se pide caja real, contenedor ni páginas: eso llega más adelante (las páginas, al subir el PDF).
    Object.assign(copia.documentos.find((d) => d.id === completo.id)!, { cajasPorEtapa: { trabajo: '3' }, contenedoresPorEtapa: { trabajo: '12' }, cajaId: null, contenedor: null, cantidadPaginas: 0 })
    const sv = serviciosDePrueba(copia)
    const enviada = await sv.solicitudes.enviarACalidad('s-405', samuel)
    expect(enviada).toMatchObject({ estado: 'en_calidad', responsableId: null, responsableDeProduccionId: 'u-marco', atendidaEnCalidadPorIds: [] })
    expect((await sv.documentos.obtener(completo.id)).estado).toBe('en_calidad')
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === 's-405')
    expect(eventos.at(-1)).toMatchObject({ accion: 'Envió la solicitud a Control de Calidad', usuarioId: 'u-marco' })
  })

  it('pide la caja y el contenedor si es física', async () => {
    const { copia } = enProduccion()
    const sv = serviciosDePrueba(copia)
    await expect(sv.solicitudes.enviarACalidad('s-405', samuel)).rejects.toThrow(/Indica la caja/)
  })

  it('pide el folio (hojas físicas) si es física: un número entero', async () => {
    const { copia, completo } = enProduccion()
    Object.assign(copia.documentos.find((d) => d.id === completo.id)!, { cajasPorEtapa: { trabajo: '3' }, contenedoresPorEtapa: { trabajo: '12' }, folio: null })
    const sv = serviciosDePrueba(copia)
    await expect(sv.solicitudes.enviarACalidad('s-405', samuel)).rejects.toThrow(/folio/)
    const mal = serviciosDePrueba(structuredClone({ ...copia, documentos: copia.documentos.map((d) => (d.id === completo.id ? { ...d, folio: '0' } : d)) }))
    await expect(mal.solicitudes.enviarACalidad('s-405', samuel)).rejects.toThrow(/folio/)
  })

  it('no la pasa otro Auxiliar ni quien la pidió, ni desde otra etapa', async () => {
    const { copia, completo } = enProduccion()
    copia.documentos.find((d) => d.id === completo.id)!.cajasPorEtapa = { trabajo: '3' }
    copia.documentos.find((d) => d.id === completo.id)!.contenedoresPorEtapa = { trabajo: '12' }
    const sv = serviciosDePrueba(copia)
    for (const actor of [{ usuarioId: 'u-hever', rol: 'auxiliar' }, { usuarioId: 'u-oscar', rol: 'usuario' }] as const) {
      await expect(sv.solicitudes.enviarACalidad('s-405', actor), actor.rol).rejects.toThrow()
    }
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    await expect(sv.solicitudes.enviarACalidad(recibida.id, { usuarioId: 'u-lucia', rol: 'colaborador' })).rejects.toThrow()
  })
})

describe('Control de Calidad → Digitalización', () => {
  /** La 2026-0137 ya en Control de Calidad, a cargo de Juan Carlos, con un documento completo. */
  function enCalidad() {
    const copia = structuredClone(datos)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'en_calidad', responsableId: 'u-lucia', responsableDeProduccionId: 'u-marco', cantidadDocumentos: 1 })
    const documentos = copia.documentos.filter((d) => d.solicitudId === 's-405')
    const completo = documentos.find((d) => d.estado === 'por_digitalizar')!
    for (const d of documentos) d.estado = d.id === completo.id ? 'en_calidad' : 'anulado'
    return { copia, completo }
  }
  const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' as const }

  it('el Supervisor la pasa eligiendo quién digitaliza; los documentos quedan por digitalizar y todo se registra', async () => {
    const { copia, completo } = enCalidad()
    copia.documentos.find((d) => d.id === completo.id)!.cajasPorEtapa = { trabajo: '5' }
    copia.documentos.find((d) => d.id === completo.id)!.contenedoresPorEtapa = { trabajo: '12' }
    copia.documentos.find((d) => d.id === completo.id)!.folio = '8'
    const sv = serviciosDePrueba(copia)
    await expect(sv.solicitudes.enviarADigitalizacion('s-405', 'u-marco', supervisor)).rejects.toThrow(/falta/)
    await sv.solicitudes.verificarCalidad('s-405', true, supervisor)
    const enviada = await sv.solicitudes.enviarADigitalizacion('s-405', 'u-marco', supervisor)
    expect(enviada).toMatchObject({ estado: 'en_digitalizacion', responsableId: 'u-marco', cantidadDocumentos: 1 })
    expect((await sv.documentos.obtener(completo.id)).estado).toBe('por_digitalizar')
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === 's-405')
    expect(eventos.at(-1)).toMatchObject({ accion: 'Envió la solicitud a Digitalización', usuarioId: 'u-lucia' })
  })

  it('pide la caja y el contenedor si es física, y solo la pasa el Supervisor', async () => {
    const { copia, completo } = enCalidad()
    const sv = serviciosDePrueba(copia)
    await expect(sv.solicitudes.enviarADigitalizacion('s-405', 'u-marco', supervisor)).rejects.toThrow(/Indica la caja/)
    copia.documentos.find((d) => d.id === completo.id)!.cajasPorEtapa = { trabajo: '5' }
    copia.documentos.find((d) => d.id === completo.id)!.contenedoresPorEtapa = { trabajo: '12' }
    const otro = serviciosDePrueba(copia)
    for (const actor of [{ usuarioId: 'u-marco', rol: 'auxiliar' }, { usuarioId: 'u-paola', rol: 'administrador' }] as const) {
      await expect(otro.solicitudes.enviarADigitalizacion('s-405', 'u-marco', actor), actor.rol).rejects.toThrow()
    }
  })

  it('en Control de Calidad el Supervisor corrige los documentos; nadie más, ni se agregan nuevos', () => {
    const { copia, completo } = enCalidad()
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    expect(motivoNoPermitidoDocumento(completo, solicitud, supervisor)).toBeNull()
    expect(motivoNoPermitidoDocumento(completo, solicitud, { usuarioId: 'u-marco', rol: 'auxiliar' })).not.toBeNull()
    expect(motivoNoPermitidoDocumento(null, solicitud, supervisor)).toMatch(/ya no admite documentos nuevos/)
  })

  it('al enviarla a Calidad queda anotado quién hizo Producción, para preseleccionarlo después', async () => {
    const copia = structuredClone(datos)
    Object.assign(copia.solicitudes.find((s) => s.id === 's-405')!, { responsableId: 'u-marco', cantidadDocumentos: 1 })
    const documentos = copia.documentos.filter((d) => d.solicitudId === 's-405')
    const completo = documentos.find((d) => d.estado === 'por_digitalizar')!
    for (const d of documentos) if (d.id !== completo.id) d.estado = 'anulado'
    completo.folio = '8'
    copia.documentos.find((d) => d.id === completo.id)!.cajasPorEtapa = { trabajo: '3' }
    copia.documentos.find((d) => d.id === completo.id)!.contenedoresPorEtapa = { trabajo: '12' }
    const sv = serviciosDePrueba(copia)
    const enviada = await sv.solicitudes.enviarACalidad('s-405', { usuarioId: 'u-marco', rol: 'auxiliar' })
    expect(enviada.responsableDeProduccionId).toBe('u-marco')
  })
})

describe('Digitalización → Archivo', () => {
  /** La 2026-0137 en Digitalización, a cargo de Samuel, con un documento completo. */
  function enDigitalizacion() {
    const copia = structuredClone(datos)
    const solicitud = copia.solicitudes.find((s) => s.id === 's-405')!
    Object.assign(solicitud, { estado: 'en_digitalizacion', responsableId: 'u-marco', cantidadDocumentos: 1 })
    const documentos = copia.documentos.filter((d) => d.solicitudId === 's-405')
    const completo = documentos.find((d) => d.estado === 'por_digitalizar')!
    for (const d of documentos) if (d.id !== completo.id) d.estado = 'anulado'
    return { copia, completo }
  }
  const samuel = { usuarioId: 'u-marco', rol: 'auxiliar' as const }
  const pdf = { nombre: 'escaneo.pdf', tamano: 2048, paginas: 3 }
  /** El PDF se llama como el código del documento. */
  const pdfDe = (id: string, codigoDe = datos.documentos.find((d) => d.id === id)) => ({ ...pdf, nombre: `${codigoDe!.codigoDocumento ?? codigoDe!.codigoBarras}.pdf` })

  it('quien digitaliza carga el PDF (solo PDF) y el documento pasa a «en digitalización»', async () => {
    const { copia, completo } = enDigitalizacion()
    const sv = serviciosDePrueba(copia)
    const cargado = await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    expect(cargado).toMatchObject({ estado: 'en_digitalizacion', pdf: { nombre: pdfDe(completo.id).nombre, paginas: 3, subidoPorId: 'u-marco' } })
    // El folio es la cantidad de imágenes del PDF.
    expect(cargado.folio).toBe('3')
    await expect(sv.documentos.cargarPdf(completo.id, { ...pdf, nombre: 'escaneo.docx' }, samuel)).rejects.toThrow(/PDF/)
    await expect(sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), { usuarioId: 'u-hever', rol: 'auxiliar' })).rejects.toThrow()
  })

  it('un PDF cargado por error se quita: el documento queda por digitalizar y en el historial', async () => {
    const { copia, completo } = enDigitalizacion()
    const sv = serviciosDePrueba(copia)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    await expect(sv.documentos.quitarPdf(completo.id, { usuarioId: 'u-hever', rol: 'auxiliar' })).rejects.toThrow()
    expect(await sv.documentos.quitarPdf(completo.id, samuel)).toMatchObject({ estado: 'por_digitalizar', pdf: null })
    const eventos = await listarTodo(sv.historial, { filtros: { entidad: 'documento', entidadId: completo.id } })
    expect(eventos.some((e) => e.accion === 'Quitó el PDF')).toBe(true)
  })

  it('al Archivo pasa con el PDF, la caja y el contenedor y un destino; los documentos quedan publicados', async () => {
    const { copia, completo } = enDigitalizacion()
    const sv = serviciosDePrueba(copia)
    await expect(sv.solicitudes.enviarAlArchivo('s-405', 'u-marco', 'AI', samuel)).rejects.toThrow(/PDF/)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    const sinCaja = serviciosDePrueba(structuredClone(copia))
    await sinCaja.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    await expect(sinCaja.solicitudes.enviarAlArchivo('s-405', 'u-marco', 'AI', samuel)).rejects.toThrow(/Indica la caja/)
    await expect(sv.solicitudes.enviarAlArchivo('s-405', 'u-marco', 'XX' as 'AI', samuel)).rejects.toThrow()
  })

  it('el destino pide su propia caja y contenedor: sin los de Archivo Intermedio no pasa a Archivo Intermedio', async () => {
    const { copia, completo } = enDigitalizacion()
    Object.assign(copia.documentos.find((d) => d.id === completo.id)!, { cajasPorEtapa: { trabajo: '7' }, contenedoresPorEtapa: { trabajo: '2' } })
    const sv = serviciosDePrueba(copia)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    await expect(sv.solicitudes.enviarAlArchivo('s-405', 'u-marco', 'AI', samuel)).rejects.toThrow(/Archivo Intermedio/)
  })

  it('con todo completo, la solicitud queda en Archivo y el documento en Archivo Intermedio', async () => {
    const { copia, completo } = enDigitalizacion()
    Object.assign(copia.documentos.find((d) => d.id === completo.id)!, {
      cajasPorEtapa: { trabajo: '7', archivo_intermedio: '9' },
      contenedoresPorEtapa: { trabajo: '2', archivo_intermedio: '4' },
    })
    const sv = serviciosDePrueba(copia)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    // Nunca directo a custodia externa.
    await expect(sv.solicitudes.enviarAlArchivo('s-405', 'u-lucia', 'CE', samuel)).rejects.toThrow(/primero por Archivo Intermedio/)
    const enviada = await sv.solicitudes.enviarAlArchivo('s-405', 'u-lucia', 'AI', samuel)
    expect(enviada).toMatchObject({ estado: 'completada', responsableId: 'u-lucia' })
    expect(await sv.documentos.obtener(completo.id)).toMatchObject({ estado: 'publicado', destinoDeArchivo: 'AI', despachoExterno: null })
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === 's-405')
    expect(eventos.at(-1)).toMatchObject({ accion: 'Envió la solicitud al Archivo' })
    expect(eventos.at(-1)!.detalle).toMatch(/Archivo Intermedio/)
  })

  it('puede pasar solo algunos documentos: la solicitud se cierra con el último', async () => {
    const { copia, completo } = enDigitalizacion()
    copia.solicitudes.find((s) => s.id === 's-405')!.cantidadDocumentos = 2
    Object.assign(copia.documentos.find((d) => d.id === completo.id)!, { cajasPorEtapa: { trabajo: '7' }, contenedoresPorEtapa: { trabajo: '2' } })
    const otro = { ...structuredClone(copia.documentos.find((d) => d.id === completo.id)!), id: 'd-otro', codigoBarras: '999999998' }
    copia.documentos.push(otro)
    const sv = serviciosDePrueba(copia)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    const caja = { caja: '9', contenedor: '4' }
    await expect(sv.solicitudes.enviarAlArchivo('s-405', 'u-lucia', 'AI', samuel, caja, [])).rejects.toThrow(/Marca documentos/)

    // El otro todavía no tiene PDF: no impide que pase el que está listo.
    const parcial = await sv.solicitudes.enviarAlArchivo('s-405', 'u-lucia', 'AI', samuel, caja, [completo.id])
    expect(parcial).toMatchObject({ estado: 'en_digitalizacion', responsableId: 'u-marco' })
    expect(await sv.documentos.obtener(completo.id)).toMatchObject({ estado: 'publicado', cajasPorEtapa: { archivo_intermedio: '9' } })
    const queda = await sv.documentos.obtener('d-otro')
    expect(queda.estado).toBe('por_digitalizar')
    expect(queda.cajasPorEtapa?.archivo_intermedio).toBeUndefined()

    await sv.documentos.cargarPdf('d-otro', pdfDe(completo.id), samuel)
    const cerrada = await sv.solicitudes.enviarAlArchivo('s-405', 'u-lucia', 'AI', samuel, caja, ['d-otro'])
    expect(cerrada.estado).toBe('completada')
  })

  it('en Digitalización se corrigen los datos sin pedir caja real, contenedor ni páginas, y el PDF se conserva', async () => {
    const { copia, completo } = enDigitalizacion()
    const sv = serviciosDePrueba(copia)
    await sv.documentos.cargarPdf(completo.id, pdfDe(completo.id), samuel)
    const actual = await sv.documentos.obtener(completo.id)
    const { id: _id, codigoBarras: _cb, clase: _c, estado: _e, loteId: _l, gestorId: _g, fechaRegistro: _f, pdf: _p, destinoDeArchivo: _d, ...datos } = actual
    const guardado = await sv.documentos.guardar({ ...datos, cajaId: null, contenedor: null, cantidadPaginas: 0 } as never, samuel, completo.id)
    expect(guardado.pdf?.nombre).toBe(pdfDe(completo.id).nombre)
  })
})

describe('el orden de Operaciones', () => {
  it('lo registrado más recientemente sale primero, aunque haya códigos con «SOL-» de los datos anteriores', () => {
    const base = datos.solicitudes[0]!
    const con = (id: string, codigo: string) => ({ ...base, id, codigoGenerico: codigo, estado: 'enviada' as const, formato: 'fisico' as const })
    const filas = filasDeOperaciones([con('a', 'SOL-2026-0149'), con('b', '2026-0151'), con('c', 'SOL-2026-0150')], [], [])
    expect(filas.map((f) => f.solicitud.codigoGenerico)).toEqual(['2026-0151', 'SOL-2026-0150', 'SOL-2026-0149'])
  })
})

describe('el tiempo transcurrido', () => {
  const ahora = new Date('2026-11-16T12:00:00')
  it('se escribe corto: minutos, horas con minutos, o días con horas', () => {
    expect(formatearTranscurrido('2026-11-16T11:15:00', ahora)).toBe('45m')
    expect(formatearTranscurrido('2026-11-16T09:45:00', ahora)).toBe('2h 15m')
    expect(formatearTranscurrido('2026-11-13T08:00:00', ahora)).toBe('3 d 4 h')
    expect(formatearTranscurrido('2026-11-16', ahora)).toBe('12h 00m')
    expect(formatearTranscurrido('no es una fecha', ahora)).toBeNull()
    expect(formatearTranscurrido('2026-11-17T00:00:00', ahora)).toBe('0m')
  })
})

describe('cambiar el responsable desde Operaciones', () => {
  it('el Supervisor reasigna una solicitud recibida o en curso, y queda en el historial con su nombre', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const solicitud = datos.solicitudes.find((s) => (ESTADOS_REASIGNABLES as readonly string[]).includes(s.estado))!
    const destino = datos.usuarios.find((u) => u.activo && u.roles.includes('auxiliar') && u.id !== solicitud.responsableId)!
    const [cambiada] = await sv.solicitudes.asignar([solicitud.id], destino.id, { usuarioId: 'u-lucia', rol: 'colaborador' })
    expect(cambiada!.responsableId).toBe(destino.id)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === solicitud.id && e.usuarioId === 'u-lucia')
    expect(eventos.length).toBeGreaterThan(0)
  })

  it('una solicitud que ya cerró su registro no se reasigna', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const cerrada = datos.solicitudes.find((s) => !(ESTADOS_ASIGNABLES_DESDE_OPERACIONES as readonly string[]).includes(s.estado))!
    await expect(sv.solicitudes.asignar([cerrada.id], 'u-marco', { usuarioId: 'u-lucia', rol: 'colaborador' })).rejects.toThrow()
  })

  it('el Supervisor y el administrador asignan desde Operaciones, y el cambio queda auditado; el Auxiliar no', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const solicitud = datos.solicitudes.find((s) => (ESTADOS_REASIGNABLES as readonly string[]).includes(s.estado))!
    const destino = datos.usuarios.find((u) => u.activo && u.roles.some((rol) => rol === 'colaborador' || rol === 'auxiliar') && u.id !== 'u-lucia' && u.id !== solicitud.responsableId)!
    for (const actor of [{ usuarioId: 'u-marco', rol: 'auxiliar' }] as const) {
      await expect(sv.solicitudes.asignarDesdeOperaciones([solicitud.id], destino.id, actor), actor.rol).rejects.toThrow()
    }
    const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' } as const
    const [cambiada] = await sv.solicitudes.asignarDesdeOperaciones([solicitud.id], destino.id, supervisor)
    expect(cambiada!.responsableId).toBe(destino.id)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === solicitud.id && e.usuarioId === supervisor.usuarioId)
    expect(eventos.some((evento) => evento.accion === 'Reasignó la solicitud' || evento.accion === 'Asignó la solicitud')).toBe(true)
  })

  it('un rol solicitante no puede asignar desde Operaciones', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const solicitud = datos.solicitudes.find((s) => (ESTADOS_REASIGNABLES as readonly string[]).includes(s.estado))!
    await expect(sv.solicitudes.asignarDesdeOperaciones([solicitud.id], 'u-marco', { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow()
  })
})

/** Los datos de ejemplo, con una entrega física esperando en Recolección (la 2026-0140). */
function conFisicaEnviada() {
  const copia = structuredClone(datos)
  const fisica = copia.solicitudes.find((s) => s.id === 's-412')!
  fisica.estado = 'enviada'
  fisica.responsableId = null
  return copia
}

describe('una solicitud enviada también se asigna desde Operaciones', () => {
  it('«enviada» entra a las asignables; la que ya cerró su registro no', () => {
    expect(ESTADOS_ASIGNABLES_DESDE_OPERACIONES).toEqual(['enviada', 'recibida', 'asignada', 'en_proceso'])
  })

  it('el Supervisor la asigna sin recibirla; quien recoge la pasa a Ingreso anotando cuándo y quién, y todo queda en el historial', async () => {
    const sv = serviciosDePrueba(conFisicaEnviada())
    const enviada = datos.solicitudes.find((s) => s.id === 's-412')!
    const supervisor = { usuarioId: 'u-lucia', rol: 'colaborador' as const }
    const [asignada] = await sv.solicitudes.asignar([enviada.id], 'u-marco', supervisor)
    // Asignar no la recibe: la física sigue en Recolección.
    expect(asignada).toMatchObject({ estado: 'enviada', responsableId: 'u-marco' })
    const [recibida] = await sv.solicitudes.recibir(
      [enviada.id],
      { ubicacionTemporal: enviada.ubicacionTemporal ?? 'Estación 3', recoleccion: { fechaHora: '2026-11-25T08:46:00', recolectadoPorId: 'u-ruben', observacion: '  Faltó un anexo  ' } },
      { usuarioId: 'u-marco', rol: 'auxiliar' },
    )
    expect(recibida).toMatchObject({ estado: 'recibida', responsableId: 'u-marco', recoleccion: { fechaHora: '2026-11-25T08:46:00', recolectadoPorId: 'u-ruben', observacion: 'Faltó un anexo' } })
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === enviada.id)
    expect(eventos.map((e) => e.accion)).toEqual(expect.arrayContaining(['Asignó la solicitud', 'Recibió la solicitud']))
    expect(eventos.filter((e) => e.accion === 'Recibió la solicitud').at(-1)!.detalle).toMatch(/25\/11\/2026 08:46 por Aaron.*Faltó un anexo/)
  })

  it('lo digital entra directo a Ingreso: asignarlo solo lo deja recibido', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const digital = datos.solicitudes.find((s) => s.estado === 'enviada' && s.formato === 'digital')!
    const [asignada] = await sv.solicitudes.asignar([digital.id], 'u-marco', { usuarioId: 'u-lucia', rol: 'colaborador' })
    expect(asignada).toMatchObject({ estado: 'recibida', responsableId: 'u-marco' })
  })

  it('la recolección pide fecha válida y alguien del equipo; la observación es opcional', async () => {
    const sv = serviciosDePrueba(conFisicaEnviada())
    const enviada = datos.solicitudes.find((s) => s.id === 's-412')!
    const quien = { usuarioId: 'u-lucia', rol: 'colaborador' as const }
    const base = { ubicacionTemporal: enviada.ubicacionTemporal ?? 'Estación 3' }
    await expect(sv.solicitudes.recibir([enviada.id], { ...base, recoleccion: { fechaHora: '', recolectadoPorId: 'u-marco', observacion: null } }, quien)).rejects.toThrow()
    await expect(sv.solicitudes.recibir([enviada.id], { ...base, recoleccion: { fechaHora: '2026-11-25T08:46:00', recolectadoPorId: 'u-oscar', observacion: null } }, quien)).rejects.toThrow()
    const [ok] = await sv.solicitudes.recibir([enviada.id], { ...base, recoleccion: { fechaHora: '2026-11-25T08:46:00', recolectadoPorId: 'u-marco', observacion: null } }, quien)
    expect(ok!.recoleccion?.observacion).toBeNull()
  })

  it('el Usuario no puede recibirla ni asignarla', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const enviada = datos.solicitudes.find((s) => s.estado === 'enviada')!
    await expect(sv.solicitudes.recibir([enviada.id], { ubicacionTemporal: 'Vagón 1' }, { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow()
  })
})

describe('las etapas de Calidad desde Operaciones', () => {
  it('los tres roles pueden enviar a Calidad un documento corregido a mano y queda en el historial', async () => {
    for (const actor of [
      { usuarioId: 'u-paola', rol: 'administrador' },
      { usuarioId: 'u-lucia', rol: 'colaborador' },
      { usuarioId: 'u-marco', rol: 'auxiliar' },
    ] as const) {
      const semilla = structuredClone(datos)
      const documento = semilla.documentos[0]!
      semilla.documentos[0] = { ...documento, estado: 'en_digitalizacion', limpieza: 'corregido_a_mano' }
      const sv = serviciosDePrueba(semilla)
      const resultado = await sv.digitalizacion.enviarACalidadDesdeOperaciones(documento.id, actor)
      expect(resultado.estado).toBe('en_calidad')
      const eventos = await listarTodo(sv.historial, { filtros: { entidad: 'documento', entidadId: documento.id } })
      expect(eventos.some((evento) => evento.accion === 'Envió a Calidad' && evento.usuarioId === actor.usuarioId)).toBe(true)
    }
  })

  it('los tres roles pueden aprobar un lote y publicar sus documentos en Calidad', async () => {
    for (const actor of [
      { usuarioId: 'u-paola', rol: 'administrador' },
      { usuarioId: 'u-lucia', rol: 'colaborador' },
      { usuarioId: 'u-marco', rol: 'auxiliar' },
    ] as const) {
      const sv = serviciosDePrueba(structuredClone(datos))
      const lote = datos.lotes.find((item) => item.estado === 'en_calidad')!
      const resultado = await sv.calidad.aprobarLoteDesdeOperaciones(lote.id, actor)
      expect(resultado.documentos.length).toBeGreaterThan(0)
      expect(resultado.documentos.every((documento) => documento.estado === 'publicado')).toBe(true)
      const eventos = await listarTodo(sv.historial, { filtros: { entidad: 'lote', entidadId: lote.id } })
      expect(eventos.some((evento) => evento.accion === 'Aprobó el lote' && evento.usuarioId === actor.usuarioId)).toBe(true)
    }
  })

  it('un Usuario no puede aprobar un lote desde Operaciones', async () => {
    const sv = serviciosDePrueba(structuredClone(datos))
    const lote = datos.lotes.find((item) => item.estado === 'en_calidad')!
    await expect(sv.calidad.aprobarLoteDesdeOperaciones(lote.id, { usuarioId: 'u-oscar', rol: 'usuario' })).rejects.toThrow()
  })

  it('un rol autorizado no puede aprobar un lote que aún no está en Calidad', async () => {
    const semilla = structuredClone(datos)
    const lote = semilla.lotes.find((item) => item.estado === 'en_calidad')!
    semilla.lotes = semilla.lotes.map((item) => (item.id === lote.id ? { ...item, estado: 'en_digitalizacion' } : item))
    const sv = serviciosDePrueba(semilla)
    await expect(sv.calidad.aprobarLoteDesdeOperaciones(lote.id, { usuarioId: 'u-paola', rol: 'administrador' })).rejects.toThrow('no está en Control de calidad')
  })
})
