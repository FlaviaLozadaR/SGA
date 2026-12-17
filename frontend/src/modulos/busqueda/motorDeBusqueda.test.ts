import { describe, expect, it } from 'vitest'
import { datos } from '@/datos'
import contenidos from '@/datos/contenidos.json'
import { buscar, delMismoContrato, fechaParaBuscar, fragmentoDe, palabrasBuscadas, relacionados, SIN_FILTROS, trozosResaltados, type DatosDelBuscador } from './motorDeBusqueda'

const base: DatosDelBuscador = { ...datos, contenidos }
const con = (cambio: Partial<typeof SIN_FILTROS>) => buscar({ ...SIN_FILTROS, ...cambio }, base)

describe('el buscador', () => {
  it('encuentra por lo que dice el documento, aunque no esté en el título', () => {
    const hallados = con({ texto: 'devolución de boleta de garantía' })
    expect(hallados.map((h) => h.documento.id)).toContain('d-0049')
    expect(hallados.find((h) => h.documento.id === 'd-0049')!.fragmento).toContain('boleta de garantía')
  })

  it('sin «contenido» solo busca en los datos del documento', () => {
    const texto = 'devolución de boleta de garantía'
    expect(buscar({ ...SIN_FILTROS, texto }, base, 'relevancia', { conContenido: false }).map((h) => h.documento.id)).not.toContain('d-0049')
    expect(buscar({ ...SIN_FILTROS, texto }, base).map((h) => h.documento.id)).toContain('d-0049')
  })

  it('no distingue tildes, mayúsculas ni plurales', () => {
    expect(palabrasBuscadas('Las INSPECCIONES de instalaciones')).toEqual(['inspeccion', 'instalacion'])
    expect(con({ texto: 'inspecciones de instalaciones' }).map((h) => h.documento.id)).toContain('d-0050')
  })

  it('los filtros se combinan y ninguno es obligatorio', () => {
    expect(con({}).length).toBe(datos.documentos.filter((d) => d.estado !== 'anulado').length)
    const delAnio = con({ anio: '2025' })
    expect(delAnio.length).toBeGreaterThan(0)
    for (const h of delAnio) expect((h.documento.fechaDocumento ?? h.documento.fechaRegistro).slice(0, 4)).toBe('2025')
    for (const h of con({ anio: '2025', texto: '4500131022' })) expect(h.documento.numeroPedido).toBe('4500131022')
    // El subtipo es uno de los tipos del Tipo documental elegido.
    const tipo = datos.tiposDocumentales.find((t) => t.subtipo && t.grupo && t.grupo !== t.subtipo && datos.documentos.some((d) => d.tipoDocumentalId === t.id && d.estado !== 'anulado'))!
    const delSubtipo = con({ tipo: tipo.grupo!, subtipo: tipo.id })
    expect(delSubtipo.length).toBeGreaterThan(0)
    for (const h of delSubtipo) expect(h.documento.tipoDocumentalId).toBe(tipo.id)
  })

  it('sin nada que coincida no devuelve nada', () => {
    expect(con({ texto: 'zzzzzz' })).toEqual([])
  })

  it('los relacionados son solo el principal y sus adjuntos; el contrato se cuenta aparte', () => {
    const principal = datos.documentos.find((d) => d.id === 'd-0041')!
    const adjunto = datos.documentos.find((d) => d.documentoPadreId === 'd-0041')!
    // El adjunto ve a su principal, y el principal ve a sus adjuntos; nadie se ve a sí mismo.
    expect(relacionados(adjunto, datos.documentos).map((d) => d.id)).toEqual(['d-0041'])
    expect(relacionados(principal, datos.documentos).map((d) => d.id)).toEqual([adjunto.id])
    // Un documento suelto no trae decenas de «relacionados» solo por compartir pedido o contrato.
    const suelto = datos.documentos.find((d) => !d.documentoPadreId && !datos.documentos.some((x) => x.documentoPadreId === d.id) && d.contratoMarco)!
    expect(relacionados(suelto, datos.documentos)).toEqual([])
    expect(delMismoContrato(suelto, datos.documentos)).toBe(datos.documentos.filter((d) => d.id !== suelto.id && d.estado !== 'anulado' && d.contratoMarco === suelto.contratoMarco).length)
  })

  it('busca por estado, fecha, origen, caja y responsable, sin filtros', () => {
    const todos = con({}).map((h) => h)
    const en = (texto: string) => con({ texto })
    // Estado: lo que se ve en la columna «Estado».
    const enCalidad = en('calidad')
    const deCalidad = todos.filter((h) => h.etapa === 'calidad')
    expect(deCalidad.length).toBeGreaterThan(0)
    // Salen todos los de esa etapa, y primero (el estado pesa más que una palabra suelta en otro dato).
    expect(enCalidad.slice(0, deCalidad.length).every((h) => h.etapa === 'calidad')).toBe(true)
    expect(enCalidad[0]!.coincideEn).toContain('Estado')
    // Fecha: tal como se ve (dd/mm/aaaa), el mes en letras y el año.
    const unaFecha = todos.find((h) => h.documento.fechaDocumento)!.documento.fechaDocumento!
    const [anio, mes, dia] = unaFecha.split('-')
    expect(en(`${dia}/${mes}/${anio}`).some((h) => h.documento.fechaDocumento === unaFecha)).toBe(true)
    expect(en(unaFecha).some((h) => h.documento.fechaDocumento === unaFecha)).toBe(true)
    expect(fechaParaBuscar(unaFecha)).toContain(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][Number(mes) - 1]!)
    expect(en(anio!).length).toBeGreaterThan(0)
    // Origen, caja y responsable.
    for (const h of en('digital')) expect(h.documento.formato === 'digital' || h.coincideEn.length > 0 || h.puntos > 0).toBe(true)
    expect(en('013000571').length).toBeGreaterThan(0)
    expect(en('Samuel Garcia').length).toBeGreaterThan(0)
    // Varias cosas a la vez: todas tienen que cumplirse.
    const juntas = en('calidad físico')
    expect(juntas.length).toBeLessThanOrEqual(enCalidad.length)
    for (const h of con({ texto: 'calidad', origen: 'fisico' })) expect(h.documento.formato).toBe('fisico')
  })

  it('se puede escribir o pegar el texto tal como se ve en pantalla', () => {
    const uno = con({}).find((h) => h.documento.cajaId && h.documento.contenedor)!
    const caja = datos.cajas.find((c) => c.id === uno.documento.cajaId)!
    // Con separadores y rótulos, igual que en la fila.
    const comoSeVe = `Archivo Intermedio · Caja ${caja.numero} · ${uno.documento.contenedor} · Empresa: ${datos.proveedores.find((p) => p.id === uno.documento.proveedorId)?.empresa ?? ''}`
    expect(con({ texto: comoSeVe }).map((h) => h.documento.id)).toContain(uno.documento.id)
    expect(palabrasBuscadas('Estado: Calidad | Origen: Físico')).toEqual(['calidad', 'fisico'])
    expect(con({ texto: 'estado calidad' }).length).toBe(con({ texto: 'calidad' }).length)
    expect(con({ texto: 'sin caja todavía' }).length).toBeGreaterThan(0)
  })

  it('resalta las palabras sin perder las tildes y recorta el contenido', () => {
    expect(trozosResaltados('La inspección fue ayer', ['inspeccion'])).toEqual([
      { texto: 'La ', coincide: false },
      { texto: 'inspección', coincide: true },
      { texto: ' fue ayer', coincide: false },
    ])
    expect(fragmentoDe('no está', ['zzz'])).toBeNull()
  })
})
