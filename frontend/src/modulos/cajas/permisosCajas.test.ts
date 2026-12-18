import { listarTodo } from '@/servicios'
import { describe, expect, it } from 'vitest'
import { datos as originales } from '@/datos'
import {
  ACCIONES_DE_CAJAS,
  estadoCajaTrasPublicar,
  PERMISOS_DE_CAJAS,
  puedeEnCajas,
  ROLES,
  ROLES_COLABORADORES,
  type Actor,
  type DatosCaja,
  type DatosDocumento,
  type Rol,
} from '@/modelo'
import { menuParaRol, PANTALLAS } from '@/navegacion/pantallas'
import { ErrorServicio } from '@/servicios/errores'
import { datosSinTope, serviciosDePrueba } from '@/servicios/mock/pruebas'

/** Los Supervisores ven, crean, modifican y cierran cajas sin importar el proceso (Producción, Digitalización o Archivo Central). La aprobación de la caja es solo automática. */

const actorDe = (rol: Rol, usuarioId: string): Actor => ({ usuarioId, rol })
const PRODUCCION = actorDe('colaborador', 'u-marco')
const DIGITALIZACION = actorDe('colaborador', 'u-ruben')
const CALIDAD = actorDe('colaborador', 'u-silvia')
const ARCHIVO = actorDe('colaborador', 'u-lucia')
const ADMIN = actorDe('administrador', 'u-paola')
/** Un Auxiliar que no es reemplazante: no maneja cajas. */
const SIN_PERMISO = actorDe('auxiliar', 'u-marco')
const COLABORADORES = [PRODUCCION, DIGITALIZACION, CALIDAD, ARCHIVO]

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

const documento = (cajaId: string, numero: string): DatosDocumento => ({
  solicitudId: 's-396',
  documentoPadreId: null,
  codigoDocumento: null,
  titulo: `Contrato ${numero}`,
  fechaDocumento: null,
  folio: null,
  observaciones: null,
  version: 'original',
  seDigitaliza: true,
  seEscanea: true,
  gerenciaId: 'g-mant',
  tipoDocumentalId: 'td-contrato-sap',
  numeroPedido: `45888${numero}`,
  numeroBoletin: null,
  detalleBoletin: null,
  ges: null,
  contratoMarco: `CM-${numero}`,
  proveedorId: 'pr-1',
  fechaInicio: null,
  fechaFinal: null,
  valoresCampos: { 'c-codigo-de-proveedor': '100235', 'c-proveedor': 'Proveedor de prueba' },
  tema: null,
  formato: 'fisico',
  nivelSeguridad: 'corporativa',
  cajaId,
  contenedor: 'Cosido 01',
  cantidadPaginas: 2,
  motivoDuplicado: null,
})

const nuevosServicios = () => serviciosDePrueba(datosSinTope(originales))

