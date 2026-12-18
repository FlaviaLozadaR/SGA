import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { problemasParaRegistrar, type Actor, type DatosCaja, type DatosDocumento } from '@/modelo'
import { listarTodo } from '@/servicios'
import { datosSinTope, serviciosDePrueba } from '@/servicios/mock/pruebas'
import { adjuntosDelDocumento, datosDelAdjunto } from './adjuntos'

/** «Nuevo documento» en la pestaña Adjuntos: el adjunto hijo se guarda con su propio código de barras y cuelga del principal. */

const MARCO: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' } // Responsable de s-396 (en proceso)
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

const principal = (cajaId: string): DatosDocumento => ({
  solicitudId: 's-396',
  documentoPadreId: null,
  codigoDocumento: 'OF-77',
  titulo: 'Boletín de medición BM-18',
  fechaDocumento: null,
  folio: '4',
  observaciones: null,
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-contrato-sap',
  numeroPedido: '4599990777',
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: 'CM-2026-777',
  proveedorId: 'pr-1',
  fechaInicio: null,
  fechaFinal: null,
  valoresCampos: { 'c-codigo-de-proveedor': '100235', 'c-proveedor': 'Proveedor de prueba' },
  tema: null,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cajaId,
  contenedor: 'Cosido 01',
  cantidadPaginas: 8,
  motivoDuplicado: null,
})

describe('crear un adjunto desde un archivo', () => {
  it('queda como documento hijo, con su propio código de barras y la caja y el contenedor del principal', async () => {
    const sv = serviciosDePrueba(datosSinTope(originales))
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const padre = await sv.documentos.registrar(principal(caja.id), MARCO)
    const tipo = (await sv.obtenerCatalogos()).tiposDocumentales.find((t) => t.id === padre.tipoDocumentalId)

    const datos = datosDelAdjunto(padre, tipo, { titulo: 'BM-19', cantidadPaginas: 2 })
    // Si falta algo del tipo, queda como borrador (así lo hace la ventana); si no, se registra.
    const adjunto =
      problemasParaRegistrar(datos, tipo).length === 0 ? await sv.documentos.registrar(datos, MARCO) : await sv.documentos.guardar(datos, MARCO)

    expect(adjunto.documentoPadreId).toBe(padre.id)
    expect(adjunto.codigoBarras).toMatch(/^\d{9}$/)
    expect(adjunto.codigoBarras).not.toBe(padre.codigoBarras)
    expect(adjunto).toMatchObject({ titulo: 'BM-19', cantidadPaginas: 2, cajaId: caja.id, contenedor: 'Cosido 01', gerenciaId: 'g-mant', solicitudId: 's-396' })
    expect(adjunto.codigoDocumento).toBeNull()
    // El folio es de la solicitud: el adjunto lleva el mismo.
    expect(adjunto.folio).toBe(padre.folio)

    const todos = await listarTodo(sv.documentos, { filtros: { solicitudId: 's-396' } })
    expect(adjuntosDelDocumento(todos, padre.id).map((d) => d.id)).toEqual([adjunto.id])
    // El adjunto queda registrado en el historial del principal.
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'documento' && e.entidadId === padre.id)
    expect(eventos.length).toBeGreaterThan(0)
  })

  it('un adjunto no puede tener a su vez otros adjuntos', async () => {
    const sv = serviciosDePrueba(datosSinTope(originales))
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const padre = await sv.documentos.registrar(principal(caja.id), MARCO)
    const tipo = (await sv.obtenerCatalogos()).tiposDocumentales.find((t) => t.id === padre.tipoDocumentalId)
    const hijo = await sv.documentos.guardar(datosDelAdjunto(padre, tipo, { titulo: 'BM-19', cantidadPaginas: 1 }), MARCO)
    await expect(sv.documentos.guardar(datosDelAdjunto(hijo, tipo, { titulo: 'Nieto', cantidadPaginas: 1 }), MARCO)).rejects.toThrow(/adjunto/i)
  })

  it('el adjunto siempre va en la caja y el contenedor del principal, aunque se pida otro', async () => {
    const sv = serviciosDePrueba(datosSinTope(originales))
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const otraCaja = await sv.cajas.crear({ ...CAJA, descripcion: 'Otra caja' }, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const padre = await sv.documentos.registrar(principal(caja.id), MARCO)
    const tipo = (await sv.obtenerCatalogos()).tiposDocumentales.find((t) => t.id === padre.tipoDocumentalId)
    const pedido = { ...datosDelAdjunto(padre, tipo, { titulo: 'BM-19', cantidadPaginas: 1 }), cajaId: otraCaja.id, contenedor: 'Carpeta 99' }
    const hijo = await sv.documentos.guardar(pedido, MARCO)
    expect([hijo.cajaId, hijo.contenedor]).toEqual([caja.id, 'Cosido 01'])
  })

  it('si cambia la caja o el contenedor del principal, sus adjuntos lo siguen y queda en el historial', async () => {
    const sv = serviciosDePrueba(datosSinTope(originales))
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const otraCaja = await sv.cajas.crear({ ...CAJA, descripcion: 'Otra caja' }, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    const padre = await sv.documentos.guardar(principal(caja.id), MARCO)
    const tipo = (await sv.obtenerCatalogos()).tiposDocumentales.find((t) => t.id === padre.tipoDocumentalId)
    const hijo = await sv.documentos.guardar(datosDelAdjunto(padre, tipo, { titulo: 'BM-19', cantidadPaginas: 1 }), MARCO)

    await sv.documentos.guardar({ ...principal(otraCaja.id), contenedor: 'Cosido 07' }, MARCO, padre.id)
    const despues = await sv.documentos.obtener(hijo.id)
    expect([despues.cajaId, despues.contenedor]).toEqual([otraCaja.id, 'Cosido 07'])
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'documento' && e.entidadId === hijo.id)
    expect(eventos.map((e) => e.accion)).toContain('Siguió a su documento principal')

    // Cambiar un adjunto no mueve al principal.
    const principalDespues = await sv.documentos.obtener(padre.id)
    expect([principalDespues.cajaId, principalDespues.contenedor]).toEqual([otraCaja.id, 'Cosido 07'])
  })
})
