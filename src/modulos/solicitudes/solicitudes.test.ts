import { beforeEach, describe, expect, it } from 'vitest'
import { datos as originales, type DatosEjemplo } from '@/datos'
import { idsConSubareas, tipoAplicaAGerencia } from '@/lib/gerencias'
import {
  ACCIONES_SOLICITUD,
  ESTADOS_SOLICITUD,
  estadoInicialPara,
  estadoTras,
  motivoNoPermitido,
  puedeAplicar,
  puedeEjecutar,
  puedeVerSolicitud,
  type Actor,
  type Documento,
  type EstadoSolicitud,
  type Solicitud,
} from '@/modelo'
import { cargarBandeja } from '@/modulos/inicio/bandeja'
import { cargarContadoresDeTrabajo } from '@/modulos/inicio/contadores'
import type { ContextoInicio } from '@/modulos/inicio/tipos'
import { listarTodo, type NuevaSolicitud } from '@/servicios'
import { ErrorServicio } from '@/servicios/errores'
import { CLAVE_ALMACEN_DATOS, type Almacenamiento } from '@/servicios/mock/almacen'
import { crearServiciosMock } from '@/servicios/mock'
import { memoria } from '@/servicios/mock/pruebas'
import { OcrSimulado } from '@/servicios/ocr/ocr-simulado'
import { calcularAvance } from './avance'
import { aNuevaSolicitud, crearEsquemaSolicitud, type ValoresSolicitud } from './esquema'
import { contarPorEstado, filtrarSolicitudes, leerCriterios } from './filtros'

const ARCHIVO: Actor = { usuarioId: 'u-lucia', rol: 'colaborador' }
const USUARIO_FINAL: Actor = { usuarioId: 'u-andrea', rol: 'auxiliar' }
const OTRO_USUARIO: Actor = { usuarioId: 'u-oscar', rol: 'auxiliar' }
const PRODUCCION: Actor = { usuarioId: 'u-marco', rol: 'auxiliar' }
const OTRA_PRODUCCION: Actor = { usuarioId: 'u-daniela', rol: 'auxiliar' }
const ADMIN: Actor = { usuarioId: 'u-paola', rol: 'administrador' }

const NUEVA: NuevaSolicitud = {
  fechaRecepcion: '2026-11-05',
  gerenciaId: 'g-cas',
  solicitante: 'Andrea',
  solicitanteId: 'u-andrea',
  tipoDocumentalIds: ['td-bm'],
  cantidadDocumentos: 5,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  ubicacionTemporal: 'Vagón 1',
  observaciones: null,
}

let datos: DatosEjemplo

function crearServicios(almacenamiento: Almacenamiento | null = null) {
  return crearServiciosMock(new OcrSimulado(datos.ejemplosOcr, 0), datos, {
    almacenamiento,
    ahora: () => '2026-11-05T10:30:00',
  })
}

const solicitudEn = (estado: EstadoSolicitud, extra: Partial<Solicitud> = {}): Solicitud => ({
  ...originales.solicitudes[0]!,
  estado,
  ...extra,
})

const rechazo = (promesa: Promise<unknown>) => promesa.then(() => null, (error: unknown) => error as ErrorServicio)

function solicitudEnviadaFisica(): Solicitud {
  const solicitud = datos.solicitudes.find((s) => s.estado === 'enviada')
  if (!solicitud) throw new Error('Falta una solicitud enviada para probar la recepción física.')
  solicitud.formato = 'fisico'
  solicitud.responsableId = null
  return solicitud
}

beforeEach(() => {
  datos = structuredClone(originales)
  // En la demo solo hay una persona activa de Producción; estas pruebas necesitan una segunda a quien reasignar.
  datos.usuarios.find((u) => u.id === 'u-daniela')!.activo = true
})

describe('reglas de estado', () => {
  it('cada estado resultante existe', () => {
    for (const accion of ACCIONES_SOLICITUD) {
      for (const estado of ESTADOS_SOLICITUD) {
        const destino = estadoTras(accion, estado)
        if (destino) expect(ESTADOS_SOLICITUD).toContain(destino)
        expect(puedeAplicar(accion, estado)).toBe(destino !== null)
      }
    }
  })

  it.each([
    ['recibir', 'enviada', 'recibida'],
    ['asignar', 'recibida', 'asignada'],
    ['asignar', 'asignada', 'asignada'],
    ['asignar', 'en_proceso', 'en_proceso'],
    ['comenzar_registro', 'asignada', 'en_proceso'],
    ['cancelar', 'enviada', 'cancelada'],
    ['cancelar', 'recibida', 'cancelada'],
    ['cancelar', 'asignada', 'cancelada'],
    ['cancelar', 'en_proceso', 'cancelada'],
    ['completar', 'en_proceso', 'en_digitalizacion'],
  ] as const)('%s desde %s lleva a %s', (accion, desde, hacia) => {
    expect(estadoTras(accion, desde)).toBe(hacia)
  })

  it.each([
    ['recibir', 'recibida'],
    ['asignar', 'enviada'],
    ['asignar', 'en_digitalizacion'],
    ['asignar', 'completada'],
    ['asignar', 'cancelada'],
    ['cancelar', 'en_digitalizacion'],
    ['cancelar', 'completada'],
    ['cancelar', 'cancelada'],
    ['cambiar_ubicacion', 'en_digitalizacion'],
    ['cambiar_ubicacion', 'completada'],
    ['cambiar_ubicacion', 'cancelada'],
    ['comenzar_registro', 'recibida'],
  ] as const)('%s desde %s no se permite', (accion, estado) => {
    expect(puedeAplicar(accion, estado)).toBe(false)
  })

  it('completada y cancelada son estados finales', () => {
    for (const estado of ['completada', 'cancelada'] as const) {
      for (const accion of ACCIONES_SOLICITUD) expect(puedeAplicar(accion, estado)).toBe(false)
    }
  })

  it('el Supervisor y el administrador la crean ya recibida; el Auxiliar solo si es el reemplazo; el Usuario la crea enviada', () => {
    expect(estadoInicialPara('colaborador')).toBe('recibida')
    expect(estadoInicialPara('auxiliar')).toBeNull()
    expect(estadoInicialPara('auxiliar', true)).toBe('recibida')
    expect(estadoInicialPara('administrador')).toBe('recibida')
    expect(estadoInicialPara('usuario')).toBe('enviada')
  })
})