const rechaza = async (promesa: Promise<unknown>, codigo: string) => {
  const error = await promesa.then(
    () => null,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(ErrorServicio)
  expect((error as ErrorServicio).codigo).toBe(codigo)
  return error as ErrorServicio
}

describe('la tabla de permisos de cajas', () => {
  it('tiene una fila por acción; las cajas son del Supervisor y el administrador, y las etiquetas de todo el equipo', () => {
    expect(Object.keys(PERMISOS_DE_CAJAS).sort()).toEqual([...ACCIONES_DE_CAJAS].sort())
    for (const accion of ACCIONES_DE_CAJAS) {
      const esperado = (accion === 'imprimir_etiqueta' ? [...ROLES_COLABORADORES, 'administrador'] : ['colaborador', 'administrador']).sort()
      expect([...PERMISOS_DE_CAJAS[accion]].sort(), accion).toEqual(esperado)
    }
  })

  it('un Auxiliar solo maneja cajas mientras es reemplazante', () => {
    for (const accion of ACCIONES_DE_CAJAS) {
      expect(puedeEnCajas(accion, 'administrador'), accion).toBe(true)
      expect(puedeEnCajas(accion, 'auxiliar'), accion).toBe(accion === 'imprimir_etiqueta')
      expect(puedeEnCajas(accion, 'auxiliar', true), accion).toBe(true)
      expect(puedeEnCajas(accion, 'usuario', true), accion).toBe(false)
    }
  })

  it('el Supervisor y el administrador ven la pantalla Etiqueta', () => {
    for (const rol of ROLES) {
      const ven = menuParaRol(rol).map((p) => p.id)
      const colaborador = ROLES_COLABORADORES.includes(rol) || rol === 'administrador'
      expect(ven.includes('etiqueta'), rol).toBe(colaborador)
      for (const id of ['etiqueta']) {
        expect(PANTALLAS.find((p) => p.id === id)!.roles.includes(rol), `${id} / ${rol}`).toBe(colaborador)
      }
    }
  })
})

describe('crear, modificar y cerrar cajas', () => {
  it('al editar se guarda el proceso anterior y un precinto no puede estar en dos cajas', async () => {
    const sv = nuevosServicios()
    const una = await sv.cajas.crear({ ...CAJA, proceso: 'AI' }, PRODUCCION)
    const otra = await sv.cajas.crear({ ...CAJA, numero: undefined }, PRODUCCION)
    const cambiada = await sv.cajas.actualizar(una.id, { proceso: 'CE', precinto1: 'BO1109178' }, PRODUCCION)
    expect(cambiada).toMatchObject({ proceso: 'CE', procesoAnterior: 'AI', precinto1: 'BO1109178' })
    await rechaza(sv.cajas.actualizar(otra.id, { precinto2: 'bo1109178' }, PRODUCCION), 'datos_invalidos')
    // Tampoco al crear.
    await rechaza(sv.cajas.crear({ ...CAJA, numero: undefined, precinto1: 'BO1109178' }, PRODUCCION), 'datos_invalidos')
  })

  it('una caja de ejemplo vacía se elimina aunque un lote antiguo la mencione', async () => {
    const sv = nuevosServicios()
    const vacia = (await listarTodo(sv.cajas)).find((c) => c.numero === '013000359')!
    await sv.cajas.eliminar(vacia.id, PRODUCCION)
    expect((await listarTodo(sv.cajas)).some((c) => c.id === vacia.id)).toBe(false)
  })

  it('en Archivo Intermedio se mueven documentos a otra caja de la misma gerencia, o se sacan', async () => {
    const sv = nuevosServicios()
    const origen = (await listarTodo(sv.cajas)).find((c) => c.numero === '013000571')!
    const doc = (await listarTodo(sv.documentos)).find((d) => d.cajaId === origen.id && d.estado === 'publicado')!
    const otra = await sv.cajas.crear({ ...CAJA, numero: undefined, gerenciaId: doc.gerenciaId }, PRODUCCION)
    const ajena = await sv.cajas.crear({ ...CAJA, numero: undefined, gerenciaId: 'g-sup' }, PRODUCCION)

    await rechaza(sv.documentos.moverEnArchivoIntermedio([doc.id], { cajaId: ajena.id, contenedor: 'Cosido 01' }, PRODUCCION), 'datos_invalidos')
    await rechaza(sv.documentos.moverEnArchivoIntermedio([doc.id], { cajaId: otra.id, contenedor: 'Cosido 01' }, SIN_PERMISO), 'accion_no_permitida')

    const [movido] = await sv.documentos.moverEnArchivoIntermedio([doc.id], { cajaId: otra.id, contenedor: 'Cosido 07' }, PRODUCCION)
    expect(movido).toMatchObject({ cajaId: otra.id, contenedor: 'Cosido 07', cajasPorEtapa: { archivo_intermedio: otra.numero } })
    await rechaza(sv.cajas.eliminar(otra.id, PRODUCCION), 'accion_no_permitida')
    // Las dos cajas lo anotan: de dónde salió y a dónde entró.
    const eventos = (await listarTodo(sv.historial)).filter((e) => e.entidad === 'caja')
    expect(eventos.find((e) => e.entidadId === origen.id && e.accion === 'Salieron documentos')?.detalle).toContain(`Caja ${otra.numero} · Cosido 07`)
    expect(eventos.find((e) => e.entidadId === otra.id && e.accion === 'Entraron documentos')?.detalle).toContain(`Caja ${origen.numero}`)

    const [fuera] = await sv.documentos.moverEnArchivoIntermedio([doc.id], null, PRODUCCION)
    expect(fuera).toMatchObject({ cajaId: null, sinCaja: true })
    await sv.cajas.eliminar(otra.id, PRODUCCION)
  })

  it('un cosido se quita solo si está vacío', async () => {
    const sv = nuevosServicios()
    const caja = await sv.cajas.crear({ ...CAJA, numero: undefined }, PRODUCCION)
    await sv.contenedores.crear({ cajaId: caja.id, texto: '03' }, PRODUCCION)
    await rechaza(sv.contenedores.eliminar(caja.id, '03', SIN_PERMISO), 'accion_no_permitida')
    await sv.contenedores.eliminar(caja.id, '3', PRODUCCION)
    expect((await listarTodo(sv.contenedores)).filter((c) => c.cajaId === caja.id)).toEqual([])
    const ocupada = (await listarTodo(sv.documentos)).find((d) => d.cajaId === 'cx-380' && d.contenedor && d.estado === 'publicado')!
    await rechaza(sv.contenedores.eliminar('cx-380', ocupada.contenedor!, PRODUCCION), 'accion_no_permitida')
  })

  it('solo se elimina una caja vacía, y su id no se vuelve a usar', async () => {
    const sv = nuevosServicios()
    await rechaza(sv.cajas.eliminar('cx-401', PRODUCCION), 'accion_no_permitida')
    const nueva = await sv.cajas.crear({ ...CAJA, numero: undefined }, PRODUCCION)
    await rechaza(sv.cajas.eliminar(nueva.id, SIN_PERMISO), 'accion_no_permitida')
    await sv.cajas.eliminar(nueva.id, PRODUCCION)
    expect((await listarTodo(sv.cajas)).some((c) => c.id === nueva.id)).toBe(false)
    expect((await sv.cajas.crear({ ...CAJA, numero: undefined }, PRODUCCION)).id).not.toBe(nueva.id)
  })

  it('lo puede hacer cualquier Supervisor y el administrador, no un Auxiliar', async () => {
    const sv = nuevosServicios()
    for (const actor of [...COLABORADORES, ADMIN]) {
      const caja = await sv.cajas.crear(CAJA, actor)
      const cambiada = await sv.cajas.actualizar(caja.id, { ubicacion: `Vagón de ${actor.rol}` }, actor)
      expect(cambiada.ubicacion).toBe(`Vagón de ${actor.rol}`)
    }
    for (const actor of [SIN_PERMISO]) {
      await rechaza(sv.cajas.crear(CAJA, actor), 'accion_no_permitida')
    }
  })

  it('basta con la gerencia: el código lo pone el sistema, lo demás puede ir vacío y la fecha es la de hoy', async () => {
    const sv = nuevosServicios()
    const hoy = '2026-11-12'
    const caja = await sv.cajas.crear(
      { tipo: 'temporal', gerenciaId: 'g-sup', ubicacion: 'Vagón 2', codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '', fechaRecepcion: hoy },
      DIGITALIZACION,
    )
    expect(caja).toMatchObject({ tipo: 'temporal', gerenciaId: 'g-sup', ubicacion: 'Vagón 2', estado: 'abierta', fechaRecepcion: hoy, codigoAnterior: null, precinto1: null, precinto2: null, descripcion: '' })
    expect(caja.numero).toMatch(/^\d{9}$/)
    // Sin gerencia no se crea; la ubicación es texto libre y puede faltar.
    await rechaza(sv.cajas.crear({ ...CAJA, gerenciaId: '', ubicacion: 'Vagón 2' }, PRODUCCION), 'datos_invalidos')
    expect((await sv.cajas.crear({ ...CAJA, numero: undefined, ubicacion: '  ' }, PRODUCCION)).ubicacion).toBe('')
  })

  it('un Supervisor de cualquier proceso cierra una caja temporal pasando sus documentos a una definitiva', async () => {
    const sv = nuevosServicios()
    const origen = await sv.cajas.crear(CAJA, PRODUCCION)
    const destino = await sv.cajas.crear({ ...CAJA, tipo: 'definitiva' }, PRODUCCION)
    const doc = await sv.documentos.guardar(documento(origen.id, '502'), PRODUCCION)
    const resultado = await sv.cajas.cerrar(
      { cajaOrigenId: origen.id, cajaDestinoId: destino.id, movimientos: [{ documentoId: doc.id, contenedor: 'Cosido 01' }] },
      DIGITALIZACION,
    )
    expect(resultado.cajaOrigen.estado).toBe('cerrada')
  })
})

describe('la aprobación de las cajas', () => {
  it('ya no hay paso manual: ni el servicio ni la tabla de permisos tienen «aprobar»', () => {
    expect(ACCIONES_DE_CAJAS).not.toContain('aprobar')
    expect('aprobar' in PERMISOS_DE_CAJAS).toBe(false)
    expect('aprobar' in nuevosServicios().cajas).toBe(false)
  })

  it('la aprobación automática cuando todos los documentos quedan publicados se mantiene', () => {
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, [{ estado: 'publicado' }, { estado: 'publicado' }])).toBe('aprobada')
    expect(estadoCajaTrasPublicar({ estado: 'en_calidad' }, [{ estado: 'publicado' }, { estado: 'en_calidad' }])).toBeNull()
    // Una caja ya aprobada a mano no vuelve a cambiar.
    expect(estadoCajaTrasPublicar({ estado: 'aprobada' }, [{ estado: 'publicado' }])).toBeNull()
  })
})
