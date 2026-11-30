import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import { estadoTras, motivoNoPermitido, puedeAplicar, puedeEjecutar, type Actor, type DatosCaja, type DatosDocumento, type Solicitud } from '@/modelo'
import { listarTodo } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { serviciosDePrueba } from '@/servicios/mock/pruebas'

/** «Reabrir registro»: una solicitud ya finalizada, pero todavía no completada, vuelve a admitir documentos. */

const MARCO: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' } // Responsable de s-396 (en proceso) y de s-380 (completada)
const DANIELA: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' } // Otra persona de Producción
const ARCHIVO: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const CALIDAD: Actor = { usuarioId: 'u-silvia', rol: 'auxiliar' }
const FINAL: Actor = { usuarioId: 'u-andrea', rol: 'auxiliar' }
const ADMIN: Actor = { usuarioId: 'u-paola', rol: 'administrador' }

const SOLICITUD = 's-396'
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

const nuevosServicios = () => serviciosDePrueba(structuredClone(originales))
type Servicios = ReturnType<typeof nuevosServicios>

const documentoNuevo = (cajaId: string): DatosDocumento => ({
  solicitudId: SOLICITUD,
  documentoPadreId: null,
  codigoDocumento: null,
  titulo: 'Contrato SAP CM-2026-901 – pedido 4599990002',
  fechaDocumento: null,
  folio: null,
  observaciones: null,
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-contrato-sap',
  numeroPedido: '4599990002',
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: 'CM-2026-901',
  proveedorId: 'pr-1',
  fechaInicio: null,
  fechaFinal: null,
  valoresCampos: { 'c-codigo-de-proveedor': '100235' },
  tema: null,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cajaId,
  contenedor: 'Cosido 01',
  cantidadPaginas: 8,
  motivoDuplicado: null,
})

const rechaza = async (promesa: Promise<unknown>, codigo = 'accion_no_permitida') => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
}

const solicitud = (estado: Solicitud['estado'], responsableId = 'u-marco'): Solicitud => ({ ...(originales.solicitudes.find((s) => s.id === SOLICITUD) as Solicitud), estado, responsableId })

describe('las reglas de «Reabrir registro»', () => {
  it('solo se reabre desde «en digitalización» y lleva a «en proceso»', () => {
    expect(estadoTras('reabrir', 'en_digitalizacion')).toBe('en_proceso')
    for (const estado of ['enviada', 'recibida', 'asignada', 'en_proceso', 'completada', 'cancelada'] as const) {
      expect(puedeAplicar('reabrir', estado), estado).toBe(false)
    }
  })

  it('lo hace cualquier Supervisor (el mismo que puede finalizar el registro), no el administrador', () => {
    const s = solicitud('en_digitalizacion')
    expect(puedeEjecutar('reabrir', s, MARCO)).toBe(true)
    expect(puedeEjecutar('completar', solicitud('en_proceso'), MARCO)).toBe(true)
    for (const actor of [DANIELA, ARCHIVO, CALIDAD, FINAL]) expect(puedeEjecutar('reabrir', s, actor), actor.usuarioId).toBe(true)
    expect(puedeEjecutar('reabrir', s, ADMIN)).toBe(false)
    expect(motivoNoPermitido('reabrir', s, ADMIN)).toMatch(/Tu rol no permite/)
    expect(motivoNoPermitido('reabrir', solicitud('completada'), MARCO)).toMatch(/ya está completada/)
  })
})

describe('reabrir el registro de una solicitud', () => {
  async function finalizada(sv: Servicios) {
    await sv.solicitudes.completarRegistro(SOLICITUD, MARCO)
    expect((await sv.solicitudes.obtener(SOLICITUD)).estado).toBe('en_digitalizacion')
  }
  const estadosDeDocumentos = async (sv: Servicios) =>
    Object.fromEntries((await listarTodo(sv.documentos, { filtros: { solicitudId: SOLICITUD } })).map((d) => [d.id, d.estado]))

  it('sin finalizar no se reabre, y tampoco una solicitud completada', async () => {
    const sv = nuevosServicios()
    await rechaza(sv.solicitudes.reabrirRegistro(SOLICITUD, MARCO))
    await rechaza(sv.solicitudes.reabrirRegistro('s-380', MARCO))
    expect((await sv.solicitudes.obtener('s-380')).estado).toBe('completada')
  })

  it('la reabre cualquier Supervisor, no el administrador', async () => {
    const sv = nuevosServicios()
    await finalizada(sv)
    await rechaza(sv.solicitudes.reabrirRegistro(SOLICITUD, ADMIN))
    expect((await sv.solicitudes.obtener(SOLICITUD)).estado).toBe('en_digitalizacion')
    const reabierta = await sv.solicitudes.reabrirRegistro(SOLICITUD, DANIELA)
    expect(reabierta.estado).toBe('en_proceso')
  })

  it('vuelve a «en proceso», deja el evento con la persona y no toca el estado de los documentos', async () => {
    const sv = nuevosServicios()
    await finalizada(sv)
    const antes = await estadosDeDocumentos(sv)
    const reabierta = await sv.solicitudes.reabrirRegistro(SOLICITUD, MARCO)
    expect(reabierta.estado).toBe('en_proceso')
    expect(await estadosDeDocumentos(sv)).toEqual(antes)
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === SOLICITUD && e.accion === 'Reabrió el registro')
    expect(eventos).toHaveLength(1)
    expect(eventos[0]).toMatchObject({ usuarioId: 'u-marco', valorAnterior: 'en_digitalizacion', valorNuevo: 'en_proceso' })
  })

  it('al reabrir se pueden registrar documentos nuevos; antes de reabrir no', async () => {
    const sv = nuevosServicios()
    const caja = await sv.cajas.crear(CAJA, { usuarioId: 'u-lucia', rol: 'colaborador' as const })
    await finalizada(sv)
    await rechaza(sv.documentos.guardar(documentoNuevo(caja.id), MARCO))
    await sv.solicitudes.reabrirRegistro(SOLICITUD, MARCO)
    const antes = await estadosDeDocumentos(sv)
    const nuevo = await sv.documentos.guardar(documentoNuevo(caja.id), MARCO)
    expect(nuevo.estado).toBe('borrador')
    const registrado = await sv.documentos.registrar(documentoNuevo(caja.id), MARCO, nuevo.id)
    expect(registrado.estado).toBe('por_digitalizar')
    // Los documentos que ya estaban conservan su estado.
    const despues = await estadosDeDocumentos(sv)
    for (const [id, estado] of Object.entries(antes)) expect(despues[id], id).toBe(estado)
  })

  it('al terminar se vuelve a finalizar y se puede reabrir otra vez: cada reapertura queda en el historial', async () => {
    const sv = nuevosServicios()
    await finalizada(sv)
    await sv.solicitudes.reabrirRegistro(SOLICITUD, MARCO)
    await sv.solicitudes.completarRegistro(SOLICITUD, MARCO)
    expect((await sv.solicitudes.obtener(SOLICITUD)).estado).toBe('en_digitalizacion')
    await sv.solicitudes.reabrirRegistro(SOLICITUD, MARCO)
    const acciones = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'solicitud' && e.entidadId === SOLICITUD).map((e) => e.accion)
    expect(acciones.filter((a) => a === 'Reabrió el registro')).toHaveLength(2)
    expect(acciones.filter((a) => a === 'Finalizó el registro')).toHaveLength(2)
  })
})