describe('permisos por rol', () => {
  it('todos reciben y cancelan, pero solo el Supervisor asigna (y el administrador); el administrador recibe y asigna, pero no cancela', () => {
    const enviada = solicitudEn('enviada')
    for (const actor of [ARCHIVO, PRODUCCION, USUARIO_FINAL, OTRA_PRODUCCION]) {
      expect(puedeEjecutar('recibir', enviada, actor)).toBe(true)
      expect(puedeEjecutar('cancelar', solicitudEn('recibida'), actor)).toBe(true)
      expect(puedeEjecutar('asignar', solicitudEn('recibida'), actor), actor.usuarioId).toBe(actor.rol === 'colaborador')
    }
    // Un Auxiliar designado de reemplazo sí asigna.
    expect(puedeEjecutar('asignar', solicitudEn('recibida'), { ...PRODUCCION, esReemplazo: true })).toBe(true)
    expect(puedeEjecutar('recibir', enviada, ADMIN)).toBe(true)
    expect(puedeEjecutar('cancelar', solicitudEn('recibida'), ADMIN)).toBe(false)
    expect(puedeEjecutar('asignar', solicitudEn('recibida'), ADMIN)).toBe(true)
  })

  it('cualquier Supervisor comienza, finaliza y reabre el registro, sea o no el responsable', () => {
    const asignada = solicitudEn('asignada', { responsableId: PRODUCCION.usuarioId })
    const enProceso = solicitudEn('en_proceso', { responsableId: PRODUCCION.usuarioId })
    for (const actor of [PRODUCCION, OTRA_PRODUCCION, ARCHIVO]) {
      expect(puedeEjecutar('comenzar_registro', asignada, actor)).toBe(true)
      expect(puedeEjecutar('completar', enProceso, actor)).toBe(true)
      expect(puedeEjecutar('reabrir', solicitudEn('en_digitalizacion'), actor)).toBe(true)
    }
    expect(puedeEjecutar('comenzar_registro', asignada, ADMIN)).toBe(false)
    expect(puedeEjecutar('completar', enProceso, ADMIN)).toBe(false)
  })

  it('comenzar_registro y registrar en lote se deshabilitan igual: solo asignada o en_proceso', () => {
    const responsable = PRODUCCION
    // Permitido
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('asignada', { responsableId: responsable.usuarioId }), responsable)).toBeNull()
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('en_proceso', { responsableId: responsable.usuarioId }), responsable)).toBeNull()
    // Deshabilitado antes de asignada
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('enviada', { responsableId: responsable.usuarioId }), responsable)).not.toBeNull()
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('recibida', { responsableId: responsable.usuarioId }), responsable)).not.toBeNull()
    // Deshabilitado cuando el registro ya terminó
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('en_digitalizacion', { responsableId: responsable.usuarioId }), responsable)).not.toBeNull()
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('completada', { responsableId: responsable.usuarioId }), responsable)).not.toBeNull()
    expect(motivoNoPermitido('comenzar_registro', solicitudEn('cancelada', { responsableId: responsable.usuarioId }), responsable)).not.toBeNull()
  })

  it('explica por qué no se puede, en lenguaje claro', () => {
    expect(motivoNoPermitido('cancelar', solicitudEn('en_digitalizacion'), ARCHIVO)).toMatch(/antes de que termine el registro/)
    expect(motivoNoPermitido('recibir', solicitudEn('enviada'), ARCHIVO)).toBeNull()
    expect(motivoNoPermitido('cancelar', solicitudEn('en_proceso'), ARCHIVO)).toBeNull()
    expect(motivoNoPermitido('recibir', solicitudEn('enviada'), ADMIN)).toBeNull()
    expect(motivoNoPermitido('cancelar', solicitudEn('recibida'), ADMIN)).toMatch(/Tu rol/)
  })

  it('todos los Supervisores y el administrador ven todas las solicitudes; el Usuario solo las suyas', () => {
    const ajena = solicitudEn('asignada', { responsableId: 'u-daniela', solicitanteId: 'u-oscar' })
    for (const actor of [ARCHIVO, OTRA_PRODUCCION, PRODUCCION, OTRO_USUARIO, USUARIO_FINAL]) {
      expect(puedeVerSolicitud(ajena, actor)).toBe(true)
    }
    expect(puedeVerSolicitud(ajena, ADMIN)).toBe(true)
    expect(puedeVerSolicitud(ajena, { usuarioId: 'u-andrea', rol: 'usuario' })).toBe(false)
  })
})

describe('el filtro «Con borradores» del Estado', () => {
  it('se lee de la URL y deja solo las solicitudes que tienen documentos en borrador', () => {
    const criterios = leerCriterios(new URLSearchParams('borradores=1'))
    expect(criterios.conBorradores).toBe(true)
    expect(leerCriterios(new URLSearchParams('')).conBorradores).toBe(false)
    const todas = originales.solicitudes
    const conBorradores = new Set([todas[0]!.id, todas[2]!.id])
    const visibles = filtrarSolicitudes(todas, criterios, originales.gerencias, () => '', conBorradores)
    expect(visibles.map((s) => s.id).sort()).toEqual([...conBorradores].sort())
    // Sin el filtro se ven todas, aunque haya borradores.
    expect(filtrarSolicitudes(todas, leerCriterios(new URLSearchParams('')), originales.gerencias, () => '', conBorradores)).toHaveLength(todas.length)
  })
})

describe('el Usuario', () => {
  const OSCAR: Actor = { usuarioId: 'u-oscar', rol: 'usuario' }
  const ANDREA_U: Actor = { usuarioId: 'u-andrea', rol: 'usuario' }

  it('crea solicitudes que nacen «enviadas», y un Supervisor las recibe', async () => {
    expect(estadoInicialPara('usuario')).toBe('enviada')
    const servicios = crearServicios()
    const creada = await servicios.solicitudes.crear({ ...NUEVA, solicitanteId: 'u-oscar', solicitante: 'Óscar' }, OSCAR)
    expect(creada.estado).toBe('enviada')
    const [recibida] = await servicios.solicitudes.recibir([creada.id], { ubicacionTemporal: 'Vagón 1' }, ARCHIVO)
    expect(recibida?.estado).toBe('recibida')
  })

  it('no recibe, no asigna, no registra y no ve las solicitudes de otras personas', () => {
    const mia = solicitudEn('enviada', { solicitanteId: 'u-oscar' })
    for (const accion of ['recibir', 'asignar', 'cambiar_ubicacion', 'comenzar_registro', 'completar', 'reabrir'] as const) {
      expect(puedeEjecutar(accion, mia, OSCAR), accion).toBe(false)
    }
    expect(puedeVerSolicitud(mia, OSCAR)).toBe(true)
    expect(puedeVerSolicitud(mia, ANDREA_U)).toBe(false)
  })

  it('retira la suya solo mientras está enviada', () => {
    expect(puedeEjecutar('cancelar', solicitudEn('enviada', { solicitanteId: 'u-oscar' }), OSCAR)).toBe(true)
    expect(puedeEjecutar('cancelar', solicitudEn('recibida', { solicitanteId: 'u-oscar' }), OSCAR)).toBe(false)
    expect(puedeEjecutar('cancelar', solicitudEn('enviada', { solicitanteId: 'u-oscar' }), ANDREA_U)).toBe(false)
  })
})

describe('crear solicitudes depende del reemplazo', () => {
  it('con «Nadie» designado, un Auxiliar no puede crear solicitudes; con reemplazo, solo el designado', async () => {
    const servicios = crearServicios()
    await expect(servicios.solicitudes.crear(NUEVA, PRODUCCION)).rejects.toThrow(/reemplaza/)
    expect((await servicios.solicitudes.crear(NUEVA, ARCHIVO)).estado).toBe('recibida')
    await servicios.solicitudes.designarReemplazos(['u-marco'], ARCHIVO)
    expect((await servicios.solicitudes.crear(NUEVA, PRODUCCION)).estado).toBe('recibida')
    // Otro Auxiliar sigue sin poder.
    await expect(servicios.solicitudes.crear(NUEVA, OTRA_PRODUCCION)).rejects.toThrow(/reemplaza/)
    // Al quitar el reemplazo, vuelve a ser solo del Supervisor.
    await servicios.solicitudes.designarReemplazos([], ARCHIVO)
    await expect(servicios.solicitudes.crear(NUEVA, PRODUCCION)).rejects.toThrow(/reemplaza/)
  })

  it('el administrador la crea siempre, sin depender del reemplazo', async () => {
    const servicios = crearServicios()
    expect((await servicios.solicitudes.crear(NUEVA, ADMIN)).estado).toBe('recibida')
  })
})

describe('el reemplazo para asignar solicitudes', () => {
  it('solo el Supervisor elige, y solo entre Auxiliares activos que el administrador autorizó', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    await expect(servicios.solicitudes.asignar([recibida.id], 'u-daniela', PRODUCCION)).rejects.toThrow(/Tu rol/)
    await expect(servicios.solicitudes.designarReemplazos(['u-marco'], PRODUCCION)).rejects.toThrow(/Solo el Supervisor/)
    await expect(servicios.solicitudes.designarReemplazos(['u-paola'], ARCHIVO)).rejects.toThrow(/lista de auxiliares/)

    const [reemplazo] = await servicios.solicitudes.designarReemplazos(['u-marco'], ARCHIVO)
    expect(reemplazo).toMatchObject({ id: 'u-marco', reemplazoDeAsignacion: true })
    // El permiso se lee de los datos: basta con el usuario, no con lo que mande quien llama.
    const [asignada] = await servicios.solicitudes.asignar([recibida.id], 'u-daniela', PRODUCCION)
    expect(asignada?.responsableId).toBe('u-daniela')
    // Las demás personas siguen sin poder.
    await expect(servicios.solicitudes.asignar([recibida.id], 'u-marco', OTRA_PRODUCCION)).rejects.toThrow(/Tu rol/)
  })

  it('pueden ser varios a la vez, queda en la bitácora y se pueden quitar', async () => {
    const servicios = crearServicios()
    await servicios.solicitudes.designarReemplazos(['u-marco'], ARCHIVO)
    await servicios.solicitudes.designarReemplazos(['u-marco', 'u-ruben'], ARCHIVO)
    const usuarios = await listarTodo(servicios.usuarios)
    expect(usuarios.filter((u) => u.reemplazoDeAsignacion).map((u) => u.id).sort()).toEqual(['u-marco', 'u-ruben'])
    await servicios.solicitudes.designarReemplazos([], ARCHIVO)
    expect((await listarTodo(servicios.usuarios)).some((u) => u.reemplazoDeAsignacion)).toBe(false)
    const eventos = (await listarTodo(servicios.historial)).filter((e) => e.entidad === 'usuario' && e.accion.includes('reemplazo'))
    expect(eventos.map((e) => e.accion).sort()).toEqual([
      'Designó su reemplazo para asignar solicitudes',
      'Designó su reemplazo para asignar solicitudes',
      'Quitó su reemplazo para asignar solicitudes',
      'Quitó su reemplazo para asignar solicitudes',
    ])
  })

  it('si el administrador lo saca de la lista del Supervisor o lo inhabilita, deja de reemplazar', async () => {
    const servicios = crearServicios()
    await servicios.solicitudes.designarReemplazos(['u-marco', 'u-ruben'], ARCHIVO)
    const jc = await servicios.usuariosAdministrados.obtener('u-lucia')
    expect(jc.auxiliaresIds).toEqual(['u-marco', 'u-ruben'])
    const base = { llave: jc.llave, nombre: jc.nombre, gerenciaPrincipalId: jc.gerenciaPrincipalId as string, rol: jc.rol, activo: jc.activo }
    await servicios.usuariosAdministrados.editar('u-lucia', { ...base, auxiliaresIds: ['u-ruben'] }, ADMIN)
    const usuarios = await listarTodo(servicios.usuarios)
    expect(usuarios.filter((u) => u.reemplazoDeAsignacion).map((u) => u.id)).toEqual(['u-ruben'])
    await expect(servicios.solicitudes.designarReemplazos(['u-marco'], ARCHIVO)).rejects.toThrow(/lista de auxiliares/)
    // Solo un Auxiliar puede estar en la lista.
    await expect(servicios.usuariosAdministrados.editar('u-lucia', { ...base, auxiliaresIds: ['u-paola'] }, ADMIN)).rejects.toThrow(/rol Auxiliar/)
    // Un usuario inhabilitado deja de reemplazar.
    const ruben = await servicios.usuariosAdministrados.obtener('u-ruben')
    await servicios.usuariosAdministrados.editar('u-ruben', { llave: ruben.llave, nombre: ruben.nombre, gerenciaPrincipalId: ruben.gerenciaPrincipalId as string, rol: ruben.rol, activo: false }, ADMIN)
    expect((await listarTodo(servicios.usuarios)).some((u) => u.reemplazoDeAsignacion)).toBe(false)
  })
})

describe('crear', () => {
  it('genera el código solo, siguiendo la numeración', async () => {
    const creada = await crearServicios().solicitudes.crear(NUEVA, ARCHIVO)
    expect(creada.codigoGenerico).toBe('2026-0142')
    expect(creada.codigoGenerico).toMatch(/^\d{4}-\d{4}$/)
  })

  it('reinicia la numeración en otro año', async () => {
    const creada = await crearServicios().solicitudes.crear({ ...NUEVA, fechaRecepcion: '2025-12-30' }, ARCHIVO)
    expect(creada.codigoGenerico).toBe('2025-0001')
  })

  it('continúa la numeración de códigos guardados con el formato anterior', async () => {
    datos.solicitudes[0]!.codigoGenerico = 'SOL-2026-0999'
    const creada = await crearServicios().solicitudes.crear(NUEVA, ARCHIVO)
    expect(creada.codigoGenerico).toBe('2026-1000')
  })

  it('dos solicitudes seguidas no repiten código ni id', async () => {
    const servicios = crearServicios()
    const primera = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    const segunda = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    expect(segunda.codigoGenerico).not.toBe(primera.codigoGenerico)
    expect(segunda.id).not.toBe(primera.id)
  })

  it('cualquier Supervisor la deja ya recibida', async () => {
    const servicios = crearServicios()
    expect((await servicios.solicitudes.crear(NUEVA, ARCHIVO)).estado).toBe('recibida')
    expect((await servicios.solicitudes.crear(NUEVA, ARCHIVO)).estado).toBe('recibida')
  })

  it('rechaza a un Auxiliar que no es reemplazo, sin dejar rastro', async () => {
    const servicios = crearServicios()
    const antes = datos.solicitudes.length
    const error = await rechazo(servicios.solicitudes.crear(NUEVA, OTRO_USUARIO))
    expect(error?.codigo).toBe('accion_no_permitida')
    expect(await listarTodo(servicios.solicitudes)).toHaveLength(antes)
    expect(await listarTodo(servicios.historial)).toHaveLength(datos.historial.length)
  })

  it('rechaza datos inválidos', async () => {
    const servicios = crearServicios()
    for (const invalida of [
      { ...NUEVA, gerenciaId: 'no-existe' },
      { ...NUEVA, cantidadDocumentos: 0 },
    ]) {
      expect((await rechazo(servicios.solicitudes.crear(invalida, ARCHIVO)))?.codigo).toBe('datos_invalidos')
    }
  })

  it('el Supervisor debe indicar el vagón de lo físico, pero no de lo digital', async () => {
    const servicios = crearServicios()
    expect((await rechazo(servicios.solicitudes.crear({ ...NUEVA, ubicacionTemporal: null }, ARCHIVO)))?.codigo).toBe('datos_invalidos')
    const digital = await servicios.solicitudes.crear({ ...NUEVA, formato: 'digital', ubicacionTemporal: null }, ARCHIVO)
    expect(digital.ubicacionTemporal).toBeNull()
  })
})

describe('rechazos en el repositorio', () => {
  it('rechaza una acción desde un estado no permitido, sin cambiar nada', async () => {
    const servicios = crearServicios()
    const enviada = datos.solicitudes.find((s) => s.estado === 'enviada')!
    const eventos = datos.historial.length
    const error = await rechazo(servicios.solicitudes.asignar([enviada.id], 'u-marco', ARCHIVO))
    expect(error).toBeInstanceOf(ErrorServicio)
    expect(error?.codigo).toBe('accion_no_permitida')
    expect(error?.message).toContain(enviada.codigoGenerico)
    expect((await servicios.solicitudes.obtener(enviada.id)).estado).toBe('enviada')
    expect(await listarTodo(servicios.historial)).toHaveLength(eventos)
  })

  it('rechaza a un rol sin permiso aunque el estado sí lo admita', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    expect((await rechazo(servicios.solicitudes.asignar([recibida.id], 'u-marco', PRODUCCION)))?.codigo).toBe('accion_no_permitida')
  })

  it('una acción en grupo con una solicitud no permitida no aplica a ninguna', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    const completada = datos.solicitudes.find((s) => s.estado === 'completada')!
    const error = await rechazo(servicios.solicitudes.asignar([recibida.id, completada.id], 'u-marco', ARCHIVO))
    expect(error?.codigo).toBe('accion_no_permitida')
    expect((await servicios.solicitudes.obtener(recibida.id)).responsableId).toBeNull()
    expect(await listarTodo(servicios.historial)).toHaveLength(datos.historial.length)
  })

  it('solo asigna a Supervisores activos', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    for (const persona of ['u-paola', 'no-existe']) {
      expect((await rechazo(servicios.solicitudes.asignar([recibida.id], persona, ARCHIVO)))?.codigo).toBe('datos_invalidos')
    }
    datos.usuarios.find((u) => u.id === 'u-marco')!.activo = false
    const conInactivo = crearServicios()
    expect((await rechazo(conInactivo.solicitudes.asignar([recibida.id], 'u-marco', ARCHIVO)))?.codigo).toBe('datos_invalidos')
  })

  it('cancelar exige un motivo escrito', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    expect((await rechazo(servicios.solicitudes.cancelar(recibida.id, '   ', ARCHIVO)))?.codigo).toBe('datos_invalidos')
    expect((await servicios.solicitudes.obtener(recibida.id)).estado).toBe('recibida')
  })

  it('recibir lo físico exige un vagón', async () => {
    const servicios = crearServicios()
    const enviada = solicitudEnviadaFisica()
    const error = await rechazo(servicios.solicitudes.recibir([enviada.id], { ubicacionTemporal: null }, ARCHIVO))
    expect(error?.codigo).toBe('datos_invalidos')
    expect((await servicios.solicitudes.obtener(enviada.id)).estado).toBe('enviada')
  })

  it('una solicitud inexistente da un error claro', async () => {
    const error = await rechazo(crearServicios().solicitudes.asignar(['no-existe'], 'u-marco', ARCHIVO))
    expect(error?.codigo).toBe('no_encontrado')
  })
})

describe('auditoría automática', () => {
  const ultimoEvento = async (servicios: ReturnType<typeof crearServicios>, entidadId: string) => {
    const { elementos } = await servicios.historial.listar({
      filtros: { entidad: 'solicitud', entidadId },
      orden: { campo: 'id', direccion: 'desc' },
      tamanoPagina: 1,
    })
    return elementos[0]!
  }

  it('crear deja quién, qué, cuándo, sobre qué y el valor', async () => {
    const servicios = crearServicios()
    const creada = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    expect(await ultimoEvento(servicios, creada.id)).toMatchObject({
      entidad: 'solicitud',
      entidadId: creada.id,
      usuarioId: 'u-lucia',
      accion: 'Creó la solicitud',
      fecha: '2026-11-05T10:30:00',
      valorAnterior: null,
      valorNuevo: 'recibida',
    })
  })

  it('recibir, asignar, cambiar ubicación y cancelar dejan su valor antes y después', async () => {
    const servicios = crearServicios()
    // Las solicitudes nuevas ya nacen recibidas: para probar «Recibir» se usa una que llegó enviada.
    const { id } = solicitudEnviadaFisica()

    await servicios.solicitudes.recibir([id], { ubicacionTemporal: 'Vagón 2' }, ARCHIVO)
    expect(await ultimoEvento(servicios, id)).toMatchObject({
      accion: 'Recibió la solicitud',
      usuarioId: 'u-lucia',
      valorAnterior: 'enviada',
      valorNuevo: 'recibida',
    })

    await servicios.solicitudes.asignar([id], 'u-marco', ARCHIVO)
    expect(await ultimoEvento(servicios, id)).toMatchObject({
      accion: 'Asignó la solicitud',
      valorAnterior: null,
      valorNuevo: 'u-marco',
      detalle: 'La solicitud pasó a Asignada.',
    })

    await servicios.solicitudes.asignar([id], 'u-daniela', ARCHIVO)
    expect(await ultimoEvento(servicios, id)).toMatchObject({
      accion: 'Reasignó la solicitud',
      valorAnterior: 'u-marco',
      valorNuevo: 'u-daniela',
    })

    await servicios.solicitudes.cambiarUbicacion([id], 'Vagón 3', ARCHIVO)
    expect(await ultimoEvento(servicios, id)).toMatchObject({
      accion: 'Cambió la ubicación temporal',
      valorAnterior: 'Vagón 2',
      valorNuevo: 'Vagón 3',
    })

    await servicios.solicitudes.cancelar(id, 'Se retiró el pedido', ARCHIVO)
    expect(await ultimoEvento(servicios, id)).toMatchObject({
      accion: 'Canceló la solicitud',
      valorAnterior: 'asignada',
      valorNuevo: 'cancelada',
      detalle: 'Motivo: Se retiró el pedido',
    })
  })

  it('una acción en grupo deja un evento por solicitud', async () => {
    const servicios = crearServicios()
    const ids = datos.solicitudes.filter((s) => s.estado === 'recibida').map((s) => s.id)
    expect(ids.length).toBeGreaterThan(1)
    const antes = datos.historial.length
    await servicios.solicitudes.asignar(ids, 'u-marco', ARCHIVO)
    expect(await listarTodo(servicios.historial)).toHaveLength(antes + ids.length)
    for (const id of ids) expect((await ultimoEvento(servicios, id)).accion).toBe('Asignó la solicitud')
  })

  it('un cambio que no cambia nada no genera evento', async () => {
    const servicios = crearServicios()
    const asignada = datos.solicitudes.find((s) => s.estado === 'asignada')!
    const antes = datos.historial.length
    await servicios.solicitudes.asignar([asignada.id], asignada.responsableId!, ARCHIVO)
    expect(await listarTodo(servicios.historial)).toHaveLength(antes)
  })

  it('comenzar el registro deja evento la primera vez, no al continuar', async () => {
    const servicios = crearServicios()
    const asignada = datos.solicitudes.find((s) => s.estado === 'asignada')!
    const actor: Actor = { usuarioId: asignada.responsableId!, rol: 'colaborador' }
    const antes = datos.historial.length
    expect((await servicios.solicitudes.comenzarRegistro(asignada.id, actor)).estado).toBe('en_proceso')
    await servicios.solicitudes.comenzarRegistro(asignada.id, actor)
    expect(await listarTodo(servicios.historial)).toHaveLength(antes + 1)
  })

  it('la bitácora solo agrega: los eventos anteriores no cambian y los ids siguen en orden', async () => {
    const servicios = crearServicios()
    const previos = structuredClone(datos.historial)
    await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    const todos = await listarTodo(servicios.historial)
    expect(todos.slice(0, previos.length)).toEqual(previos)
    const ids = todos.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(todos.at(-1)!.id > todos.at(-2)!.id).toBe(true)
  })
})

describe('persistencia', () => {
  it('los cambios sobreviven a recargar', async () => {
    const almacenamiento = memoria()
    const creada = await crearServicios(almacenamiento).solicitudes.crear(NUEVA, ARCHIVO)
    const recargado = crearServicios(almacenamiento)
    expect((await recargado.solicitudes.obtener(creada.id)).codigoGenerico).toBe(creada.codigoGenerico)
    expect((await listarTodo(recargado.historial)).length).toBe(datos.historial.length + 1)
  })

  it('solo guarda las tablas que cambiaron', async () => {
    const almacenamiento = memoria()
    await crearServicios(almacenamiento).solicitudes.crear(NUEVA, ARCHIVO)
    const { tablas } = JSON.parse(almacenamiento.contenido[CLAVE_ALMACEN_DATOS]!) as { tablas: object }
    expect(Object.keys(tablas).sort()).toEqual(['historial', 'solicitudes'])
  })

  it('restablecer vuelve a los datos de ejemplo y borra lo guardado', async () => {
    const almacenamiento = memoria()
    const servicios = crearServicios(almacenamiento)
    const creada = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    await servicios.restablecerDatos()
    expect((await rechazo(servicios.solicitudes.obtener(creada.id)))?.codigo).toBe('no_encontrado')
    expect(await listarTodo(servicios.solicitudes)).toHaveLength(datos.solicitudes.length)
    expect(almacenamiento.contenido[CLAVE_ALMACEN_DATOS]).toBeUndefined()
    const recargado = crearServicios(almacenamiento)
    expect(await listarTodo(recargado.solicitudes)).toHaveLength(datos.solicitudes.length)
  })

  it('ignora lo guardado si está dañado o es de otra versión', async () => {
    for (const guardado of ['no es json', JSON.stringify({ version: -1, tablas: { solicitudes: [] } })]) {
      const almacenamiento = memoria({ [CLAVE_ALMACEN_DATOS]: guardado })
      const servicios = crearServicios(almacenamiento)
      expect(await listarTodo(servicios.solicitudes)).toHaveLength(datos.solicitudes.length)
      expect(almacenamiento.contenido[CLAVE_ALMACEN_DATOS]).toBeUndefined()
    }
  })

  it('si no se puede guardar, avisa y no aplica el cambio', async () => {
    const lleno: Almacenamiento = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    }
    const servicios = crearServicios(lleno)
    const error = await rechazo(servicios.solicitudes.crear(NUEVA, ARCHIVO))
    expect(error?.codigo).toBe('sin_almacenamiento')
    expect(await listarTodo(servicios.solicitudes)).toHaveLength(datos.solicitudes.length)
    expect(await listarTodo(servicios.historial)).toHaveLength(datos.historial.length)
  })

  it('no modifica los datos de ejemplo originales', async () => {
    const copia = structuredClone(datos.solicitudes)
    await crearServicios().solicitudes.crear(NUEVA, ARCHIVO)
    expect(datos.solicitudes).toEqual(copia)
  })
})

describe('el Inicio coincide con las listas después de cada cambio', () => {
  const contexto = (servicios: ReturnType<typeof crearServicios>, actor: Actor): ContextoInicio => ({
    servicios,
    usuario: datos.usuarios.find((u) => u.id === actor.usuarioId)!,
    rol: actor.rol,
    usuarios: datos.usuarios,
    configuracion: datos.configuracion,
  })
  const contador = async (servicios: ReturnType<typeof crearServicios>, actor: Actor, id: string) =>
    (await cargarContadoresDeTrabajo(contexto(servicios, actor))).find((c) => c.id === id)!.valor!
  // Archivo Central ya no tiene contadores en el Inicio: sus «por asignar» son las solicitudes de su lista de pendientes.
  const porAsignarArchivo = async (servicios: ReturnType<typeof crearServicios>) =>
    (await cargarBandeja(contexto(servicios, ARCHIVO))).filter((item) => item.tipo === 'Solicitud').length

  it('crear una solicitud la suma a los pendientes por asignar de los Supervisores', async () => {
    const servicios = crearServicios()
    const archivoAntes = await porAsignarArchivo(servicios)
    const creada = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    expect(await porAsignarArchivo(servicios)).toBe(archivoAntes + 1)
    const bandeja = await cargarBandeja(contexto(servicios, ARCHIVO))
    expect(bandeja.some((item) => item.referencia === creada.codigoGenerico)).toBe(true)
  })

  it('asignar baja los por asignar y sube los asignados a esa persona', async () => {
    const servicios = crearServicios()
    const { id, codigoGenerico } = await servicios.solicitudes.crear(NUEVA, ARCHIVO)
    const porAsignar = await porAsignarArchivo(servicios)

    const deMarco = await contador(servicios, PRODUCCION, 'mis-solicitudes')
    await servicios.solicitudes.asignar([id], PRODUCCION.usuarioId, ARCHIVO)
    expect(await porAsignarArchivo(servicios)).toBe(porAsignar - 1)
    expect(await contador(servicios, PRODUCCION, 'mis-solicitudes')).toBe(deMarco + 1)
    const bandeja = await cargarBandeja(contexto(servicios, PRODUCCION))
    expect(bandeja.some((item) => item.referencia === codigoGenerico)).toBe(true)
    expect((await listarTodo(servicios.solicitudes, { filtros: { responsableId: PRODUCCION.usuarioId } })).some((s) => s.id === id)).toBe(true)
  })

  it('reasignar pasa la solicitud de una persona a otra', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    await servicios.solicitudes.asignar([recibida.id], PRODUCCION.usuarioId, ARCHIVO)
    const deMarco = await contador(servicios, PRODUCCION, 'mis-solicitudes')
    const deDaniela = await contador(servicios, OTRA_PRODUCCION, 'mis-solicitudes')
    await servicios.solicitudes.asignar([recibida.id], OTRA_PRODUCCION.usuarioId, ARCHIVO)
    expect(await contador(servicios, PRODUCCION, 'mis-solicitudes')).toBe(deMarco - 1)
    expect(await contador(servicios, OTRA_PRODUCCION, 'mis-solicitudes')).toBe(deDaniela + 1)
  })

  it('cancelar la saca de los pendientes', async () => {
    const servicios = crearServicios()
    const recibida = datos.solicitudes.find((s) => s.estado === 'recibida')!
    const antes = await porAsignarArchivo(servicios)
    await servicios.solicitudes.cancelar(recibida.id, 'Se retiró el pedido', ARCHIVO)
    expect(await porAsignarArchivo(servicios)).toBe(antes - 1)
    const bandeja = await cargarBandeja(contexto(servicios, ARCHIVO))
    expect(bandeja.some((item) => item.referencia === recibida.codigoGenerico)).toBe(false)
  })

  it('los pendientes de Archivo Central coinciden con filtrar la lista por enviadas y recibidas', async () => {
    const servicios = crearServicios()
    const todas = await listarTodo(servicios.solicitudes)
    const parametros = new URLSearchParams({ estado: 'enviada,recibida' })
    expect(filtrarSolicitudes(todas, leerCriterios(parametros), datos.gerencias)).toHaveLength(await porAsignarArchivo(servicios))
  })
})

describe('filtros de la lista', () => {
  const todos = (texto = '') => leerCriterios(new URLSearchParams(texto))

  it('lee varios estados de la URL e ignora los desconocidos', () => {
    expect(todos('estado=enviada,recibida,inventado').estados).toEqual(['enviada', 'recibida'])
  })

  it('filtra por gerencia incluyendo sus subáreas', () => {
    const resultado = filtrarSolicitudes(originales.solicitudes, todos('gerencia=g-corp'), originales.gerencias)
    const area = idsConSubareas('g-corp', originales.gerencias)
    expect(resultado.length).toBeGreaterThan(0)
    expect(resultado).toHaveLength(originales.solicitudes.filter((s) => area.has(s.gerenciaId)).length)
    expect(area.has('g-cas')).toBe(true)
    expect(area.has('g-arch')).toBe(true)
    expect(area.has('g-mant')).toBe(false)
  })

  it('filtra por responsable, incluido sin asignar', () => {
    expect(filtrarSolicitudes(originales.solicitudes, todos('responsable=sin_asignar'), originales.gerencias).every((s) => s.responsableId === null)).toBe(true)
    expect(filtrarSolicitudes(originales.solicitudes, todos('responsable=u-marco'), originales.gerencias).every((s) => s.responsableId === 'u-marco')).toBe(true)
  })

  it('filtra por rango de fechas, con los extremos incluidos', () => {
    const resultado = filtrarSolicitudes(originales.solicitudes, todos('desde=2026-11-03&hasta=2026-11-04'), originales.gerencias)
    expect(resultado.length).toBeGreaterThan(0)
    expect(resultado.every((s) => s.fechaRecepcion >= '2026-11-03' && s.fechaRecepcion <= '2026-11-04')).toBe(true)
    expect(resultado.map((s) => s.fechaRecepcion)).toContain('2026-11-03')
  })

  it('busca por texto sin importar tildes ni mayúsculas', () => {
    const resultado = filtrarSolicitudes(originales.solicitudes, todos('q=OSCAR'), originales.gerencias)
    expect(resultado.length).toBeGreaterThan(0)
    expect(resultado.every((s) => s.solicitante === 'Óscar')).toBe(true)
    expect(filtrarSolicitudes(originales.solicitudes, todos('q=2026-0140'), originales.gerencias)).toHaveLength(1)
  })

  it('los contadores por estado respetan los demás filtros, pero no el de estado', () => {
    const conteo = contarPorEstado(originales.solicitudes, todos('estado=recibida&gerencia=g-mant'), originales.gerencias)
    const area = idsConSubareas('g-mant', originales.gerencias)
    for (const estado of ESTADOS_SOLICITUD) {
      expect(conteo[estado]).toBe(originales.solicitudes.filter((s) => s.estado === estado && area.has(s.gerenciaId)).length)
    }
  })
})

describe('formulario', () => {
  const esquema = crearEsquemaSolicitud({ hoy: '2026-11-05' })
  const validos: ValoresSolicitud = {
    fechaRecepcion: '05/11/2026',
    gerenciaId: 'g-cas',
    solicitante: 'Beatriz Paniagua',
    tipoDocumentalIds: ['td-bm'],
    cantidadDocumentos: '12',
    formato: 'fisico',
    nivelSeguridad: 'corporativa',
    prioridad: 'estandar',
    ubicacionTemporal: 'Vagón 1',
    observaciones: '',
  }
  const mensajes = (valores: Partial<ValoresSolicitud>) => {
    const resultado = esquema.safeParse({ ...validos, ...valores })
    return resultado.success ? [] : resultado.error.issues.map((issue) => issue.message)
  }

  it('acepta un formulario correcto y lo convierte', () => {
    const resultado = esquema.parse(validos)
    expect(aNuevaSolicitud(resultado, null)).toEqual({
      fechaRecepcion: '2026-11-05',
      gerenciaId: 'g-cas',
      solicitante: 'Beatriz Paniagua',
      solicitanteId: null,
      tipoDocumentalIds: ['td-bm'],
      cantidadDocumentos: 12,
      formato: 'fisico',
      nivelSeguridad: 'corporativa',
      ubicacionTemporal: 'Vagón 1',
      observaciones: null,
      archivosEntregados: [],
      prioridad: 'estandar',
    })
  })

  it('acepta cantidad vacía y la convierte a 0', () => {
    const resultado = esquema.parse({ ...validos, cantidadDocumentos: '' })
    expect(aNuevaSolicitud(resultado, null).cantidadDocumentos).toBe(0)
  })

  it.each([
    [{ fechaRecepcion: '' }, /Escribe la fecha/],
    [{ fechaRecepcion: '31/02/2026' }, /fecha real/],
    [{ fechaRecepcion: '2026-11-05' }, /fecha real/],
    [{ fechaRecepcion: '06/11/2026' }, /no puede ser futura/],
    [{ gerenciaId: '' }, /Elige la gerencia/],
    [{ solicitante: 'Al' }, /al menos 3 letras/],
    [{ cantidadDocumentos: '1.5' }, /números enteros/],
    [{ cantidadDocumentos: '0' }, /al menos 1/],
    [{ cantidadDocumentos: '5001' }, /hasta 5000/],
    [{ observaciones: 'x'.repeat(501) }, /hasta 500/],
  ] as [Partial<ValoresSolicitud>, RegExp][])('rechaza %j con un mensaje claro', (valores, esperado) => {
    expect(mensajes(valores).join(' ')).toMatch(esperado)
  })

  it('los tipos documentales no se piden: se definen al registrar cada documento', () => {
    expect(mensajes({ tipoDocumentalIds: [] })).toEqual([])
  })

  it('al guardar, lo digital no conserva un vagón elegido antes', () => {
    const nueva = aNuevaSolicitud(esquema.parse({ ...validos, formato: 'digital' }), null)
    expect(nueva.ubicacionTemporal).toBeNull()
  })

  it('los tipos documentales dependen de la gerencia, incluidas subáreas y áreas superiores', () => {
    const tipo = originales.tiposDocumentales[0]!
    expect(tipoAplicaAGerencia(tipo.gerenciaIds, 'g-cas', originales.gerencias)).toBe(true)
    expect(tipoAplicaAGerencia(tipo.gerenciaIds, 'g-arch', originales.gerencias)).toBe(true) // subárea de CAS
    expect(tipoAplicaAGerencia(tipo.gerenciaIds, 'g-corp', originales.gerencias)).toBe(true) // área superior de CAS
    // Un tipo de gerencias concretas sí se limita a ellas (el catálogo real del SGA no restringe por gerencia).
    expect(tipoAplicaAGerencia(['g-fin'], 'g-mant', originales.gerencias)).toBe(false)
    expect(tipoAplicaAGerencia(['g-fin'], 'g-fin', originales.gerencias)).toBe(true)
  })
})

describe('avance', () => {
  const doc = (estado: Documento['estado']) => ({ ...originales.documentos[0]!, estado })
  const estados = (avance: ReturnType<typeof calcularAvance>) => avance.pasos.map((paso) => paso.estado)
  const conCantidad = (estado: EstadoSolicitud, cantidadDocumentos: number) => solicitudEn(estado, { cantidadDocumentos })

  it('enviada y recibida van en Recepción', () => {
    expect(estados(calcularAvance(conCantidad('enviada', 3), []))).toEqual(['actual', 'pendiente', 'pendiente', 'pendiente', 'pendiente'])
    expect(calcularAvance(conCantidad('enviada', 3), []).pasos[0]!.detalle).toBe('Espera ser recibida')
  })

  it('asignada va en Registro', () => {
    expect(estados(calcularAvance(conCantidad('asignada', 3), []))).toEqual(['hecho', 'actual', 'pendiente', 'pendiente', 'pendiente'])
  })

  it('en proceso sigue en Registro mientras falten documentos', () => {
    expect(calcularAvance(conCantidad('en_proceso', 3), [doc('publicado')]).pasos[1]!.estado).toBe('actual')
  })

  it('avanza al ritmo del documento más atrasado', () => {
    const solicitud = conCantidad('en_proceso', 2)
    expect(estados(calcularAvance(solicitud, [doc('publicado'), doc('en_digitalizacion')]))[2]).toBe('actual')
    expect(estados(calcularAvance(solicitud, [doc('en_calidad'), doc('publicado')]))[3]).toBe('actual')
  })

  it('una observación de datos vuelve a Registro y una de imagen, a Digitalización', () => {
    const solicitud = conCantidad('en_proceso', 2)
    expect(estados(calcularAvance(solicitud, [doc('en_calidad'), doc('observado_datos')]))[1]).toBe('actual')
    expect(estados(calcularAvance(solicitud, [doc('en_calidad'), doc('observado_imagen')]))[2]).toBe('actual')
  })

  it('en_digitalizacion tiene Recepción y Registro hechos, Digitalización actual', () => {
    const pasos = estados(calcularAvance(conCantidad('en_digitalizacion', 1), []))
    expect(pasos[0]).toBe('hecho')
    expect(pasos[1]).toBe('hecho')
    expect(pasos[2]).toBe('actual')
    expect(pasos[3]).toBe('pendiente')
    expect(pasos[4]).toBe('pendiente')
  })

  it('completada tiene todos los pasos hechos', () => {
    expect(estados(calcularAvance(conCantidad('completada', 1), [doc('publicado')]))).toEqual(Array(5).fill('hecho'))
  })

  it('cancelada queda detenida', () => {
    expect(calcularAvance(conCantidad('cancelada', 1), []).detenida).toBe(true)
  })

  it('cuenta los documentos de cada paso', () => {
    const avance = calcularAvance(conCantidad('en_proceso', 4), [doc('borrador'), doc('por_digitalizar'), doc('en_calidad'), doc('publicado')])
    expect(avance.pasos.map((paso) => paso.detalle).slice(1)).toEqual(['3 de 4', '2 de 4', '1 de 4', '1 de 4'])
  })
})

describe('cancelar una solicitud en proceso', () => {
  const enProceso = () => datos.solicitudes.find((x) => x.estado === 'en_proceso')!

  it('se puede si todo lo registrado sigue en borrador, y esos borradores quedan anulados', async () => {
    const servicios = crearServicios()
    const solicitud = enProceso()
    const antes = datos.documentos.filter((d) => d.solicitudId === solicitud.id && d.estado !== 'anulado')
    // Para el caso, todo lo de esta solicitud pasa a borrador.
    for (const d of datos.documentos) if (d.solicitudId === solicitud.id && d.estado !== 'anulado') d.estado = 'borrador'
    const servicios2 = crearServicios()
    const cancelada = await servicios2.solicitudes.cancelar(solicitud.id, 'Se pidió por error', ARCHIVO)
    expect(cancelada.estado).toBe('cancelada')
    const docs = (await listarTodo(servicios2.documentos)).filter((d) => d.solicitudId === solicitud.id)
    expect(docs.every((d) => d.estado === 'anulado')).toBe(true)
    expect(antes.length).toBeGreaterThanOrEqual(0)
    expect(servicios).toBeDefined()
  })

  it('no se puede si ya hay documentos registrados más allá del borrador', async () => {
    const solicitud = enProceso()
    const doc = datos.documentos.find((d) => d.solicitudId === solicitud.id && d.estado !== 'borrador' && d.estado !== 'anulado')
    if (!doc) return
    const servicios = crearServicios()
    await expect(servicios.solicitudes.cancelar(solicitud.id, 'Motivo', ARCHIVO)).rejects.toThrow(/ya hay documentos registrados/)
    expect((await servicios.solicitudes.obtener(solicitud.id)).estado).toBe('en_proceso')
  })
})
